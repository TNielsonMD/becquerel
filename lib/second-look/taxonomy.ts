import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeTopicKey } from "@/lib/learn/topicKeys";
import type { SecondLookContext } from "./context";
import { resolveCanonicalTaxonomyValue } from "./taxonomyCore";
import type { TaxonomyDimension } from "./taxonomyTypes";

type RegistryRow = {
  id: string;
  dimension: TaxonomyDimension;
  key: string;
  display_name: string;
  status: "active" | "candidate" | "deprecated";
  modality_id: string | null;
};

export async function canonicalizeSecondLookContexts(db: SupabaseClient, contexts: SecondLookContext[]) {
  if (!contexts.length) return contexts;
  const [{ data: values, error: valueError }, { data: aliases, error: aliasError }] = await Promise.all([
    db.from("second_look_taxonomy_values").select("id,dimension,key,display_name,status,modality_id"),
    db.from("second_look_taxonomy_aliases").select("dimension,alias_key,taxonomy_value_id"),
  ]);
  if (valueError) throw valueError;
  if (aliasError) throw aliasError;
  const registry = values as RegistryRow[];
  const normalizedAliases = (aliases ?? []).map(alias => ({
    dimension: alias.dimension as TaxonomyDimension,
    aliasKey: alias.alias_key as string,
    taxonomyValueId: alias.taxonomy_value_id as string,
  }));
  const resolve = (dimension: TaxonomyDimension, key: string) => resolveCanonicalTaxonomyValue(registry, normalizedAliases, dimension, key);
  const fallback = (dimension: "modality" | "body_region") => resolve(dimension, "other");

  const proposed = contexts.map(context => {
    const modality = resolve("modality", context.modality) ?? fallback("modality");
    const bodyRegion = resolve("body_region", context.bodyRegion) ?? fallback("body_region");
    if (!modality || !bodyRegion) throw new Error("Core Second Look taxonomy is incomplete.");
    const contextKey = normalizeTopicKey(context.contextTags[0] ?? "generic_context");
    const study = resolve("study_type", context.canonicalStudyType);
    const contextTag = resolve("context_tag", contextKey);
    return { context, modality, bodyRegion, study, contextTag, contextKey };
  });

  const missing = new Map<string, Record<string, unknown>>();
  for (const value of proposed) {
    if (!value.study) missing.set(identity("study_type", value.context.canonicalStudyType), {
      dimension: "study_type",
      key: value.context.canonicalStudyType,
      display_name: labelFromKey(value.context.canonicalStudyType),
      status: "candidate",
      modality_id: value.modality.id,
      description: "Proposed by deterministic Review classification and requires developer normalization.",
    });
    if (!value.contextTag) missing.set(identity("context_tag", value.contextKey), {
      dimension: "context_tag",
      key: value.contextKey,
      display_name: labelFromKey(value.contextKey),
      status: "candidate",
      modality_id: null,
      description: "Proposed from a PHI-free Review finding key and requires developer normalization.",
    });
  }
  if (missing.size) {
    const { error } = await db.from("second_look_taxonomy_values").upsert([...missing.values()], {
      onConflict: "dimension,key",
      ignoreDuplicates: true,
    });
    if (error) throw error;
  }

  return proposed.map(value => {
    const studyKey = value.study?.key ?? value.context.canonicalStudyType;
    const contextKey = value.contextTag?.key ?? value.contextKey;
    return {
      canonicalStudyType: studyKey,
      modality: value.modality.key,
      bodyRegion: value.bodyRegion.key,
      contextTags: [contextKey],
      contextScope: [studyKey, value.modality.key, value.bodyRegion.key, contextKey].join("|"),
    } satisfies SecondLookContext;
  });
}

function identity(dimension: TaxonomyDimension, key: string) {
  return `${dimension}|${key}`;
}

function labelFromKey(key: string) {
  return key.replaceAll("_", " ").replace(/\b\w/g, character => character.toUpperCase());
}
