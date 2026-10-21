import { getOpenAIClient } from "@/lib/ai/client";
import type { ArticleMetadata, ArticleEnrichment } from "./types";
import { EMBEDDING_DIMENSIONS, radiographicsConfig } from "./config";
import { currentLatencyTrace, traceStage } from "@/lib/latency/trace";

export function embeddingInput(metadata: ArticleMetadata, enrichment: ArticleEnrichment, subspecialty: string) {
  const grouped = (importance: string) => enrichment.concepts.filter((c) => c.importance === importance).map((c) => c.name).sort((a, b) => a.localeCompare(b)).join(", ");
  return [`Title: ${metadata.title}`, `Summary: ${enrichment.summary}`, metadata.abstract ? `Abstract: ${metadata.abstract}` : "",
    `Primary concepts: ${grouped("primary")}`, `Major concepts: ${grouped("major")}`, `Supporting concepts: ${grouped("supporting")}`, `Subspecialty: ${subspecialty}`].filter(Boolean).join("\n");
}

export async function createRadiographicsEmbedding(input: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const { embeddingModel } = radiographicsConfig();
  const callNumber = (currentLatencyTrace()?.events.filter(event => event.category === "model").length ?? 0) + 1;
  const modelTimingMetadata = { callNumber, model: embeddingModel, reasoningEffort: "not_applicable", dependsOn: "learn.suggested_reading.catalog_check", inputTokens: null as number | null, totalTokens: null as number | null };
  const response = await traceStage("radiographics.embedding_api", "model", () => getOpenAIClient().embeddings.create({ model: embeddingModel, input, encoding_format: "float", dimensions: EMBEDDING_DIMENSIONS }, ...(signal ? [{ signal }] : [])), modelTimingMetadata);
  modelTimingMetadata.inputTokens = response.usage?.prompt_tokens ?? null;
  modelTimingMetadata.totalTokens = response.usage?.total_tokens ?? null;
  signal?.throwIfAborted();
  const embedding = response.data[0]?.embedding;
  if (!embedding || embedding.length !== EMBEDDING_DIMENSIONS) throw new Error(`Expected ${EMBEDDING_DIMENSIONS}-dimension embedding`);
  return { embedding, model: response.model, usage: response.usage };
}
