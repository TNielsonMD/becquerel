import { z } from "zod";

const ConceptGroupSchema = z.object({
  concept: z.string().regex(/^[a-z0-9_]+$/),
  acceptable: z.array(z.string().min(1)).min(1),
}).strict();

export const FixtureSchema = z.object({
  id: z.string().min(1),
  report: z.string().min(20).max(100_000),
  mustCatch: z.array(z.string().min(1)),
  // Every required group is expected; optional groups carry no requirement.
  requiredSecondLookConcepts: z.array(ConceptGroupSchema).default([]),
  optionalSecondLookConcepts: z.array(ConceptGroupSchema).default([]),
  // When nonempty, at least one group in this list is expected, not all of them.
  secondLookShouldIncludeAny: z.array(ConceptGroupSchema).default([]),
  mustNotDo: z.array(z.string().min(1)),
}).strict().superRefine((fixture, ctx) => {
  const groups = [...fixture.requiredSecondLookConcepts, ...fixture.optionalSecondLookConcepts, ...fixture.secondLookShouldIncludeAny];
  if (new Set(groups.map(g => g.concept)).size !== groups.length) {
    ctx.addIssue({ code: "custom", message: "Second Look group IDs must be unique within a fixture." });
  }
});

export function secondLookGroups(fixture: z.infer<typeof FixtureSchema>) {
  return [
    ...fixture.requiredSecondLookConcepts.map(g => ({ ...g, requirement: "required" as const })),
    ...fixture.optionalSecondLookConcepts.map(g => ({ ...g, requirement: "optional" as const })),
    ...fixture.secondLookShouldIncludeAny.map(g => ({ ...g, requirement: "alternative" as const })),
  ];
}
