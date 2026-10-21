import { z } from "zod";
import "server-only";
import type { BearerAuthorizedUser } from "@/lib/auth/bearer-user";
import { loadSecondLookCorpus } from "@/lib/second-look/catalog";
import { isMetadataKey } from "@/lib/second-look/context";
import type { SecondLookPurgePreview, SecondLookPurgeResult } from "@/lib/second-look/purgeTypes";
import { createAdminClient } from "@/lib/supabase/admin";

const StatusSchema = z.object({
  action: z.enum(["validate", "mark_low_utility", "deprecate", "restore"]),
  conceptId: z.string().uuid(),
  note: z.string().trim().max(1000).optional(),
}).strict();
const EditSchema = z.object({
  action: z.literal("edit"),
  conceptId: z.string().uuid(),
  displayName: z.string().trim().min(2).max(180),
  canonicalPromptText: z.string().trim().min(2).max(500).nullable(),
  defaultSeverity: z.enum(["high", "medium", "low"]),
  contextRules: z.object({
    includeStudyTypes: z.array(z.string().regex(/^[a-z][a-z0-9_]{1,119}$/)).optional(),
    excludeStudyTypes: z.array(z.string().regex(/^[a-z][a-z0-9_]{1,119}$/)).optional(),
    includeModalities: z.array(z.string().regex(/^[a-z][a-z0-9_]{1,79}$/)).optional(),
    excludeModalities: z.array(z.string().regex(/^[a-z][a-z0-9_]{1,79}$/)).optional(),
    includeBodyRegions: z.array(z.string().regex(/^[a-z][a-z0-9_]{1,79}$/)).optional(),
    excludeBodyRegions: z.array(z.string().regex(/^[a-z][a-z0-9_]{1,79}$/)).optional(),
    includeContextTags: z.array(z.string().regex(/^[a-z][a-z0-9_]{1,119}$/)).optional(),
    excludeContextTags: z.array(z.string().regex(/^[a-z][a-z0-9_]{1,119}$/)).optional(),
  }).strict(),
  note: z.string().trim().max(1000).optional(),
}).strict();
const MergeSchema = z.object({ action: z.literal("merge"), conceptId: z.string().uuid(), targetConceptId: z.string().uuid(), note: z.string().trim().max(1000).optional() }).strict();
const AliasSchema = z.object({ action: z.literal("alias"), conceptId: z.string().uuid(), aliasKey: z.string().min(2).max(120), note: z.string().trim().max(1000).optional() }).strict();
const TaxonomyActivateSchema = z.object({ action: z.literal("taxonomy_activate"), valueId: z.string().uuid() }).strict();
const TaxonomyDeprecateSchema = z.object({ action: z.literal("taxonomy_deprecate"), valueId: z.string().uuid() }).strict();
const TaxonomyMapSchema = z.object({ action: z.literal("taxonomy_map"), valueId: z.string().uuid(), targetValueId: z.string().uuid() }).strict();
const TaxonomyEditSchema = z.object({ action: z.literal("taxonomy_edit"), valueId: z.string().uuid(), displayName: z.string().trim().min(2).max(180), description: z.string().trim().max(1000).nullable(), modalityKey: z.string().regex(/^[a-z][a-z0-9_]{1,119}$/).nullable() }).strict();
const TaxonomyAliasSchema = z.object({ action: z.literal("taxonomy_alias"), valueId: z.string().uuid(), aliasKey: z.string().regex(/^[a-z][a-z0-9_]{1,119}$/) }).strict();
const MutationSchema = z.discriminatedUnion("action", [StatusSchema, EditSchema, MergeSchema, AliasSchema, TaxonomyActivateSchema, TaxonomyDeprecateSchema, TaxonomyMapSchema, TaxonomyEditSchema, TaxonomyAliasSchema]);
const PurgePreviewSchema = z.object({ conceptId: z.string().uuid(), contextScope: z.string().min(1).max(500) }).strict();
const PurgeExecuteSchema = z.object({ reviewEventId: z.string().uuid(), confirmation: z.literal("PURGE") }).strict();

export async function GET(user: BearerAuthorizedUser, signal?: AbortSignal) {
  signal?.throwIfAborted();
  try { return Response.json(await loadSecondLookCorpus(signal), { headers: { "Cache-Control": "no-store" } }); }
  catch { signal?.throwIfAborted(); return Response.json({ error: "Corpus data is temporarily unavailable." }, { status: 500 }); }
}

export async function POST(request: Request, user: BearerAuthorizedUser, signal?: AbortSignal) {
  signal?.throwIfAborted();
  try {
    const input = PurgePreviewSchema.parse(await request.json());
    const db = createAdminClient(signal);
    const { data: relatedConcepts, error: conceptError } = await db.from("second_look_concepts")
      .select("id").or(`id.eq.${input.conceptId},merged_into_id.eq.${input.conceptId}`);
    if (conceptError) throw conceptError;
    const conceptIds = (relatedConcepts ?? []).map(concept => concept.id as string);
    if (!conceptIds.length) return Response.json({ error: "Concept not found." }, { status: 404 });
    const { data: exposures, error: exposureError } = await db.from("second_look_exposures")
      .select("review_event_id").in("second_look_concept_id", conceptIds).eq("context_scope", input.contextScope);
    if (exposureError) throw exposureError;
    const reviewEventIds = [...new Set((exposures ?? []).map(exposure => exposure.review_event_id as string))];
    if (!reviewEventIds.length) return Response.json({ error: "No source review is available for this corpus row." }, { status: 404 });
    const settled = await Promise.allSettled(reviewEventIds.map(async reviewEventId => {
      const { data, error } = await db.rpc("preview_second_look_review_purge", { p_review_event_id: reviewEventId });
      if (error) throw error;
      return data as SecondLookPurgePreview;
    }));
    signal?.throwIfAborted();
    const previews = settled.map(result => { if (result.status === "rejected") throw result.reason; return result.value; });
    previews.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return Response.json({ previews }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    signal?.throwIfAborted();
    return Response.json({ error: safePrivilegedMessage(error, "Purge preview failed.") }, { status: 400 });
  }
}

export async function DELETE(request: Request, user: BearerAuthorizedUser, signal?: AbortSignal) {
  signal?.throwIfAborted();
  try {
    const input = PurgeExecuteSchema.parse(await request.json());
    const { data, error } = await createAdminClient(signal).rpc("purge_second_look_review", { p_review_event_id: input.reviewEventId });
    if (error) throw error;
    return Response.json({ ok: true, purge: data as SecondLookPurgeResult }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    signal?.throwIfAborted();
    // A provider/transport failure cannot establish rollback of an accepted RPC.
    // Only malformed input and the exact known missing-event result are definite.
    const missing = typeof error === "object" && error !== null && "message" in error && error.message === "Review event not found or already purged";
    if (missing) return Response.json({ error: "Review event not found or already purged" }, { status: 404 });
    if (error instanceof z.ZodError) return Response.json({ error: "Review purge failed." }, { status: 400 });
    return Response.json({ error: "Purge result is unavailable. Refresh and verify current data before another explicit action." }, { status: 503 });
  }
}

export async function PATCH(request: Request, user: BearerAuthorizedUser, signal?: AbortSignal) {
  signal?.throwIfAborted();
  try {
    const input = MutationSchema.parse(await request.json());
    const db = createAdminClient(signal);
    const now = new Date().toISOString();
    if (input.action === "taxonomy_activate" || input.action === "taxonomy_deprecate" || input.action === "taxonomy_map" || input.action === "taxonomy_edit" || input.action === "taxonomy_alias") {
      await mutateTaxonomy(input, user.authUser.id, now, signal);
      return Response.json({ ok: true });
    }
    const { data: concept, error: conceptError } = await db.from("second_look_concepts")
      .select("id,concept_key,lifecycle_status,merged_into_id").eq("id", input.conceptId).single();
    if (conceptError || !concept) throw conceptError ?? new Error("Concept not found.");

    if (input.action === "merge") {
      if (input.conceptId === input.targetConceptId) throw new Error("A concept cannot be merged into itself.");
      const { data: target, error } = await db.from("second_look_concepts").select("id,merged_into_id").eq("id", input.targetConceptId).single();
      if (error || !target || target.merged_into_id) throw error ?? new Error("Merge target must be a canonical concept.");
      const { error: aliasUpdateError } = await db.from("second_look_concept_aliases").update({ concept_id: target.id }).eq("concept_id", concept.id);
      if (aliasUpdateError) throw aliasUpdateError;
      const { error: aliasError } = await db.from("second_look_concept_aliases").upsert({ alias_key: concept.concept_key, concept_id: target.id, created_by: user.authUser.id }, { onConflict: "alias_key" });
      if (aliasError) throw aliasError;
      const { error: mergeError } = await db.from("second_look_concepts").update({ lifecycle_status: "deprecated", merged_into_id: target.id, validated_by: null, validated_at: null, updated_by: user.authUser.id, updated_at: now, curation_note: input.note ?? null }).eq("id", concept.id);
      if (mergeError) throw mergeError;
      await writeAudit(concept.id, user.authUser.id, "merge", { mergedIntoId: target.id }, target.id, signal);
    } else if (input.action === "alias") {
      if (!isMetadataKey(input.aliasKey)) throw new Error("Alias must be a stable lowercase machine key.");
      const { error } = await db.from("second_look_concept_aliases").upsert({ alias_key: input.aliasKey, concept_id: concept.id, created_by: user.authUser.id }, { onConflict: "alias_key" });
      if (error) throw error;
      await writeAudit(concept.id, user.authUser.id, "alias", { aliasKey: input.aliasKey }, undefined, signal);
    } else if (input.action === "edit") {
      await validateCanonicalRules(input.contextRules, signal);
      const changes = { display_name: input.displayName, canonical_prompt_text: input.canonicalPromptText, default_severity: input.defaultSeverity, updated_by: user.authUser.id, updated_at: now, curation_note: input.note ?? null };
      const { error } = await db.from("second_look_concepts").update(changes).eq("id", concept.id);
      if (error) throw error;
      const { error: ruleError } = await db.rpc("replace_second_look_applicability", { p_concept_id: concept.id, p_rules: input.contextRules });
      if (ruleError) throw ruleError;
      await writeAudit(concept.id, user.authUser.id, "edit", { ...changes, contextRules: input.contextRules }, undefined, signal);
    } else {
      const lifecycle_status = input.action === "validate" ? "validated" : input.action === "mark_low_utility" ? "low_utility" : input.action === "deprecate" ? "deprecated" : "candidate";
      const changes = {
        lifecycle_status,
        merged_into_id: null,
        validated_by: lifecycle_status === "validated" ? user.authUser.id : null,
        validated_at: lifecycle_status === "validated" ? now : null,
        updated_by: user.authUser.id,
        updated_at: now,
        curation_note: input.note ?? null,
      };
      const { error } = await db.from("second_look_concepts").update(changes).eq("id", concept.id);
      if (error) throw error;
      await writeAudit(concept.id, user.authUser.id, input.action, changes, undefined, signal);
    }
    return Response.json({ ok: true });
  } catch (error) {
    signal?.throwIfAborted();
    return Response.json({ error: safePrivilegedMessage(error, "Catalog update failed.") }, { status: 400 });
  }
}

async function validateCanonicalRules(rules: z.infer<typeof EditSchema>["contextRules"], signal?: AbortSignal) {
  const pairs = [
    ["includeStudyTypes", "excludeStudyTypes", "study_type"],
    ["includeModalities", "excludeModalities", "modality"],
    ["includeBodyRegions", "excludeBodyRegions", "body_region"],
    ["includeContextTags", "excludeContextTags", "context_tag"],
  ] as const;
  const db = createAdminClient(signal);
  for (const [includeKey, excludeKey, dimension] of pairs) {
    const included = rules[includeKey] ?? [];
    const excluded = rules[excludeKey] ?? [];
    const contradiction = included.find(value => excluded.includes(value));
    if (contradiction) throw new Error(`${contradiction} cannot be both included and excluded.`);
    const submitted = [...new Set([...included, ...excluded])];
    if (!submitted.length) continue;
    const { data, error } = await db.from("second_look_taxonomy_values").select("key").eq("dimension", dimension).eq("status", "active").in("key", submitted);
    if (error) throw error;
    const found = new Set((data ?? []).map(value => value.key as string));
    const unknown = submitted.find(value => !found.has(value));
    if (unknown) throw new Error(`${unknown} is not an active canonical ${dimension.replace("_", " ")}.`);
  }
}

async function mutateTaxonomy(
  input: z.infer<typeof TaxonomyActivateSchema> | z.infer<typeof TaxonomyDeprecateSchema> | z.infer<typeof TaxonomyMapSchema> | z.infer<typeof TaxonomyEditSchema> | z.infer<typeof TaxonomyAliasSchema>,
  actorUserId: string,
  now: string,
  signal?: AbortSignal,
) {
  const db = createAdminClient(signal);
  const { data: value, error } = await db.from("second_look_taxonomy_values").select("id,dimension,key,status,modality_id").eq("id", input.valueId).single();
  if (error || !value) throw error ?? new Error("Taxonomy value not found.");
  if (input.action === "taxonomy_map") {
    const { error: mapError } = await db.rpc("map_second_look_taxonomy_value", { p_source_id: value.id, p_target_id: input.targetValueId, p_actor_user_id: actorUserId });
    if (mapError) throw mapError;
    return;
  }
  if (input.action === "taxonomy_alias") {
    const { error: aliasError } = await db.from("second_look_taxonomy_aliases").upsert({ dimension: value.dimension, alias_key: input.aliasKey, taxonomy_value_id: value.id, created_by: actorUserId }, { onConflict: "dimension,alias_key" });
    if (aliasError) throw aliasError;
    await writeTaxonomyAudit(value.id, actorUserId, "alias", { aliasKey: input.aliasKey }, signal);
    return;
  }
  if (input.action === "taxonomy_edit") {
    let modalityId = value.modality_id;
    if (value.dimension === "study_type") {
      if (!input.modalityKey) throw new Error("Study types require a canonical modality.");
      const { data: modality, error: modalityError } = await db.from("second_look_taxonomy_values").select("id").eq("dimension", "modality").eq("key", input.modalityKey).eq("status", "active").single();
      if (modalityError || !modality) throw modalityError ?? new Error("Canonical modality not found.");
      modalityId = modality.id;
    }
    const changes = { display_name: input.displayName, description: input.description, modality_id: modalityId, updated_by: actorUserId, updated_at: now };
    const { error: updateError } = await db.from("second_look_taxonomy_values").update(changes).eq("id", value.id);
    if (updateError) throw updateError;
    await writeTaxonomyAudit(value.id, actorUserId, "edit", changes, signal);
    return;
  }
  const status = input.action === "taxonomy_activate" ? "active" : "deprecated";
  const { error: statusError } = await db.from("second_look_taxonomy_values").update({ status, updated_by: actorUserId, updated_at: now }).eq("id", value.id);
  if (statusError) throw statusError;
  await writeTaxonomyAudit(value.id, actorUserId, status === "active" ? "activate" : "deprecate", { status }, signal);
}

async function writeAudit(conceptId: string, actorUserId: string, action: string, changes: Record<string, unknown>, targetConceptId?: string, signal?: AbortSignal) {
  const { error } = await createAdminClient(signal).from("second_look_catalog_audit").insert({
    concept_id: conceptId,
    actor_user_id: actorUserId,
    action,
    target_concept_id: targetConceptId ?? null,
    changes,
  });
  if (error) throw error;
}

async function writeTaxonomyAudit(valueId: string, actorUserId: string, action: string, changes: Record<string, unknown>, signal?: AbortSignal) {
  const { error } = await createAdminClient(signal).from("second_look_taxonomy_audit").insert({
    taxonomy_value_id: valueId,
    actor_user_id: actorUserId,
    action,
    changes,
  });
  if (error) throw error;
}

function safePrivilegedMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const message = error.message;
  if (/^(A concept cannot be merged into itself\.|Merge target must be a canonical concept\.|Alias must be a stable lowercase machine key\.|Concept not found\.|Taxonomy value not found\.|Study types require a canonical modality\.|Canonical modality not found\.|Review event not found or already purged)$/.test(message)) return message;
  if (/^[a-z][a-z0-9_]{1,119} (cannot be both included and excluded\.|is not an active canonical (study type|modality|body region|context tag)\.)$/.test(message)) return message;
  return fallback;
}
