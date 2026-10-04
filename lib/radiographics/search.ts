import { createRadiographicsEmbedding } from "./embedding";
import { radiographicsDb } from "./database";
import type { SearchInput, SearchResult } from "./types";
import { canonicalConceptKey } from "./normalize";
import { traceStage } from "@/lib/latency/trace";

export async function searchRadiographicsArticles(input: SearchInput): Promise<SearchResult[]> {
  const { embedding } = await createRadiographicsEmbedding(input.query);
  const concepts = [...new Set((input.concepts ?? []).map(canonicalConceptKey))];
  const { data, error } = await traceStage("radiographics.rpc_search", "database", () => radiographicsDb().rpc("search_radiographics_articles", {
    query_embedding: embedding, query_concepts: concepts, query_subspecialty: input.subspecialty ?? null,
    query_modality: input.modality ?? null, result_limit: Math.max(1, Math.min(input.limit ?? 10, 50)),
  }), { operation: "rpc", rpc: "search_radiographics_articles", resultLimit: Math.max(1, Math.min(input.limit ?? 10, 50)) });
  if (error) throw error;
  return (data ?? []).map((row: Record<string, unknown>) => ({ articleId: String(row.article_id), title: String(row.title),
    authors: row.authors as string[], publicationDate: row.publication_date as string | null, doi: row.doi as string | null,
    rsnaUrl: String(row.rsna_url), summary: row.summary as string | null, matchedConcepts: row.matched_concepts as string[],
    relevanceScore: Number(row.relevance_score), semanticScore: Number(row.semantic_score), conceptScore: Number(row.concept_score) }));
}
