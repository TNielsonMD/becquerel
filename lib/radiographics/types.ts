export const CONCEPT_TYPES = ["subspecialty", "anatomy", "pathology", "imaging_finding", "modality", "technique", "procedure", "clinical_scenario", "differential", "staging", "treatment_response", "complication"] as const;
export type ConceptType = typeof CONCEPT_TYPES[number];
export type ConceptImportance = "primary" | "major" | "supporting";

export type SourcePage = { label: string; url: string };
export type SourceEntry = {
  sourceEntryKey?: string;
  sourceCollection: "RG TEAM Top 10";
  sourceSubspecialty: string;
  sourceListLabel: string | null;
  sourcePageUrl: string;
  articleUrl: string;
  title: string;
  position: number;
};

export type ArticleMetadata = {
  title: string;
  journal: string;
  authors: string[];
  publicationDate: string | null;
  publicationYear: number | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  doi: string | null;
  rsnaUrl: string;
  abstract: string | null;
  keywords: string[];
  metadataSource: "rsna" | "crossref" | "pubmed" | "combined";
  rawMetadata: Record<string, unknown>;
};

export type MetadataResolution = {
  metadata: ArticleMetadata;
  pubmedMatched: boolean;
  pubmedAbstract: boolean;
  crossrefQueried: boolean;
  crossrefAbstract: boolean;
};

export type EnrichedConcept = {
  name: string;
  type: ConceptType;
  importance: ConceptImportance;
  relevanceScore: number;
  confidence: number;
  synonyms: string[];
};
export type ArticleEnrichment = { summary: string; concepts: EnrichedConcept[]; overallConfidence: number };

export type SearchInput = { query: string; concepts?: string[]; subspecialty?: string; modality?: string; limit?: number };
export type SearchResult = {
  articleId: string; title: string; authors: string[]; publicationDate: string | null; doi: string | null;
  rsnaUrl: string; summary: string | null; matchedConcepts: string[]; relevanceScore: number;
  semanticScore: number; conceptScore: number;
};
