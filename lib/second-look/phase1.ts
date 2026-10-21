import "server-only";

import { randomUUID } from "node:crypto";
import { authenticationQuery } from "@/lib/auth/cancellation";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ReviewResponse, SecondLookItem } from "@/lib/types";
import { contextRulesAllow, deriveSecondLookContext, isMetadataKey, type SecondLookContextRules } from "./context";
import { failOpenAnalytics, rankSecondLookCandidates, shouldCreateConcept, type LifecycleStatus, type RankedSecondLookCandidate, type UtilityState } from "./ranking";
import { canonicalizeSecondLookContexts } from "./taxonomy";

type ConceptRow = {
  id: string;
  concept_key: string;
  lifecycle_status: LifecycleStatus;
  merged_into_id: string | null;
};

export function phase1CoverageTarget() {
  const configured = Number(process.env.SECOND_LOOK_PHASE1_COVERAGE_TARGET ?? ".5");
  return Number.isFinite(configured) ? Math.min(1, Math.max(0, configured)) : .5;
}

export function hasSecondLookAnalyticsConfiguration() {
  return Boolean((process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

class SecondLookOwnershipError extends Error {
  constructor() { super("Second Look persistence ownership violation."); this.name = "SecondLookOwnershipError"; }
}

export type SecondLookTransport = { signal?: AbortSignal; onError?: (error: unknown) => void };

export async function applySecondLookPhase1Safely(
  response: ReviewResponse,
  input: { report: string; userId: string; requestId: string },
  apply: typeof applySecondLookPhase1 = applySecondLookPhase1,
  transport?: SecondLookTransport,
) {
  transport?.signal?.throwIfAborted();
  if (!response.secondLook.length || !hasSecondLookAnalyticsConfiguration()) return response;
  return failOpenAnalytics(response, () => apply(response, input, transport?.signal), error => {
    transport?.signal?.throwIfAborted();
    if (error instanceof SecondLookOwnershipError) throw error;
    if (transport?.onError) { transport.onError(error); return; }
    console.error("Second Look Phase I analytics failed; returning the clinical review unchanged.", error);
  });
}

export async function applySecondLookPhase1(
  response: ReviewResponse,
  { report, userId, requestId }: { report: string; userId: string; requestId: string },
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const db = createAdminClient(signal);
  const validItems = response.secondLook.filter(item => isMetadataKey(item.associationKey) && isMetadataKey(item.findingKey) && isMetadataKey(item.feedbackKey));
  if (!validItems.length) return response;

  const proposedKeys = [...new Set(validItems.map(item => item.associationKey))];
  const { data: aliases, error: aliasError } = await db.from("second_look_concept_aliases")
    .select("alias_key,concept_id").in("alias_key", proposedKeys);
  if (aliasError) throw aliasError;
  const aliasMap = new Map((aliases ?? []).map(row => [row.alias_key as string, row.concept_id as string]));

  const directKeys = proposedKeys.filter(key => !aliasMap.has(key));
  const { data: existing, error: existingError } = directKeys.length
    ? await db.from("second_look_concepts").select("id,concept_key,lifecycle_status,merged_into_id").in("concept_key", directKeys)
    : { data: [], error: null };
  if (existingError) throw existingError;
  const existingByKey = new Map((existing ?? []).map(row => [row.concept_key as string, row as ConceptRow]));
  const missing = validItems.filter(item => shouldCreateConcept(item.associationKey, new Set(aliasMap.keys()), new Set(existingByKey.keys())));
  if (missing.length) {
    const uniqueMissing = [...new Map(missing.map(item => [item.associationKey, item])).values()];
    const { error } = await db.from("second_look_concepts").upsert(uniqueMissing.map(item => ({
      concept_key: item.associationKey,
      display_name: item.title.trim().slice(0, 180),
      canonical_prompt_text: item.title.trim().slice(0, 500),
      lifecycle_status: "candidate",
      default_severity: item.priority,
    })), { onConflict: "concept_key", ignoreDuplicates: true });
    if (error) throw error;
  }

  const conceptIdsFromAliases = [...new Set(aliasMap.values())];
  const { data: resolvedRows, error: resolvedError } = await db.from("second_look_concepts")
    .select("id,concept_key,lifecycle_status,merged_into_id")
    .or([
      proposedKeys.length ? `concept_key.in.(${proposedKeys.join(",")})` : "",
      conceptIdsFromAliases.length ? `id.in.(${conceptIdsFromAliases.join(",")})` : "",
    ].filter(Boolean).join(","));
  if (resolvedError) throw resolvedError;
  const baseRows = resolvedRows as ConceptRow[];
  const mergedTargetIds = [...new Set(baseRows.map(row => row.merged_into_id).filter((id): id is string => Boolean(id)))];
  const { data: mergedTargets, error: mergedTargetError } = mergedTargetIds.length
    ? await db.from("second_look_concepts").select("id,concept_key,lifecycle_status,merged_into_id").in("id", mergedTargetIds)
    : { data: [], error: null };
  if (mergedTargetError) throw mergedTargetError;
  const allRows = [...baseRows, ...((mergedTargets ?? []) as ConceptRow[])];
  const rowsById = new Map(allRows.map(row => [row.id, row]));
  const rowsByKey = new Map(allRows.map(row => [row.concept_key, row]));
  const conceptForItem = (item: SecondLookItem) => {
    const initial = aliasMap.has(item.associationKey) ? rowsById.get(aliasMap.get(item.associationKey)!) : rowsByKey.get(item.associationKey);
    return initial?.merged_into_id ? rowsById.get(initial.merged_into_id) ?? initial : initial;
  };

  const contexts = await canonicalizeSecondLookContexts(db, validItems.map(item => deriveSecondLookContext(report, response.studyTags, item.findingKey)));
  const unresolved = validItems.map((item, index) => ({ item, index, concept: conceptForItem(item), context: contexts[index] }))
    .filter(entry => Boolean(entry.concept)) as Array<{ item: SecondLookItem; index: number; concept: ConceptRow; context: ReturnType<typeof deriveSecondLookContext> }>;
  const unresolvedConceptIds = [...new Set(unresolved.map(entry => entry.concept.id))];
  const { data: applicability, error: applicabilityError } = await db.from("second_look_concept_applicability")
    .select("second_look_concept_id,rule_type,taxonomy:second_look_taxonomy_values(dimension,key)")
    .in("second_look_concept_id", unresolvedConceptIds);
  if (applicabilityError) throw applicabilityError;
  const ruleMap = new Map<string, SecondLookContextRules>();
  for (const row of applicability ?? []) {
    const taxonomyValue = Array.isArray(row.taxonomy) ? row.taxonomy[0] : row.taxonomy;
    if (!taxonomyValue) continue;
    const rules = ruleMap.get(row.second_look_concept_id as string) ?? {};
    const ruleKey = applicabilityRuleKey(taxonomyValue.dimension as string, row.rule_type as string);
    if (ruleKey) {
      const values = rules[ruleKey] ?? [];
      rules[ruleKey] = [...values, taxonomyValue.key as string];
      ruleMap.set(row.second_look_concept_id as string, rules);
    }
  }
  const prelim = unresolved.filter(entry => contextRulesAllow(entry.context, ruleMap.get(entry.concept.id) ?? {}));
  if (!prelim.length) return { ...response, secondLook: [] };

  const eventContext = prelim[0].context;

  const conceptIds = [...new Set(prelim.map(entry => entry.concept.id))];
  const contextScopes = [...new Set(prelim.map(entry => entry.context.contextScope))];

  const [{ data: states, error: stateError }, { data: stats, error: statsError }] = await Promise.all([
    db.from("second_look_user_utility_state").select("second_look_concept_id,context_scope,utility_state")
      .eq("user_id", userId).in("second_look_concept_id", conceptIds).in("context_scope", contextScopes),
    db.from("second_look_global_utility").select("concept_id,context_scope,coverage_rate")
      .in("concept_id", conceptIds).in("context_scope", contextScopes),
  ]);
  if (stateError) throw stateError;
  if (statsError) throw statsError;
  const stateMap = new Map((states ?? []).map(row => [`${row.second_look_concept_id}|${row.context_scope}`, row.utility_state as UtilityState]));
  const coverageMap = new Map((stats ?? []).map(row => [`${row.concept_id}|${row.context_scope}`, Number(row.coverage_rate)]));

  const candidates: RankedSecondLookCandidate[] = prelim.map(({ item, index, concept, context }) => ({
    item,
    conceptId: concept.id,
    contextScope: context.contextScope,
    lifecycleStatus: concept.lifecycle_status,
    utilityState: stateMap.get(`${concept.id}|${context.contextScope}`) ?? "unrated",
    coverageRate: coverageMap.get(`${concept.id}|${context.contextScope}`) ?? 0,
    modelRank: index + 1,
  }));
  const selected = rankSecondLookCandidates(candidates, 4, phase1CoverageTarget());
  const now = new Date().toISOString();
  const exposureRows = selected.map((candidate, displayIndex) => {
    const entry = prelim.find(value => value.item === candidate.item)!;
    return {
      id: randomUUID(),
      second_look_concept_id: candidate.conceptId,
      context_scope: candidate.contextScope,
      feedback_key: candidate.item.feedbackKey,
      finding_key: candidate.item.findingKey,
      canonical_study_type: entry.context.canonicalStudyType,
      modality: entry.context.modality,
      body_region: entry.context.bodyRegion,
      context_tags: entry.context.contextTags,
      severity: candidate.item.priority,
      confidence: candidate.item.confidence,
      model_rank: candidate.modelRank,
      display_rank: displayIndex + 1,
      source: "model_generated",
      shown_at: now,
      utility_state: candidate.utilityState,
    };
  });
  signal?.throwIfAborted();
  const { data: exposures, error: persistenceError } = await authenticationQuery(db.rpc("persist_second_look_review", {
    p_user_id: userId,
    p_operation_id: requestId,
    p_canonical_study_type: eventContext.canonicalStudyType,
    p_modality: eventContext.modality,
    p_body_region: eventContext.bodyRegion,
    p_context_tags: [...new Set(prelim.flatMap(entry => entry.context.contextTags))],
    p_exposures: exposureRows,
    p_seen_at: now,
  }), signal);
  signal?.throwIfAborted();
  if (persistenceError?.code === "42501") throw new SecondLookOwnershipError();
  if (persistenceError || !Array.isArray(exposures)) throw new Error("Second Look persistence unavailable.");
  const exposureMap = new Map<string, string>();
  for (const row of exposures) {
    if (typeof row?.id !== "string" || typeof row?.second_look_concept_id !== "string" || typeof row?.context_scope !== "string") throw new Error("Second Look persistence unavailable.");
    exposureMap.set(`${row.second_look_concept_id}|${row.context_scope}`, row.id);
  }
  if (selected.some(candidate => !exposureMap.has(`${candidate.conceptId}|${candidate.contextScope}`))) throw new Error("Second Look persistence unavailable.");

  return {
    ...response,
    secondLook: selected.map((candidate, index) => ({
      ...candidate.item,
      id: `sl-${index + 1}`,
      feedbackId: exposureMap.get(`${candidate.conceptId}|${candidate.contextScope}`) ?? candidate.item.feedbackId,
      utilityState: candidate.utilityState,
      contextScope: candidate.contextScope,
    })),
  } satisfies ReviewResponse;
}

function applicabilityRuleKey(dimension: string, ruleType: string): keyof SecondLookContextRules | null {
  const prefix = ruleType === "include" ? "include" : "exclude";
  if (dimension === "study_type") return `${prefix}StudyTypes` as keyof SecondLookContextRules;
  if (dimension === "modality") return `${prefix}Modalities` as keyof SecondLookContextRules;
  if (dimension === "body_region") return `${prefix}BodyRegions` as keyof SecondLookContextRules;
  if (dimension === "context_tag") return `${prefix}ContextTags` as keyof SecondLookContextRules;
  return null;
}
