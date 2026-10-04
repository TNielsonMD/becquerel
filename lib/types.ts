export type ThemeName = "light" | "refined-blue" | "monochromatic" | "warm";
export type FontFamilyName = "inter" | "ibm_plex_sans" | "atkinson_hyperlegible" | "neuton";
export type FontSizeName = "small" | "default" | "large";
export type TypographyPreferences = { fontFamily: FontFamilyName; fontSize: FontSizeName };
export type ReviewMode = "full" | "impression_only";
export const DEFAULT_TYPOGRAPHY: TypographyPreferences = { fontFamily: "inter", fontSize: "default" };
export type Priority = "high" | "medium" | "low";
export type Confidence = "definite" | "high" | "possible" | "needs_image_confirmation";
export type SecondLookFeedbackValue = "useful" | "not_useful";
export type SecondLookUtilityState = "unrated" | SecondLookFeedbackValue;

export type SecondLookItem = {
  id: string;
  /** One display instance. Generated server-side; never derived from report text. */
  feedbackId: string;
  /** Stable concept key used for aggregate ranking/analytics. */
  feedbackKey: string;
  /** Primary finding that triggered the prompt, e.g. cirrhosis. */
  findingKey: string;
  /** Primary association/check, e.g. portal_vein_thrombosis. */
  associationKey: string;
  title: string;
  reason: string;
  priority: Priority;
  confidence: Exclude<Confidence, "definite">;
  /** Contextual Phase I state. Rated concepts do not ask for feedback again. */
  utilityState?: SecondLookUtilityState;
  /** Stable, PHI-free context identity used by the exposure record. */
  contextScope?: string;
};

export type EditCategory =
  | "dictation_error"
  | "terminology_error"
  | "anatomic_error"
  | "contradiction"
  | "clinically_important_omission"
  | "significant_clarity"
  | "report_integrity";

export type ReportEdit = {
  id: string;
  section: string;
  category: EditCategory;
  severity: Priority;
  confidence: Confidence;
  originalText: string;
  replacementText: string;
  why: string;
};

export type LearnAssociationStatus = "reported_present" | "reported_absent" | "review_if_relevant";

export type LearnAssociation = {
  finding: string;
  status: LearnAssociationStatus;
};

/** Lightweight canonical identifiers only; Review does not generate teaching content. */
export type LearnTopicDescriptor = {
  topicKey: string;
  title: string;
};

export type ReviewResponse = {
  secondLook: SecondLookItem[];
  edits: ReportEdit[];
  impression: string[];
  learnTopics: LearnTopicDescriptor[];
  /** Deterministic study tags only; safe for PHI-free feedback stratification. */
  studyTags: string[];
};

export type ReconciliationAlert = {
  category: "material_internal_contradiction";
  message: string;
};

export type ImpressionOnlyResponse = {
  impression: string[];
  reconciliationAlerts: ReconciliationAlert[];
};

export type LearningReference = {
  source: "radiopaedia" | "radiographics";
  title: string;
  url: string;
};

export type SuggestedReadingResource = {
  id: string;
  saveKey: string;
  source: "radiographics" | "radiopaedia" | "acr";
  sourceLabel: string;
  title: string;
  summary: string | null;
  abstractExcerpt: string | null;
  publicationYear: number | null;
  url: string;
  matchedTopicKey: string | null;
  matchedTopicTitle: string | null;
  radiopaediaMappingId?: string;
  radiopaediaStatus?: "candidate" | "verified";
  canManageMapping?: boolean;
};

export type RadiopaediaMapping = {
  id: string;
  canonical_topic: string;
  normalized_topic: string;
  radiopaedia_slug: string;
  radiopaedia_url: string;
  status: "candidate" | "verified" | "rejected";
};

/** Generic, PHI-free educational object suitable for repository reuse. */
export type CanonicalLearnTopic = {
  topicKey: string;
  title: string;
  associations: string[];
  imagingPearls: string[];
  mimics: string[];
  managementImplications: string[];
  boardPearl: string | null;
};

/** Canonical educational object adapted for display. */
export type LearnTopic = {
  id: string;
  topicKey: string;
  title: string;
  associations: LearnAssociation[];
  imagingPearls: string[];
  mimics: string[];
  managementImplications: string[];
  boardPearl: string | null;
  references: LearningReference[];
};

export type LearnResponse = {
  topics: LearnTopic[];
  suggestedReading?: SuggestedReadingResource[];
  cache: {
    hits: number;
    misses: number;
  };
};

export type ReviewOptions = {
  secondLook: boolean;
  majorEditsOnly: boolean;
};
