import { mkdir, writeFile } from "node:fs/promises";
import { addCrossrefFallback, resolveArticleMetadata } from "./metadata";
import { parseArticleMetadata, parseTop10Category, parseTop10Index } from "./parser";
import { fetchWithRetry } from "./http";
import { embeddingInput, createRadiographicsEmbedding } from "./embedding";
import { enrichRadiographicsArticle } from "./enrich";
import { createIngestionRun, finishIngestionRun, logIngestionFailure, markArticleFailure, radiographicsDb, saveEmbedding, saveEnrichment, upsertArticle, upsertSourceEntry } from "./database";
import { EMBEDDING_VERSION, ENRICHMENT_VERSION, RADIOGRAPHICS_INDEX_URL, radiographicsConfig } from "./config";
import { normalizeDoi, stableHash } from "./normalize";
import type { ArticleMetadata, SourceEntry } from "./types";
import { loadRadiographicsSeedManifest } from "./manifest";

export type PipelineOptions = { dryRun?: boolean; limit?: number; forceEnrich?: boolean; forceEmbed?: boolean; retryFailures?: boolean; manifestPath?: string };
type Metrics = { sourcePages: number; articleLinks: number; distinctSourceMemberships: number; uniqueArticles: number; metadataComplete: number; withDoi: number; withAbstract: number; pubmedMatched: number; pubmedAbstracts: number; crossrefFallbacks: number; crossrefAbstracts: number; metadataOnly: number; sourceEntriesUpserted: number; enriched: number; enrichmentSkipped: number; enrichmentFailures: number; embedded: number; embeddingSkipped: number; embeddingFailures: number; duplicatesPrevented: number };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function mapConcurrent<T>(items: T[], concurrency: number, work: (item: T, index: number) => Promise<void>) {
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) { const index = cursor++; await work(items[index], index); }
  }));
}
async function html(url: string) { return (await fetchWithRetry(url)).text(); }

export async function discoverRadiographics() {
  const pages = parseTop10Index(await html(RADIOGRAPHICS_INDEX_URL), RADIOGRAPHICS_INDEX_URL);
  const byPage = new Map<string, SourceEntry[]>();
  for (const page of pages) {
    const entries = parseTop10Category(await html(page.url), page);
    byPage.set(page.url, entries);
    await pause(radiographicsConfig().requestDelayMs);
  }
  const entries = [...byPage.values()].flat();
  return { pages, byPage, entries, uniqueArticles: new Set(entries.map((entry) => entry.articleUrl)).size };
}

export async function discoverRadiographicsFromManifest(path: string) {
  return loadRadiographicsSeedManifest(path);
}

function representativeEntries(byPage: Map<string, SourceEntry[]>, limit?: number) {
  const seen = new Set<string>();
  const groups = [...byPage.values()].map((entries) => entries.filter((entry) => { if (seen.has(entry.articleUrl)) return false; seen.add(entry.articleUrl); return true; })); const chosen: SourceEntry[] = [];
  while (groups.some((group) => group.length) && (!limit || chosen.length < limit)) {
    for (const group of groups) {
      const next = group.shift(); if (next) chosen.push(next);
      if (limit && chosen.length >= limit) break;
    }
  }
  return chosen;
}

function enrichmentHash(metadata: ArticleMetadata, entry: SourceEntry) {
  return stableHash({ title: metadata.title, abstract: metadata.abstract, keywords: [...metadata.keywords].sort(), sourceSubspecialty: entry.sourceSubspecialty });
}

export async function runRadiographicsIngestion(options: PipelineOptions = {}) {
  const discovery = options.manifestPath ? await discoverRadiographicsFromManifest(options.manifestPath) : await discoverRadiographics();
  const selected = representativeEntries(discovery.byPage, options.limit);
  const articleLinks = "rawSourceEntryCount" in discovery ? discovery.rawSourceEntryCount as number : discovery.entries.length;
  const metrics: Metrics = { sourcePages: discovery.pages.length, articleLinks, distinctSourceMemberships: discovery.entries.length, uniqueArticles: discovery.uniqueArticles,
    metadataComplete: 0, withDoi: 0, withAbstract: 0, pubmedMatched: 0, pubmedAbstracts: 0, crossrefFallbacks: 0, crossrefAbstracts: 0, metadataOnly: 0, sourceEntriesUpserted: 0, enriched: 0, enrichmentSkipped: 0, enrichmentFailures: 0,
    embedded: 0, embeddingSkipped: 0, embeddingFailures: 0, duplicatesPrevented: discovery.entries.length - discovery.uniqueArticles };
  if (options.dryRun) return { discovery, selected, metrics, dryRun: true };
  const db = radiographicsDb(); const runId = await createIngestionRun(db, options.manifestPath ? "ingest_manifest" : "ingest");
  const existingByDoi = new Map<string, any>();
  if (options.manifestPath) { let from = 0; while (true) { const { data, error } = await db.from("radiographics_articles").select("*").range(from, from + 999); if (error) throw error; for (const row of data ?? []) if (row.doi) existingByDoi.set(row.doi, row); if ((data?.length ?? 0) < 1000) break; from += 1000; } }
  const cache = new Map<string, ArticleMetadata>();
  if ("metadataByUrl" in discovery) for (const [url, metadata] of discovery.metadataByUrl as Map<string, ArticleMetadata>) cache.set(url, metadata);
  const membershipsByArticle = new Map<string, SourceEntry[]>();
  for (const membership of discovery.entries) membershipsByArticle.set(membership.articleUrl, [...(membershipsByArticle.get(membership.articleUrl) ?? []), membership]);
  await mapConcurrent(selected, Number(process.env.RADIOGRAPHICS_INGEST_CONCURRENCY || 10), async (entry, index) => {
    let articleId: string | null = null;
    try {
      let metadata = cache.get(entry.articleUrl);
      if (!metadata) {
        metadata = await addCrossrefFallback(parseArticleMetadata(await html(entry.articleUrl), entry.articleUrl, entry.title));
        cache.set(entry.articleUrl, metadata); await pause(radiographicsConfig().requestDelayMs);
      } else if (options.manifestPath) {
        const existing = metadata.doi ? existingByDoi.get(normalizeDoi(metadata.doi) ?? "") : null;
        if (existing?.metadata_status === "complete" && existing.title === metadata.title && existing.publication_date === metadata.publicationDate && existing.rsna_url === metadata.rsnaUrl) {
          metadata = { title: existing.title, journal: existing.journal, authors: existing.authors, publicationDate: existing.publication_date,
            publicationYear: existing.publication_year, volume: existing.volume, issue: existing.issue, pages: existing.pages, doi: existing.doi,
            rsnaUrl: existing.rsna_url, abstract: existing.abstract, keywords: existing.author_keywords, metadataSource: existing.metadata_source, rawMetadata: existing.raw_metadata };
          if (metadata.rawMetadata?.pubmed) metrics.pubmedMatched++; if (metadata.rawMetadata?.abstractSource === "pubmed") metrics.pubmedAbstracts++;
          if (metadata.rawMetadata?.crossref) metrics.crossrefFallbacks++; if (metadata.rawMetadata?.abstractSource === "crossref") metrics.crossrefAbstracts++;
        } else {
          const resolution = await resolveArticleMetadata(metadata); metadata = resolution.metadata;
          if (resolution.pubmedMatched) metrics.pubmedMatched++; if (resolution.pubmedAbstract) metrics.pubmedAbstracts++;
          if (resolution.crossrefQueried) metrics.crossrefFallbacks++; if (resolution.crossrefAbstract) metrics.crossrefAbstracts++;
        }
        cache.set(entry.articleUrl, metadata);
      }
      const inputHash = enrichmentHash(metadata, entry);
      const article = await upsertArticle(db, metadata, entry, inputHash); articleId = article.id;
      for (const membership of membershipsByArticle.get(entry.articleUrl) ?? []) { if (membership !== entry) await upsertSourceEntry(db, article.id, membership); metrics.sourceEntriesUpserted++; }
      metrics.metadataComplete++; if (metadata.doi) metrics.withDoi++; if (metadata.abstract) metrics.withAbstract++; else metrics.metadataOnly++;
      const canSkipEnrichment = !options.forceEnrich && article.enrichment_status === "complete" && article.enrichment_version === ENRICHMENT_VERSION && article.enrichment_input_hash === inputHash;
      let enrichment;
      if (canSkipEnrichment) {
        metrics.enrichmentSkipped++;
        const { data, error } = await db.from("radiographics_articles").select("generated_summary").eq("id", article.id).single(); if (error) throw error;
        const { data: rows, error: conceptsError } = await db.from("radiographics_article_concepts").select("importance,relevance_score,confidence,radiographics_concepts(canonical_name,concept_type,radiographics_concept_synonyms(synonym))").eq("article_id", article.id);
        if (conceptsError || !data?.generated_summary) throw conceptsError ?? new Error("Stored enrichment incomplete");
        enrichment = { summary: data.generated_summary as string, overallConfidence: 1, concepts: (rows ?? []).map((row: any) => ({ name: row.radiographics_concepts.canonical_name, type: row.radiographics_concepts.concept_type, importance: row.importance, relevanceScore: row.relevance_score, confidence: row.confidence, synonyms: (row.radiographics_concepts.radiographics_concept_synonyms ?? []).map((s: any) => s.synonym) })) };
      } else {
        try {
          const result = await enrichRadiographicsArticle(metadata, entry.sourceSubspecialty); enrichment = result.enrichment;
          await saveEnrichment(db, article.id, enrichment, result.model, metadata.abstract ? "abstract" : "metadata", inputHash); metrics.enriched++;
        } catch (error) { metrics.enrichmentFailures++; await markArticleFailure(db, article.id, "enrichment", error); await logIngestionFailure(db, runId, article.id, entry.articleUrl, "enrichment", error); console.warn(`[${index + 1}/${selected.length}] Enrichment failed — ${entry.title}`); return; }
      }
      const semanticInput = embeddingInput(metadata, enrichment, entry.sourceSubspecialty); const embeddingHash = stableHash(semanticInput);
      const canSkipEmbedding = !options.forceEmbed && article.embedding_status === "complete" && article.embedding_version === EMBEDDING_VERSION && (article.embedding_input_hash === embeddingHash || canSkipEnrichment);
      if (canSkipEmbedding) metrics.embeddingSkipped++; else {
        try { const result = await createRadiographicsEmbedding(semanticInput); await saveEmbedding(db, article.id, result.embedding, result.model, embeddingHash); metrics.embedded++; }
        catch (error) { metrics.embeddingFailures++; await markArticleFailure(db, article.id, "embedding", error); await logIngestionFailure(db, runId, article.id, entry.articleUrl, "embedding", error); }
      }
      console.log(`[${index + 1}/${selected.length}] Complete — ${metadata.doi ?? metadata.title}`);
    } catch (error) {
      await markArticleFailure(db, articleId, "metadata", error);
      await logIngestionFailure(db, runId, articleId, entry.articleUrl, "metadata", error);
      console.warn(`[${index + 1}/${selected.length}] Metadata failed — ${entry.articleUrl}: ${error instanceof Error ? error.message : "unknown error"}`);
    }
  });
  await finishIngestionRun(db, runId, metrics);
  return { discovery, selected, metrics, dryRun: false };
}

export async function radiographicsStatus() {
  const db = radiographicsDb();
  const rows: any[] = []; let from = 0;
  while (true) { const { data, error } = await db.from("radiographics_articles").select("id,title,doi,abstract,raw_metadata,enrichment_status,embedding_status,needs_review,last_error_code,last_error_message").range(from, from + 999); if (error) throw error; rows.push(...(data ?? [])); if ((data?.length ?? 0) < 1000) break; from += 1000; }
  const sourceResult = await db.from("radiographics_source_entries").select("id", { count: "exact", head: true }); if (sourceResult.error) throw sourceResult.error;
  const counts = Object.fromEntries(["complete", "failed", "pending", "skipped"].map((status) => [status, rows.filter((row) => row.enrichment_status === status).length]));
  const source = (row: any) => row.raw_metadata?.abstractSource;
  return { articles: rows.length, sourceEntries: sourceResult.count ?? 0, pubmedMatched: rows.filter((row: any) => row.raw_metadata?.pubmed).length,
    pubmedAbstracts: rows.filter((row: any) => source(row) === "pubmed").length, crossrefAbstracts: rows.filter((row: any) => source(row) === "crossref").length,
    metadataOnly: rows.filter((row) => !row.abstract).length, abstractCoverage: rows.length ? rows.filter((row) => row.abstract).length / rows.length : 0,
    enrichment: counts, embedded: rows.filter((row) => row.embedding_status === "complete").length, needsReview: rows.filter((row) => row.needs_review).length,
    failures: rows.filter((row) => row.enrichment_status === "failed" || row.embedding_status === "failed").map((row) => ({ title: row.title, doi: row.doi, code: row.last_error_code, message: row.last_error_message })), rows };
}

export async function reprocessStoredRadiographics(mode: "enrich" | "embed", options: PipelineOptions = {}) {
  const db = radiographicsDb();
  let query = db.from("radiographics_articles").select("*").order("publication_date", { ascending: false });
  if (options.retryFailures) query = query.eq(mode === "enrich" ? "enrichment_status" : "embedding_status", "failed");
  else if (mode === "embed" && !options.forceEmbed) query = query.eq("enrichment_status", "complete").neq("embedding_status", "complete");
  if (options.limit) query = query.limit(options.limit);
  const { data: articles, error } = await query; if (error) throw error;
  let completed = 0, skipped = 0, failed = 0;
  for (const article of articles ?? []) {
    try {
      const metadata: ArticleMetadata = { title: article.title, journal: article.journal, authors: article.authors, publicationDate: article.publication_date,
        publicationYear: article.publication_year, volume: article.volume, issue: article.issue, pages: article.pages, doi: article.doi,
        rsnaUrl: article.rsna_url, abstract: article.abstract, keywords: article.author_keywords, metadataSource: article.metadata_source, rawMetadata: article.raw_metadata };
      const inputHash = stableHash({ title: metadata.title, abstract: metadata.abstract, keywords: [...metadata.keywords].sort(), sourceSubspecialty: article.source_subspecialty });
      if (mode === "enrich") {
        if (!options.forceEnrich && article.enrichment_status === "complete" && article.enrichment_version === ENRICHMENT_VERSION && article.enrichment_input_hash === inputHash) { skipped++; continue; }
        const result = await enrichRadiographicsArticle(metadata, article.source_subspecialty);
        await saveEnrichment(db, article.id, result.enrichment, result.model, metadata.abstract ? "abstract" : "metadata", inputHash); completed++;
      } else {
        const { data: relations, error: relationError } = await db.from("radiographics_article_concepts").select("importance,relevance_score,confidence,radiographics_concepts(canonical_name,concept_type,radiographics_concept_synonyms(synonym))").eq("article_id", article.id);
        if (relationError || !article.generated_summary) throw relationError ?? new Error("Article must be enriched before embedding");
        const enrichment = { summary: article.generated_summary, overallConfidence: 1, concepts: (relations ?? []).map((row: any) => ({ name: row.radiographics_concepts.canonical_name, type: row.radiographics_concepts.concept_type, importance: row.importance, relevanceScore: row.relevance_score, confidence: row.confidence, synonyms: (row.radiographics_concepts.radiographics_concept_synonyms ?? []).map((s: any) => s.synonym) })) };
        const input = embeddingInput(metadata, enrichment, article.source_subspecialty); const inputHash = stableHash(input);
        if (!options.forceEmbed && article.embedding_status === "complete" && article.embedding_version === EMBEDDING_VERSION && article.embedding_input_hash === inputHash) { skipped++; continue; }
        const result = await createRadiographicsEmbedding(input); await saveEmbedding(db, article.id, result.embedding, result.model, inputHash); completed++;
      }
    } catch (reprocessError) { failed++; await markArticleFailure(db, article.id, mode === "enrich" ? "enrichment" : "embedding", reprocessError); }
  }
  return { mode, total: articles?.length ?? 0, completed, skipped, failed };
}

export async function writeIngestionReport(result: Awaited<ReturnType<typeof runRadiographicsIngestion>>, basename = "latest") {
  await mkdir("tests/results/radiographics", { recursive: true });
  const serializable = { ...result, discovery: { pages: result.discovery.pages, entries: result.discovery.entries, uniqueArticles: result.discovery.uniqueArticles }, generatedAt: new Date().toISOString() };
  await writeFile(`tests/results/radiographics/${basename}.json`, `${JSON.stringify(serializable, null, 2)}\n`);
  const m = result.metrics;
  const markdown = `# RadioGraphics ingestion report\n\nGenerated: ${serializable.generatedAt}\n\n| Metric | Count |\n|---|---:|\n${Object.entries(m).map(([k, v]) => `| ${k} | ${v} |`).join("\n")}\n`;
  await writeFile(`tests/results/radiographics/${basename}.md`, markdown);
}
