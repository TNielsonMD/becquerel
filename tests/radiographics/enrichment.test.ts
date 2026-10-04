import test from "node:test";
import assert from "node:assert/strict";
import { RadiographicsEnrichmentSchema } from "../../lib/radiographics/enrichmentSchema";

const valid = { summary: "Review of hepatocellular carcinoma and portal venous invasion on cross-sectional imaging.", overallConfidence: .95, concepts: [
  { name: "hepatocellular carcinoma", type: "pathology", importance: "primary", relevanceScore: .99, confidence: .99, synonyms: ["HCC"] },
  { name: "portal vein tumor thrombus", type: "imaging_finding", importance: "major", relevanceScore: .9, confidence: .9, synonyms: [] },
] };
test("accepts valid strict enrichment", () => assert.equal(RadiographicsEnrichmentSchema.parse(valid).concepts.length, 2));
test("rejects malformed categories and scores", () => assert.equal(RadiographicsEnrichmentSchema.safeParse({ ...valid, concepts: [{ ...valid.concepts[0], type: "other", relevanceScore: 2 }] }).success, false));
test("requires a primary concept", () => assert.equal(RadiographicsEnrichmentSchema.safeParse({ ...valid, concepts: valid.concepts.map((c) => ({ ...c, importance: "major" })) }).success, false));
test("rejects duplicate canonical synonyms", () => assert.equal(RadiographicsEnrichmentSchema.safeParse({ ...valid, concepts: [valid.concepts[0], { ...valid.concepts[0], name: "HCC" }] }).success, false));
