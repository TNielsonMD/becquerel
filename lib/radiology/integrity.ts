export type IntegrityHint = {
  type: "duplicate_text" | "template_placeholder" | "possible_dictation";
  text: string;
  context?: string;
};

export function detectIntegrityIssues(report: string): IntegrityHint[] {
  const hints: IntegrityHint[] = [];
  const lower = report.toLowerCase();

  const placeholders = report.match(/\b(?:bt|tbd|xxx|xx|___)\b(?:\s*(?:sec|seconds|cm|mm|ml))?/gi) ?? [];
  for (const text of [...new Set(placeholders)]) {
    hints.push({ type: "template_placeholder", text });
  }

  if ((lower.match(/patient weight:/g) ?? []).length > 1 || (lower.match(/iv contrast:/g) ?? []).length > 1) {
    hints.push({
      type: "duplicate_text",
      text: "Repeated acquisition/contrast metadata detected in technique.",
    });
  }

  if (/\bliquid stool\b/i.test(report)) {
    hints.push({
      type: "possible_dictation",
      text: "Phrase 'liquid stool' detected outside the colon; confirm intended terminology.",
    });
  }

  return hints.slice(0, 8);
}
