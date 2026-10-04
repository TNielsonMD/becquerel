export type TaxonomyDimension = "modality" | "study_type" | "body_region" | "context_tag";
export type TaxonomyStatus = "active" | "candidate" | "deprecated";

export type CanonicalTaxonomyOption = {
  id: string;
  dimension: TaxonomyDimension;
  key: string;
  label: string;
  status: TaxonomyStatus;
  aliases: string[];
  modalityKey: string | null;
  description: string | null;
  createdAt: string;
};

export type SecondLookTaxonomyCatalog = {
  options: CanonicalTaxonomyOption[];
  candidates: CanonicalTaxonomyOption[];
};
