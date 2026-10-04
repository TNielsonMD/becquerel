import { z } from "zod";

export const CanonicalTopicSchema = z.object({
  topicKey: z.string().regex(/^[a-z0-9_]+$/),
  title: z.string().min(1),
  associations: z.array(z.string().min(1)).max(12),
  imagingPearls: z.array(z.string().min(1)).max(4),
  mimics: z.array(z.string().min(1)).max(4),
  managementImplications: z.array(z.string().min(1)).max(4),
  boardPearl: z.string().nullable(),
});

export const LearnModelSchema = z.object({
  topics: z.array(CanonicalTopicSchema).min(1).max(4),
});

export type LearnModelOutput = z.infer<typeof LearnModelSchema>;
