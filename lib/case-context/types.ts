import type { ImpressionOnlyResponse, LearnTopicDescriptor, ReconciliationAlert, ReportEdit, ReviewMode, ReviewResponse, SecondLookItem } from "@/lib/types";
import type { SecondLookContext } from "@/lib/second-look/context";

/** Canonical active workspace data. Clinical contents stay in client memory. */
export interface ActiveCaseContext {
  id: string;
  version: number;
  study?: Pick<SecondLookContext, "modality" | "contextTags"> & { studyType?: string; bodyRegions?: string[] };
  report?: { original?: string; currentFindings?: string; currentImpression?: string };
  review?: { secondLook?: SecondLookItem[]; edits?: ReportEdit[]; reconciliationAlerts?: ReconciliationAlert[]; topics?: LearnTopicDescriptor[] };
  metadata: { reviewMode: ReviewMode; createdAt: string; updatedAt: string };
}
export type WorkspaceCaseState = { report: string; original: string; review: ReviewResponse | null; impressionOnly: ImpressionOnlyResponse | null; reviewMode: ReviewMode };
