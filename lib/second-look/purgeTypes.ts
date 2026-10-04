export type SecondLookPurgePreview = {
  reviewEventId: string;
  requestId: string;
  createdAt: string;
  exposureCount: number;
  feedbackEventCount: number;
  legacyFeedbackCount: number;
  feedbacklessExposureCount: number;
  utilityStateCount: number;
  affectedConceptCount: number;
  safeCandidateConceptCount: number;
  retainedConceptCount: number;
  affectedTaxonomyCandidateCount: number;
  safeCandidateTaxonomyCount: number;
  retainedTaxonomyCount: number;
};

export type SecondLookPurgeResult = SecondLookPurgePreview & {
  purged: true;
  deletedCandidateConceptCount: number;
  deletedCandidateTaxonomyCount: number;
};
