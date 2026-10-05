import { detectStudyTags } from "@/lib/radiology/studies";
import { deriveSecondLookContext } from "@/lib/second-look/context";
import type { ActiveCaseContext, WorkspaceCaseState } from "./types";

export function caseSnapshot(state: WorkspaceCaseState): Omit<ActiveCaseContext, "id" | "version" | "metadata"> & { reviewMode: WorkspaceCaseState["reviewMode"] } | null {
  if (!state.report.trim()) return null;
  const tags = state.review?.studyTags ?? detectStudyTags(state.report);
  const study = deriveSecondLookContext(state.report, tags, "");
  const impression = state.report.match(/(?:^|\n)\s*IMPRESSION\s*:\s*([\s\S]*)$/i);
  const originalImpression = state.original.match(/(?:^|\n)\s*IMPRESSION\s*:\s*([\s\S]*)$/i);
  const manuallyChangedImpression = impression && originalImpression && impression[1].trim() !== originalImpression[1].trim();
  const generated = state.impressionOnly?.impression ?? state.review?.impression;
  return {
    study: { modality: study.modality, studyType: study.canonicalStudyType, bodyRegions: [study.bodyRegion], contextTags: tags },
    report: { original: state.original || state.report, currentFindings: impression ? state.report.slice(0, impression.index).trim() : state.report,
      ...(manuallyChangedImpression ? { currentImpression: impression[1].trim() } : generated?.length ? { currentImpression: generated.join("\n") } : impression ? { currentImpression: impression[1].trim() } : {}) },
    ...(state.review ? { review: { secondLook: state.review.secondLook, edits: state.review.edits, topics: state.review.learnTopics } }
      : state.impressionOnly ? { review: { reconciliationAlerts: state.impressionOnly.reconciliationAlerts } } : {}),
    reviewMode: state.reviewMode,
  };
}

export function advanceCaseContext(previous: ActiveCaseContext | null, state: WorkspaceCaseState, newCase = false, now = new Date().toISOString(), uuid = () => crypto.randomUUID()): ActiveCaseContext | null {
  const snapshot = caseSnapshot(state);
  if (!snapshot) return null;
  const { reviewMode, ...data } = snapshot;
  if (previous && !newCase) {
    const { id: _id, version: _version, metadata, ...old } = previous;
    if (JSON.stringify(old) === JSON.stringify(data) && metadata.reviewMode === reviewMode) return previous;
  }
  return { ...data, id: previous && !newCase ? previous.id : uuid(), version: previous && !newCase ? previous.version + 1 : 1,
    metadata: { reviewMode, createdAt: previous && !newCase ? previous.metadata.createdAt : now, updatedAt: now } };
}
