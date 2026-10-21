import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ImpressionOnlyModelSchema } from "../../lib/ai/schemas/impression";
import { IMPRESSION_ONLY_PROMPT } from "../../lib/ai/prompts/impressionPrompt";
import { buildMockImpression } from "../../lib/mock/impression";
import { RECONCILIATION_FIXTURES } from "./fixtures";

test("Impression Only contract contains only impression and reconciliationAlerts", () => {
  const parsed = ImpressionOnlyModelSchema.parse({ impression: ["No acute abnormality."], reconciliationAlerts: [] });
  assert.deepEqual(Object.keys(parsed).sort(), ["impression", "reconciliationAlerts"]);
  assert.throws(() => ImpressionOnlyModelSchema.parse({ ...parsed, secondLook: [] }));
  assert.throws(() => ImpressionOnlyModelSchema.parse({ ...parsed, edits: [] }));
  assert.throws(() => ImpressionOnlyModelSchema.parse({ ...parsed, learnTopics: [] }));
});

test("reconciliation alerts are narrowly typed and capped at two", () => {
  const alert = { category: "material_internal_contradiction", message: "A material conflict exists." };
  assert.equal(ImpressionOnlyModelSchema.parse({ impression: [], reconciliationAlerts: [alert, alert] }).reconciliationAlerts.length, 2);
  assert.throws(() => ImpressionOnlyModelSchema.parse({ impression: [], reconciliationAlerts: [alert, alert, alert] }));
  assert.throws(() => ImpressionOnlyModelSchema.parse({ impression: [], reconciliationAlerts: [{ category: "style", message: "Style." }] }));
});

test("prompt defines the high-threshold examples and false-positive exclusions", () => {
  for (const phrase of ["organ explicitly absent", "explicit negative and definite positive", "major left/right conflict", "Most reports should have no alerts", "do not guess", "reasonable differential diagnoses", "postoperative anatomy"]) assert.match(IMPRESSION_ONLY_PROMPT, new RegExp(phrase, "i"));
  assert.doesNotMatch(IMPRESSION_ONLY_PROMPT, /second look item|learning topic candidates|report integrity hints/i);
  assert.equal(RECONCILIATION_FIXTURES.filter(item => item.expectAlert).length, 3);
  assert.ok(RECONCILIATION_FIXTURES.filter(item => !item.expectAlert).length >= 6);
});

test("mock path preserves the minimal transport contract", () => {
  const result = buildMockImpression("FINDINGS: No acute abnormality.\nIMPRESSION:\n1. No acute abnormality.");
  assert.deepEqual(Object.keys(result).sort(), ["impression", "reconciliationAlerts"]);
  assert.deepEqual(result.impression, ["No acute abnormality."]);
});

test("route is protected and invokes only the dedicated Impression service", async () => {
  const route = await readFile("app/api/impression/route.ts", "utf8");
  assert.match(route, /requireAuthorizedUser/);
  assert.match(route, /generateImpressionOnly/);
  assert.doesNotMatch(route, /reviewReport|applySecondLook|resolveLearnTopics/);
  assert.match(route, /Cache-Control.*no-store/);
});

test("mode switching is centralized and clears report-specific state", async () => {
  const app = await readFile("components/BecquerelApp.tsx", "utf8");
  const start = app.indexOf("function resetWorkspaceForModeChange");
  const end = app.indexOf("function changeReviewMode", start);
  const reset = app.slice(start, end);
  for (const setter of ["setReport", "setReview", "setImpressionOnly", "setLearn", "setReviewError", "setSecondLookFeedback"]) assert.match(reset, new RegExp(`${setter}\\(`));
  assert.match(app, /changeReviewMode[\s\S]*resetWorkspaceForModeChange\(\)/);
  assert.match(app, /continueFeatureIntent[\s\S]*resetWorkspaceForModeChange\(\)/);
});

test("preference architecture preserves Full Review feature values", async () => {
  const auth = await readFile("lib/auth/authorization-policy.ts", "utf8");
  const route = await readFile("app/api/preferences/route.ts", "utf8");
  const migration = await readFile("supabase/migrations/20261003150000_impression_only_mode.sql", "utf8");
  assert.match(auth, /reviewMode: "full"/);
  assert.match(route, /reviewMode: z\.enum\(\["full", "impression_only"\]\)/);
  assert.match(migration, /review_mode in \('full', 'impression_only'\)/);
  assert.doesNotMatch(migration, /second_look_enabled\s*=|major_edits_only\s*=|learn_enabled\s*=/);
  assert.doesNotMatch(migration, /add column[^;]*(report_text|impression_history|clinical_history|accession_number)/i);
});
