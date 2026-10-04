import { z } from "zod";

export const ImpressionOnlyModelSchema = z.object({
  impression: z.array(z.string().min(1)).max(8),
  reconciliationAlerts: z.array(z.object({
    category: z.literal("material_internal_contradiction"),
    message: z.string().min(1),
  })).max(2),
}).strict();

export type ImpressionOnlyModelOutput = z.infer<typeof ImpressionOnlyModelSchema>;
