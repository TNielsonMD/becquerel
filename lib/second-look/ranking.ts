import type { SecondLookItem } from "@/lib/types";

export type UtilityState = "unrated" | "useful" | "not_useful";
export type LifecycleStatus = "candidate" | "validated" | "low_utility" | "deprecated";

export type RankedSecondLookCandidate = {
  item: SecondLookItem;
  conceptId: string;
  contextScope: string;
  lifecycleStatus: LifecycleStatus;
  utilityState: UtilityState;
  coverageRate: number;
  modelRank: number;
};

export async function failOpenAnalytics<T>(baseline: T, operation: () => Promise<T>, onError?: (error: unknown) => void) {
  try { return await operation(); }
  catch (error) { onError?.(error); return baseline; }
}

export function shouldCreateConcept(conceptKey: string, aliasKeys: ReadonlySet<string>, existingKeys: ReadonlySet<string>) {
  return !aliasKeys.has(conceptKey) && !existingKeys.has(conceptKey);
}

const priorityRank = { high: 0, medium: 1, low: 2 } as const;
const confidenceRank = { high: 0, possible: 1, needs_image_confirmation: 2 } as const;
const utilityRank = { unrated: 0, useful: 1, not_useful: 2 } as const;
const lifecycleRank = { candidate: 0, validated: 1, low_utility: 2, deprecated: 3 } as const;

export function isConcreteClinicalIssue(candidate: RankedSecondLookCandidate) {
  return candidate.item.priority === "high" && candidate.item.confidence === "high";
}

export function rankSecondLookCandidates(candidates: RankedSecondLookCandidate[], maxItems = 4, coverageTarget = .5) {
  const unique = deduplicateCandidates(candidates);
  const lifecycleActive = unique.filter(candidate => candidate.lifecycleStatus === "candidate" || candidate.lifecycleStatus === "validated");
  const active = lifecycleActive.filter(candidate => isConcreteClinicalIssue(candidate) || candidate.utilityState !== "not_useful");
  const pool = active.length ? active : lifecycleActive;

  return [...pool].sort((left, right) => {
    // The model's clinical ordering remains authoritative before exploration.
    const clinical = priorityRank[left.item.priority] - priorityRank[right.item.priority]
      || confidenceRank[left.item.confidence] - confidenceRank[right.item.confidence];
    if (clinical) return clinical;
    const novelty = utilityRank[left.utilityState] - utilityRank[right.utilityState];
    if (novelty) return novelty;
    const leftUnderSampled = left.coverageRate < coverageTarget ? 0 : 1;
    const rightUnderSampled = right.coverageRate < coverageTarget ? 0 : 1;
    return leftUnderSampled - rightUnderSampled
      || left.coverageRate - right.coverageRate
      || lifecycleRank[left.lifecycleStatus] - lifecycleRank[right.lifecycleStatus]
      || left.modelRank - right.modelRank;
  }).slice(0, maxItems);
}

function deduplicateCandidates(candidates: RankedSecondLookCandidate[]) {
  const seen = new Set<string>();
  return candidates.filter(candidate => {
    const identity = `${candidate.conceptId}|${candidate.contextScope}`;
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}
