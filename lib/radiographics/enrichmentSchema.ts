import { z } from "zod";
import { CONCEPT_TYPES } from "./types";
import { canonicalConceptKey } from "./normalize";

export const RadiographicsConceptSchema = z.object({
  name: z.string().min(2).max(140),
  type: z.enum(CONCEPT_TYPES),
  importance: z.enum(["primary", "major", "supporting"]),
  relevanceScore: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
  synonyms: z.array(z.string().min(1).max(100)).max(8),
}).strict();

export const RadiographicsEnrichmentSchema = z.object({
  summary: z.string().min(20).max(900),
  concepts: z.array(RadiographicsConceptSchema).min(1).max(30),
  overallConfidence: z.number().min(0).max(1),
}).strict().superRefine((value, ctx) => {
  const seen = new Set<string>();
  value.concepts.forEach((concept, index) => {
    const key = canonicalConceptKey(concept.name);
    if (seen.has(key)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["concepts", index, "name"], message: "Duplicate canonical concept" });
    seen.add(key);
  });
  if (!value.concepts.some((concept) => concept.importance === "primary")) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["concepts"], message: "At least one primary concept is required" });
  }
});

export type RadiographicsEnrichment = z.infer<typeof RadiographicsEnrichmentSchema>;
