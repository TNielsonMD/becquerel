import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ArticleEnrichment, ArticleMetadata, SourceEntry } from "./types";
import { articleIdentity, canonicalConceptKey, knownCanonicalName, normalizeKey } from "./normalize";
import { EMBEDDING_VERSION, ENRICHMENT_VERSION, INGESTION_VERSION, PARSER_VERSION, TAXONOMY_VERSION, radiographicsConfig } from "./config";

type Db = SupabaseClient;
export function radiographicsDb(): Db {
  const url = process.env.SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for RadioGraphics ingestion.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function upsertArticle(db: Db, metadata: ArticleMetadata, entry: SourceEntry, inputHash: string) {
  const row = {
    identity_key: articleIdentity({ doi: metadata.doi, rsnaUrl: metadata.rsnaUrl, title: metadata.title, publicationYear: metadata.publicationYear }),
    title: metadata.title, journal: metadata.journal, authors: metadata.authors, publication_date: metadata.publicationDate,
    publication_year: metadata.publicationYear, volume: metadata.volume, issue: metadata.issue, pages: metadata.pages, doi: metadata.doi,
    rsna_url: metadata.rsnaUrl, abstract: metadata.abstract, author_keywords: metadata.keywords, source_collection: entry.sourceCollection,
    source_subspecialty: entry.sourceSubspecialty, source_page_url: entry.sourcePageUrl,
    content_source: metadata.abstract ? "abstract" : "metadata", metadata_source: metadata.metadataSource,
    metadata_status: "complete", ingestion_version: INGESTION_VERSION, parser_version: PARSER_VERSION,
    raw_metadata: metadata.rawMetadata, last_ingested_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    last_error_code: null, last_error_message: null,
  };
  const { data, error } = await db.from("radiographics_articles").upsert(row, { onConflict: "identity_key" }).select("*").single();
  if (error) throw error;
  await upsertSourceEntry(db, data.id, entry);
  return data as Record<string, unknown> & { id: string; enrichment_input_hash: string | null; enrichment_version: string | null; enrichment_status: string; embedding_input_hash: string | null; embedding_version: string | null; embedding_status: string };
}

export async function upsertSourceEntry(db: Db, articleId: string, entry: SourceEntry) {
  const { error: sourceError } = await db.from("radiographics_source_entries").upsert({
    article_id: articleId, source_collection: entry.sourceCollection, source_subspecialty: entry.sourceSubspecialty,
    source_list_label: entry.sourceListLabel, source_page_url: entry.sourcePageUrl, source_article_url: entry.articleUrl,
    source_title: entry.title, source_position: entry.position, parser_version: PARSER_VERSION, discovered_at: new Date().toISOString(),
  }, { onConflict: "article_id,source_page_url,source_list_label" });
  if (sourceError) throw sourceError;
}

export async function saveEnrichment(db: Db, articleId: string, enrichment: ArticleEnrichment, model: string, source: "metadata" | "abstract", inputHash: string) {
  const normalized = new Map<string, ArticleEnrichment["concepts"][number]>();
  for (const concept of enrichment.concepts) {
    const key = canonicalConceptKey(concept.name); const existing = normalized.get(key);
    if (!existing || concept.relevanceScore > existing.relevanceScore) normalized.set(key, concept);
  }
  const { error: deleteError } = await db.from("radiographics_article_concepts").delete().eq("article_id", articleId).eq("relationship_source", "model");
  if (deleteError) throw deleteError;
  for (const [key, concept] of normalized) {
    const { data: conceptRow, error } = await db.from("radiographics_concepts").upsert({
      canonical_name: knownCanonicalName(key, concept.name), normalized_key: key, concept_type: concept.type,
      taxonomy_version: TAXONOMY_VERSION, updated_at: new Date().toISOString(),
    }, { onConflict: "normalized_key" }).select("id").single();
    if (error) throw error;
    const aliases = [...new Set([concept.name, ...concept.synonyms].map(normalizeKey).filter((alias) => alias && alias !== key))];
    for (const alias of aliases) await db.from("radiographics_concept_synonyms").upsert({ concept_id: conceptRow.id, synonym: alias.replaceAll("_", " "), normalized_synonym: alias }, { onConflict: "normalized_synonym" });
    const { error: relationError } = await db.from("radiographics_article_concepts").upsert({
      article_id: articleId, concept_id: conceptRow.id, importance: concept.importance, relevance_score: concept.relevanceScore,
      confidence: concept.confidence, relationship_source: "model", enrichment_version: ENRICHMENT_VERSION, updated_at: new Date().toISOString(),
    }, { onConflict: "article_id,concept_id" });
    if (relationError) throw relationError;
  }
  const needsReview = source === "metadata" || enrichment.overallConfidence < .7 || normalized.size < 2;
  const { error } = await db.from("radiographics_articles").update({ generated_summary: enrichment.summary, enrichment_source: source,
    enrichment_status: "complete", taxonomy_version: TAXONOMY_VERSION, enrichment_version: ENRICHMENT_VERSION,
    enrichment_model: model, enrichment_input_hash: inputHash, needs_review: needsReview, updated_at: new Date().toISOString(),
  }).eq("id", articleId);
  if (error) throw error;
}

export async function saveEmbedding(db: Db, articleId: string, embedding: number[], model: string, inputHash: string) {
  const { error } = await db.from("radiographics_article_embeddings").upsert({ article_id: articleId, embedding: `[${embedding.join(",")}]`,
    embedding_model: model, embedding_version: EMBEDDING_VERSION, input_hash: inputHash, embedding_created_at: new Date().toISOString(),
  }, { onConflict: "article_id,embedding_model,embedding_version" });
  if (error) throw error;
  const { error: articleError } = await db.from("radiographics_articles").update({ embedding_status: "complete", embedding_model: model,
    embedding_version: EMBEDDING_VERSION, embedding_input_hash: inputHash, updated_at: new Date().toISOString() }).eq("id", articleId);
  if (articleError) throw articleError;
}

export async function markArticleFailure(db: Db, articleId: string | null, stage: "metadata" | "enrichment" | "embedding", error: unknown) {
  if (!articleId) return;
  const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown error";
  await db.from("radiographics_articles").update({ [`${stage}_status`]: "failed", last_error_code: `${stage}_failed`, last_error_message: message, updated_at: new Date().toISOString() }).eq("id", articleId);
}

export async function createIngestionRun(db: Db, mode: string, dryRun = false) {
  const config = radiographicsConfig();
  const { data, error } = await db.from("radiographics_ingestion_runs").insert({ mode, dry_run: dryRun, parser_version: PARSER_VERSION,
    taxonomy_version: TAXONOMY_VERSION, enrichment_version: ENRICHMENT_VERSION, embedding_version: EMBEDDING_VERSION,
    enrichment_model: config.enrichmentModel, embedding_model: config.embeddingModel }).select("id").single();
  if (error) throw error; return data.id as string;
}
export async function finishIngestionRun(db: Db, runId: string, metrics: Record<string, number>, status: "complete" | "failed" = "complete") {
  const { error } = await db.from("radiographics_ingestion_runs").update({ status, metrics, completed_at: new Date().toISOString() }).eq("id", runId); if (error) throw error;
}
export async function logIngestionFailure(db: Db, runId: string, articleId: string | null, sourceUrl: string, stage: string, error: unknown) {
  const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown error";
  await db.from("radiographics_ingestion_failures").insert({ run_id: runId, article_id: articleId, source_url: sourceUrl, stage, error_code: `${stage}_failed`, error_message: message });
}
