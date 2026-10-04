import { z } from "zod";

const snakeKey = z.string().regex(/^[a-z0-9_]+$/);

export const ReviewModelSchema = z.object({
  secondLook: z.array(
    z.object({
      feedbackKey: snakeKey,
      findingKey: snakeKey,
      associationKey: snakeKey,
      title: z.string().min(1),
      reason: z.string().min(1),
      priority: z.enum(["high", "medium", "low"]),
      confidence: z.enum(["high", "possible", "needs_image_confirmation"]),
    }),
  ).max(4),
  edits: z.array(
    z.object({
      section: z.string().min(1).describe("Findings subsection or report-integrity section only. Never Impression."),
      category: z.enum([
        "dictation_error",
        "terminology_error",
        "anatomic_error",
        "contradiction",
        "clinically_important_omission",
        "significant_clarity",
        "report_integrity",
      ]),
      severity: z.enum(["high", "medium", "low"]),
      confidence: z.enum(["definite", "high", "possible", "needs_image_confirmation"]),
      originalText: z.string(),
      replacementText: z.string(),
      why: z.string().min(1),
    }),
  ),
  impression: z.array(z.string().min(1)).max(8),
  learnTopics: z.array(
    z.object({
      topicKey: snakeKey,
      title: z.string().min(1),
    }),
  ).max(4),
});

export type ReviewModelOutput = z.infer<typeof ReviewModelSchema>;
