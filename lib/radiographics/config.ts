export const RADIOGRAPHICS_INDEX_URL = "https://pubs.rsna.org/page/radiographics/rgteam/top10Home";
export const PARSER_VERSION = "radiographics-parser-v1";
export const TAXONOMY_VERSION = "radiographics-taxonomy-v1";
export const ENRICHMENT_VERSION = "radiographics-enrichment-v1";
export const EMBEDDING_VERSION = "radiographics-embedding-v1";
export const INGESTION_VERSION = "radiographics-ingestion-v1";
export const DEFAULT_EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMENSIONS = 1536;

export function radiographicsConfig() {
  return {
    enrichmentModel: process.env.RADIOGRAPHICS_ENRICHMENT_MODEL || "gpt-5.6-luna",
    embeddingModel: process.env.RADIOGRAPHICS_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL,
    requestDelayMs: Number(process.env.RADIOGRAPHICS_REQUEST_DELAY_MS || 600),
  };
}
