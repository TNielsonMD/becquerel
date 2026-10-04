/** Remove list markers supplied by the model; the UI and report add their own. */
export function stripImpressionNumber(item: string) {
  return item.replace(/^\s*(?:\d+[.)]\s+)+/, "").trim();
}
