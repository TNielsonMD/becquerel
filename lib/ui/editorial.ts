/** Display-only technical acronym normalization; never changes report text. */
export function normalizeTechnicalNames(text: string) {
  return text.replace(/\b(mri|ct|cta|mra|pet|acr|rsna|hcc|li-rads|o-rads)\b/gi, value => value.toUpperCase());
}
