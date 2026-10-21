import "server-only";

import { authenticationQuery, checkAuthenticationCancellation } from "@/lib/auth/cancellation";

import { createAdminClient } from "@/lib/supabase/admin";
import { phase1CoverageTarget } from "./phase1";
import type { CanonicalTaxonomyOption, SecondLookTaxonomyCatalog, TaxonomyDimension } from "./taxonomyTypes";

export type SecondLookCorpusRow = {
  conceptId: string;
  conceptKey: string;
  displayName: string;
  canonicalPromptText: string | null;
  lifecycleStatus: "candidate" | "validated" | "low_utility" | "deprecated";
  defaultSeverity: "high" | "medium" | "low";
  contextRules: Record<string, string[]>;
  mergedIntoId: string | null;
  createdAt: string;
  updatedAt: string;
  contextScope: string | null;
  canonicalStudyType: string | null;
  modality: string | null;
  bodyRegion: string | null;
  severity: string | null;
  eligibleBetaUserCount: number;
  totalExposures: number;
  uniqueUsersShown: number;
  uniqueUsersWithFeedback: number;
  usefulUsers: number;
  notUsefulUsers: number;
  coverageRate: number;
  feedbackCoverageRate: number;
  utilityRate: number | null;
  firstSeen: string | null;
  lastSeen: string | null;
  aliasCount: number;
};

export async function canManageSecondLookCatalog(email: string, signal?: AbortSignal) {
  checkAuthenticationCancellation(signal);
  const db = createAdminClient(signal);
  const { data, error } = await authenticationQuery(db.from("allowed_users").select("can_manage_second_look_catalog")
    .eq("email", email.toLowerCase()).eq("is_active", true), signal).maybeSingle();
  checkAuthenticationCancellation(signal);
  return !error && data?.can_manage_second_look_catalog === true;
}

export async function loadSecondLookCorpus(signal?: AbortSignal) {
  checkAuthenticationCancellation(signal);
  const db = createAdminClient(signal);
  const [
    { data: concepts, error: conceptError },
    { data: stats, error: statsError },
    { data: conceptAliases, error: aliasError },
    { count: eligibleCount, error: eligibleError },
    { data: taxonomyValues, error: taxonomyError },
    { data: taxonomyAliases, error: taxonomyAliasError },
    { data: applicability, error: applicabilityError },
  ] = await settledQueries([
    db.from("second_look_concepts").select("id,concept_key,display_name,canonical_prompt_text,lifecycle_status,default_severity,merged_into_id,created_at,updated_at").order("created_at", { ascending: false }),
    db.from("second_look_global_utility").select("*"),
    db.from("second_look_concept_aliases").select("concept_id"),
    db.from("allowed_users").select("email", { count: "exact", head: true }).eq("is_active", true),
    db.from("second_look_taxonomy_values").select("id,dimension,key,display_name,status,modality_id,description,created_at").order("display_name"),
    db.from("second_look_taxonomy_aliases").select("dimension,alias_key,taxonomy_value_id"),
    db.from("second_look_concept_applicability").select("second_look_concept_id,taxonomy_value_id,rule_type"),
  ]);
  checkAuthenticationCancellation(signal);
  if (conceptError) throw conceptError;
  if (statsError) throw statsError;
  if (aliasError) throw aliasError;
  if (eligibleError) throw eligibleError;
  if (taxonomyError) throw taxonomyError;
  if (taxonomyAliasError) throw taxonomyAliasError;
  if (applicabilityError) throw applicabilityError;
  const statsByConcept = new Map<string, Record<string, unknown>[]>();
  for (const row of stats ?? []) {
    const list = statsByConcept.get(row.concept_id as string) ?? [];
    list.push(row);
    statsByConcept.set(row.concept_id as string, list);
  }
  const aliasCounts = new Map<string, number>();
  for (const row of conceptAliases ?? []) aliasCounts.set(row.concept_id as string, (aliasCounts.get(row.concept_id as string) ?? 0) + 1);
  const taxonomyById = new Map((taxonomyValues ?? []).map(value => [value.id as string, value]));
  const taxonomyAliasesById = new Map<string, string[]>();
  for (const alias of taxonomyAliases ?? []) {
    const values = taxonomyAliasesById.get(alias.taxonomy_value_id as string) ?? [];
    values.push(alias.alias_key as string);
    taxonomyAliasesById.set(alias.taxonomy_value_id as string, values);
  }
  const applicabilityByConcept = new Map<string, Record<string, string[]>>();
  for (const rule of applicability ?? []) {
    const taxonomy = taxonomyById.get(rule.taxonomy_value_id as string);
    if (!taxonomy) continue;
    const key = applicabilityRuleKey(taxonomy.dimension as TaxonomyDimension, rule.rule_type as "include" | "exclude");
    const rules = applicabilityByConcept.get(rule.second_look_concept_id as string) ?? {};
    rules[key] = [...(rules[key] ?? []), taxonomy.key as string];
    applicabilityByConcept.set(rule.second_look_concept_id as string, rules);
  }

  const rows: SecondLookCorpusRow[] = [];
  for (const concept of concepts ?? []) {
    const conceptStats = statsByConcept.get(concept.id as string) ?? [null];
    for (const stat of conceptStats) {
      rows.push({
        conceptId: concept.id as string,
        conceptKey: concept.concept_key as string,
        displayName: concept.display_name as string,
        canonicalPromptText: concept.canonical_prompt_text as string | null,
        lifecycleStatus: concept.lifecycle_status as SecondLookCorpusRow["lifecycleStatus"],
        defaultSeverity: concept.default_severity as SecondLookCorpusRow["defaultSeverity"],
        contextRules: applicabilityByConcept.get(concept.id as string) ?? {},
        mergedIntoId: concept.merged_into_id as string | null,
        createdAt: concept.created_at as string,
        updatedAt: concept.updated_at as string,
        contextScope: stat?.context_scope as string | null ?? null,
        canonicalStudyType: stat?.canonical_study_type as string | null ?? null,
        modality: stat?.modality as string | null ?? null,
        bodyRegion: stat?.body_region as string | null ?? null,
        severity: stat?.severity as string | null ?? null,
        eligibleBetaUserCount: Number(stat?.eligible_beta_user_count ?? eligibleCount ?? 0),
        totalExposures: Number(stat?.total_exposures ?? 0),
        uniqueUsersShown: Number(stat?.unique_users_shown ?? 0),
        uniqueUsersWithFeedback: Number(stat?.unique_users_with_feedback ?? 0),
        usefulUsers: Number(stat?.unique_users_rating_useful ?? 0),
        notUsefulUsers: Number(stat?.unique_users_rating_not_useful ?? 0),
        coverageRate: Number(stat?.coverage_rate ?? 0),
        feedbackCoverageRate: Number(stat?.feedback_coverage_rate ?? 0),
        utilityRate: stat?.utility_rate == null ? null : Number(stat.utility_rate),
        firstSeen: stat?.first_seen as string | null ?? null,
        lastSeen: stat?.last_seen as string | null ?? null,
        aliasCount: aliasCounts.get(concept.id as string) ?? 0,
      });
    }
  }
  const taxonomyOptions: CanonicalTaxonomyOption[] = (taxonomyValues ?? []).map(value => ({
    id: value.id as string,
    dimension: value.dimension as TaxonomyDimension,
    key: value.key as string,
    label: value.display_name as string,
    status: value.status as CanonicalTaxonomyOption["status"],
    aliases: taxonomyAliasesById.get(value.id as string) ?? [],
    modalityKey: value.modality_id ? taxonomyById.get(value.modality_id as string)?.key as string ?? null : null,
    description: value.description as string | null,
    createdAt: value.created_at as string,
  }));
  const taxonomy: SecondLookTaxonomyCatalog = {
    options: taxonomyOptions.filter(value => value.status === "active"),
    candidates: taxonomyOptions.filter(value => value.status === "candidate"),
  };
  return { rows, coverageTarget: phase1CoverageTarget(), taxonomy };
}

function applicabilityRuleKey(dimension: TaxonomyDimension, ruleType: "include" | "exclude") {
  const prefix = ruleType === "include" ? "include" : "exclude";
  if (dimension === "study_type") return `${prefix}StudyTypes`;
  if (dimension === "modality") return `${prefix}Modalities`;
  if (dimension === "body_region") return `${prefix}BodyRegions`;
  return `${prefix}ContextTags`;
}

async function settledQueries<T extends readonly unknown[]>(queries: readonly [...T]): Promise<{ [K in keyof T]: Awaited<T[K]> }> {
  const results = await Promise.allSettled(queries);
  return results.map(result => { if (result.status === 'rejected') throw result.reason; return result.value; }) as { [K in keyof T]: Awaited<T[K]> };
}
