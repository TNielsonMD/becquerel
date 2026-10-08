import type { ReportEdit } from '@/lib/types';

/** Conservative application boundary; model prose is not automatically report-ready. */
export function hasAdvisoryLanguage(text: string): boolean {
  if (/\b(confirm|verify|resolve|reconcile|retain|choose|select|delete|remove|replace|insert|omit|ensure)\b|\b(suggested|corrected|final)\s+(wording|text)\b|\b(if|once|when)\s+(the\s+)?(images?|imaging)\b|\[[^\]]+\]/i.test(text)) return true;
  return /\b(after|pending|following|upon)\s+(image\s+)?(confirmation|review|verification)\b|\b(retain|choose|select)\s+(either|one)\b|\b(requires?|needs?|awaiting)\s+(image\s+)?confirmation\b|\b(confirm|verify|resolve|reconcile)\s+(on|with|against|the|whether|before)\b|\b(as appropriate|insert here|placeholder|suggested wording|replace with|remove from report)\b|\[(?:insert|confirm|choose|resolve|placeholder)[^\]]*\]/i.test(text);
}

export function editNeedsResolution(edit: ReportEdit): boolean {
  return edit.category === 'contradiction' || edit.confidence === 'possible' || edit.confidence === 'needs_image_confirmation' || hasAdvisoryLanguage(edit.replacementText);
}

export function applyReportEdit(report: string, edit: ReportEdit, confirmedWording?: string): string {
  if (!edit.originalText || edit.originalText.startsWith('Duplicated acquisition') || !report.includes(edit.originalText)) return report;
  if (editNeedsResolution(edit) && !confirmedWording?.trim()) return report;
  const replacement = confirmedWording === undefined ? edit.replacementText : confirmedWording.trim();
  if (hasAdvisoryLanguage(replacement)) return report;
  return report.replace(edit.originalText, replacement);
}
