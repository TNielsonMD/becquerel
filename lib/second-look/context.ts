import type { StudyTag } from "@/lib/radiology/studies";

export type SecondLookContext = {
  canonicalStudyType: string;
  modality: string;
  bodyRegion: string;
  contextTags: string[];
  contextScope: string;
};

export type SecondLookContextRules = {
  includeStudyTypes?: string[];
  excludeStudyTypes?: string[];
  includeModalities?: string[];
  excludeModalities?: string[];
  includeBodyRegions?: string[];
  excludeBodyRegions?: string[];
  includeContextTags?: string[];
  excludeContextTags?: string[];
};

export function contextRulesAllow(context: SecondLookContext, rules: SecondLookContextRules) {
  return included(context.canonicalStudyType, rules.includeStudyTypes)
    && !rules.excludeStudyTypes?.includes(context.canonicalStudyType)
    && included(context.modality, rules.includeModalities)
    && !rules.excludeModalities?.includes(context.modality)
    && included(context.bodyRegion, rules.includeBodyRegions)
    && !rules.excludeBodyRegions?.includes(context.bodyRegion)
    && (!rules.includeContextTags?.length || rules.includeContextTags.some(tag => context.contextTags.includes(tag)))
    && !rules.excludeContextTags?.some(tag => context.contextTags.includes(tag));
}

function included(value: string, allowed?: string[]) {
  return !allowed?.length || allowed.includes(value);
}

export function deriveSecondLookContext(report: string, studyTags: string[], findingKey: string): SecondLookContext {
  const lower = report.toLowerCase();
  const canonicalStudyType = studyTags.find(tag => tag !== "generic") ?? "generic";
  const modality = detectModality(lower);
  const bodyRegion = detectBodyRegion(lower, studyTags as StudyTag[]);
  const contextTags = [findingKey].filter(isMetadataKey);
  return {
    canonicalStudyType,
    modality,
    bodyRegion,
    contextTags,
    contextScope: [canonicalStudyType, modality, bodyRegion, findingKey].join("|"),
  };
}

export function isMetadataKey(value: string) {
  return /^[a-z][a-z0-9_]{1,119}$/.test(value);
}

function detectModality(report: string) {
  if (/\b(pet|positron emission)\b/.test(report)) return "pet";
  if (/\b(mri|mr |magnetic resonance)\b/.test(report)) return "mri";
  if (/\b(ultrasound|sonogram|sonographic|doppler)\b/.test(report)) return "ultrasound";
  if (/\b(mammogram|mammography)\b/.test(report)) return "mammography";
  if (/\b(nuclear medicine|scintigraphy|spect)\b/.test(report)) return "nuclear_medicine";
  if (/\b(ct|computed tomography|cta|ct angio)\b/.test(report)) return "ct";
  if (/\b(x-ray|radiograph|radiography)\b/.test(report)) return "radiograph";
  return "other";
}

function detectBodyRegion(report: string, studyTags: StudyTag[]) {
  if (studyTags.includes("trauma_cap")) return "multiregion";
  const regions = [
    ["head", /\b(brain|head|intracranial)\b/],
    ["head_neck", /\b(neck|cervical soft tissue|face|sinus)\b/],
    ["chest", /\b(chest|thorax|pulmonary|lung)\b/],
    ["abdomen_pelvis", /\b(abdomen|pelvis|hepatic|liver|renal|bowel)\b/],
    ["spine", /\b(spine|cervical|thoracic|lumbar)\b/],
    ["breast", /\b(breast|mammogra)\b/],
    ["upper_extremity", /\b(shoulder|elbow|wrist|hand|upper extremit)\b/],
    ["lower_extremity", /\b(hip|knee|ankle|foot|lower extremit)\b/],
  ] as const;
  const matched = regions.filter(([, pattern]) => pattern.test(report)).map(([name]) => name);
  return matched.length > 1 ? "multiregion" : matched[0] ?? "other";
}
