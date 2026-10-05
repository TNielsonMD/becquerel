import type { BecqiSource } from "./types";
export type BecqiSearchMode = "disabled" | "cache_only" | "live";
/** A future provider only accepts a concept de-identified by the shared privacy layer. Never a report. */
export interface BecqiResourceSearchProvider {
  search(input: { deidentifiedConcept: string }, signal?: AbortSignal): Promise<BecqiSource[]>;
}
export function resourceSearchConfiguration() {
  const requested = process.env.BECQI_WEB_SEARCH_MODE || "disabled";
  if (!["disabled", "cache_only", "live"].includes(requested)) throw new Error("Invalid Becqi search mode.");
  // Fail closed until a provider and its privacy/BAA eligibility have been approved and implemented.
  return { requestedMode: requested as BecqiSearchMode, effectiveMode: "disabled" as const, available: false };
}
export const disabledResourceSearchProvider: BecqiResourceSearchProvider = { async search() { return []; } };
