export type ResourceType = 'radiographics_article' | 'radiopaedia' | 'learn_topic' | 'paper';
export type BecquerelResource = {
  id: string; type: ResourceType; title: string; relevanceScore: number;
  doi?: string; pmid?: string; url?: string; journal?: string; publicationYear?: number;
  canonicalConceptKeys: string[]; matchedConcepts: string[]; saveable: boolean;
};
export type ResourceSearchInput = {
  query?: string; concepts?: string[]; caseText?: string; modality?: string; studyType?: string;
  bodyRegions?: string[]; contextTags?: string[]; types?: ResourceType[]; limit?: number; excludeIds?: string[];
};
