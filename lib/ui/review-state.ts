export type ReviewState = 'awaiting' | 'ready' | 'reviewing' | 'complete' | 'changed' | 'failed';
export function reviewStateFor(report: string, analyzedReport: string, reviewing: boolean, failed: boolean, hasResult: boolean): ReviewState {
  if (reviewing) return 'reviewing';
  if (!report.trim()) return 'awaiting';
  if (failed) return 'failed';
  if (analyzedReport && report !== analyzedReport) return 'changed';
  return hasResult ? 'complete' : 'ready';
}
export function reviewStateMessage(state: ReviewState): string {
  return { awaiting:'Enter a report to begin.', ready:'Ready to review. Results will appear after analysis.', reviewing:'Reviewing the submitted report…', complete:'Review complete for this report.', changed:'Report changed since review. Review again to analyze the current wording.', failed:'Review unavailable. Results are incomplete; try reviewing again.' }[state];
}
