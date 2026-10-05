import { z } from "zod";
import { ReviewModelSchema } from "@/lib/ai/schemas/review";
import { ImpressionOnlyModelSchema } from "@/lib/ai/schemas/impression";
import type { ActiveCaseContext } from "./types";
const text = z.string().max(100_000);
const key = z.string().max(160);
export const ActiveCaseContextSchema: z.ZodType<ActiveCaseContext> = z.object({
  id: z.string().uuid(), version: z.number().int().positive().max(1_000_000),
  study: z.object({ modality: key, contextTags: z.array(key).max(30), studyType: key.optional(), bodyRegions: z.array(key).max(20).optional() }).strict().optional(),
  report: z.object({ original: text.optional(), currentFindings: text.optional(), currentImpression: text.optional() }).strict().optional(),
  review: z.object({
    secondLook: z.array(ReviewModelSchema.shape.secondLook.element.extend({ id: key, feedbackId: z.string().uuid(), utilityState: z.enum(["unrated", "useful", "not_useful"]).optional(), contextScope: z.string().max(500).optional() }).strict()).max(4).optional(),
    edits: z.array(ReviewModelSchema.shape.edits.element.extend({ id: key }).strict()).max(100).optional(),
    reconciliationAlerts: ImpressionOnlyModelSchema.shape.reconciliationAlerts.optional(),
    topics: ReviewModelSchema.shape.learnTopics.optional(),
  }).strict().optional(),
  metadata: z.object({ reviewMode: z.enum(["full", "impression_only"]), createdAt: z.string().datetime(), updatedAt: z.string().datetime() }).strict(),
}).strict();
