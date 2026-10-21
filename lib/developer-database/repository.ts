import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Row, Records } from "./catalog";
const selects = {
  literature: [
    "radiographics_concepts",
    "id,canonical_name,normalized_key,concept_type,description,updated_at",
    "id",
  ],
  secondLook: [
    "second_look_concepts",
    "id,concept_key,display_name,lifecycle_status,updated_at",
    "id",
  ],
  synonyms: ["radiographics_concept_synonyms", "id,concept_id,synonym", "id"],
  aliases: ["second_look_concept_aliases", "concept_id,alias_key", "alias_key"],
  mappings: [
    "radiopaedia_topic_mappings",
    "id,canonical_topic,normalized_topic,radiopaedia_slug,radiopaedia_url,status,verified_at,updated_at",
    "id",
  ],
  articles: [
    "radiographics_articles",
    "id,title,publication_year,doi,pmid:raw_metadata->pubmed->>pmid,needs_review",
    "id",
  ],
  relationships: [
    "radiographics_article_concepts",
    "id,article_id,concept_id,importance,relationship_source",
    "id",
  ],
  taxonomy: [
    "second_look_taxonomy_values",
    "id,dimension,key,display_name,status,description,modality_id,updated_at",
    "id",
  ],
  taxonomyAliases: [
    "second_look_taxonomy_aliases",
    "dimension,alias_key,taxonomy_value_id",
    "alias_key",
  ],
  applicability: [
    "second_look_concept_applicability",
    "second_look_concept_id,taxonomy_value_id,rule_type",
    "second_look_concept_id",
  ],
  topics: [
    "knowledge_topics",
    "topic_key,title,created_at,updated_at",
    "topic_key",
  ],
} as const;
// Catalog reads are server-only and separate from clinical execution. Paginated fetches
// avoid Supabase's row cap; only 25 filtered items and one selected detail reach the UI.
export async function readRecords(db = createAdminClient(), signal?: AbortSignal): Promise<Records> {
  signal?.throwIfAborted();
  const abstractIds = new Set<string>();
  for (let from = 0; from < 100000; from += 500) {
    signal?.throwIfAborted();
    const { data, error } = await db
      .from("radiographics_articles")
      .select("id")
      .not("abstract", "is", null)
      .neq("abstract", "")
      .order("id")
      .range(from, from + 499);
    if (error) throw new Error("Knowledge data is unavailable.");
    for (const row of data ?? []) abstractIds.add(row.id);
    if ((data?.length ?? 0) < 500) break;
    if (from === 99500) throw new Error("Catalog is too large for this view.");
  }
  const settled = await Promise.allSettled(
    Object.entries(selects).map(async ([key, [table, fields, order]]) => {
      const rows: Row[] = [];
      for (let from = 0; from < 100000; from += 500) {
        signal?.throwIfAborted();
        let query = db.from(table).select(fields).order(order);
        if (key === "taxonomyAliases") query = query.order("dimension");
        if (key === "applicability")
          query = query.order("taxonomy_value_id").order("rule_type");
        const { data, error } = await query.range(from, from + 499);
        if (error) throw new Error("Knowledge data is unavailable.");
        rows.push(
          ...((data ?? []) as unknown as Row[]).map((row) =>
            key === "articles"
              ? { ...row, has_abstract: abstractIds.has(row.id) }
              : row,
          ),
        );
        if ((data?.length ?? 0) < 500) return [key, rows] as const;
      }
      throw new Error("Catalog is too large for this view.");
    }),
  );
  signal?.throwIfAborted();
  const result = settled.map(result => { if (result.status === "rejected") throw result.reason; return result.value; });
  return Object.fromEntries(result) as Records;
}
