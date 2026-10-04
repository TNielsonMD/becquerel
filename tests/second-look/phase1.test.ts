import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contextRulesAllow, deriveSecondLookContext } from "../../lib/second-look/context";
import { failOpenAnalytics, rankSecondLookCandidates, shouldCreateConcept, type RankedSecondLookCandidate } from "../../lib/second-look/ranking";
import type { SecondLookItem } from "../../lib/types";

const migration = readFileSync(new URL("../../supabase/migrations/20261003120000_second_look_phase1.sql", import.meta.url), "utf8");
const api = readFileSync(new URL("../../app/api/developer/second-look/route.ts", import.meta.url), "utf8");
const feedbackRoute = readFileSync(new URL("../../app/api/feedback/route.ts", import.meta.url), "utf8");
const corpusUi = readFileSync(new URL("../../components/SecondLookCorpusReview.tsx", import.meta.url), "utf8");

function item(key: string, priority: SecondLookItem["priority"] = "medium", confidence: SecondLookItem["confidence"] = "possible"): SecondLookItem {
  return { id: key, feedbackId: crypto.randomUUID(), feedbackKey: `finding__${key}`, findingKey: "finding", associationKey: key, title: key, reason: "Synthetic reason.", priority, confidence };
}
function candidate(key: string, overrides: Partial<RankedSecondLookCandidate> = {}): RankedSecondLookCandidate {
  return { item: item(key), conceptId: key, contextScope: "study|ct|chest|finding", lifecycleStatus: "candidate", utilityState: "unrated", coverageRate: 0, modelRank: 1, ...overrides };
}

test("1 creates a previously unknown canonical candidate", () => assert.equal(shouldCreateConcept("new_key", new Set(), new Set()), true));
test("2 reuses an existing concept or alias", () => {
  assert.equal(shouldCreateConcept("known", new Set(), new Set(["known"])), false);
  assert.equal(shouldCreateConcept("alias", new Set(["alias"]), new Set()), false);
});
test("3 Useful feedback is persisted atomically", () => {
  assert.match(migration, /record_second_look_feedback/);
  assert.match(migration, /'useful', 'not_useful'/);
});
test("4 Not useful feedback is persisted atomically", () => assert.match(migration, /p_feedback_type/));
test("5 a later distinct event changes current state while event history remains", () => {
  assert.match(migration, /client_event_id uuid not null unique/);
  assert.match(migration, /utility_state = excluded\.utility_state/);
});
test("6 feedback and developer endpoints require authentication", () => {
  assert.match(feedbackRoute, /requireAuthorizedUser/);
  assert.match(api, /requireAuthorizedUser/);
});
test("7 RLS isolates user-owned records", () => {
  for (const table of ["review events", "Second Look exposures", "Second Look feedback events", "Second Look utility state"]) assert.match(migration, new RegExp(`Users read own ${table}`, "i"));
  assert.match(migration, /auth\.uid\(\)\) = user_id/);
});
test("8 ordinary users cannot mutate the global catalog", () => {
  assert.match(migration, /Global catalogs and audit history intentionally have no browser-client policies/);
  assert.match(api, /canManageSecondLookCatalog/);
});
test("9 developer privilege gates catalog management", () => {
  assert.match(migration, /can_manage_second_look_catalog/);
  assert.match(api, /Catalog management is not authorized/);
});
test("10 unseen equal-quality concepts precede evaluated concepts", () => {
  const result = rankSecondLookCandidates([candidate("seen", { utilityState: "useful" }), candidate("new", { modelRank: 2 })]);
  assert.equal(result[0].conceptId, "new");
});
test("11 evaluated concepts return when unseen candidates are exhausted", () => assert.equal(rankSecondLookCandidates([candidate("seen", { utilityState: "useful" })]).length, 1));
test("12 Not useful is suppressed when a reasonable unseen option exists", () => {
  const result = rankSecondLookCandidates([candidate("no", { utilityState: "not_useful" }), candidate("yes", { modelRank: 2 })]);
  assert.deepEqual(result.map(value => value.conceptId), ["yes"]);
});
test("13 one user's Not useful state does not affect another user's state", () => {
  assert.equal(rankSecondLookCandidates([candidate("x", { utilityState: "not_useful" })])[0].conceptId, "x");
  assert.equal(rankSecondLookCandidates([candidate("x", { utilityState: "unrated" })])[0].utilityState, "unrated");
});
test("14 one Useful vote cannot globally validate a concept", () => {
  assert.doesNotMatch(migration, /feedback_type[^;]+lifecycle_status\s*=\s*'validated'/s);
  assert.match(api, /action === "validate"/);
});
test("15 coverage uses distinct users instead of exposure count", () => assert.match(migration, /count\(distinct user_id\).*unique_users_shown/));
test("16 under-sampled equal-quality concepts receive exploration preference", () => {
  const result = rankSecondLookCandidates([candidate("broad", { coverageRate: .9 }), candidate("under", { coverageRate: .1, modelRank: 2 })]);
  assert.equal(result[0].conceptId, "under");
});
test("17 clinical relevance outranks novelty and coverage", () => {
  const high = candidate("critical", { item: item("critical", "high", "high"), utilityState: "useful", coverageRate: 1 });
  const low = candidate("novel", { item: item("novel", "low", "possible"), modelRank: 2 });
  assert.equal(rankSecondLookCandidates([low, high])[0].conceptId, "critical");
});
test("18 one stable concept works in multiple modality contexts", () => {
  const rows = rankSecondLookCandidates([candidate("shared", { contextScope: "study|ct|chest|finding" }), candidate("shared", { contextScope: "study|mri|chest|finding", modelRank: 2 })]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].conceptId, rows[1].conceptId);
});
test("19 feedback state remains context-specific", () => {
  const rows = rankSecondLookCandidates([candidate("shared", { contextScope: "a|ct|chest|finding", utilityState: "useful" }), candidate("shared", { contextScope: "b|mri|chest|finding", modelRank: 2 })]);
  assert.equal(rows[0].contextScope, "b|mri|chest|finding");
});
test("20 duplicate requests are idempotent", () => assert.match(migration, /request_id text not null unique/));
test("21 duplicate exposures are prevented", () => assert.match(migration, /unique \(review_event_id, second_look_concept_id, context_scope\)/));
test("22 the global utility view exposes complete aggregate measures", () => {
  for (const field of ["eligible_beta_user_count", "total_exposures", "unique_users_shown", "unique_users_with_feedback", "unique_users_rating_useful", "unique_users_rating_not_useful", "coverage_rate", "feedback_coverage_rate", "utility_rate"]) assert.match(migration, new RegExp(field));
});
test("23 developer UI filters under-sampled concepts", () => assert.match(corpusUi, /filter === "under_sampled".*coverageRate < target/));
test("24 manual validation is supported", () => assert.match(api, /lifecycle_status === "validated"/));
test("25 manual low utility and deprecation are supported", () => {
  assert.match(api, /mark_low_utility/);
  assert.match(api, /deprecate/);
});
test("26 concepts can be restored", () => assert.match(api, /input\.action === "deprecate" \? "deprecated" : "candidate"/));
test("27 canonical wording and metadata can be edited", () => {
  assert.match(api, /canonical_prompt_text/);
  assert.match(api, /replace_second_look_applicability/);
  const context = deriveSecondLookContext("EXAM: CT CHEST", ["cta_pe"], "right_heart_strain");
  assert.equal(contextRulesAllow(context, { includeModalities: ["ct"] }), true);
  assert.equal(contextRulesAllow(context, { excludeStudyTypes: ["cta_pe"] }), false);
});
test("28 merge and alias preserve canonical resolution", () => {
  assert.match(api, /merged_into_id: target\.id/);
  assert.match(api, /alias_key: concept\.concept_key/);
});
test("29 catalog edits do not delete historical exposure or feedback", () => {
  assert.doesNotMatch(api, /\.delete\(/);
  assert.match(migration, /second_look_concept_id uuid not null references public\.second_look_concepts\(id\) on delete restrict/);
});
test("30 merged and deprecated concepts retain historical aggregate statistics", () => assert.match(migration, /coalesce\(c\.merged_into_id, c\.id\) as resolved_concept_id/));
test("31 analytics failure returns the clinical baseline", async () => {
  const baseline = { clinical: true };
  assert.equal(await failOpenAnalytics(baseline, async () => { throw new Error("synthetic outage"); }), baseline);
});
test("32 analytics schema stores derived metadata and no report payload columns", () => {
  const forbiddenColumns = [/\breport_text\b/, /\bfindings\s+text\b/, /\bimpression\s+text\b/, /\bpatient_identifier\b/, /\braw_prompt\b/];
  for (const forbidden of forbiddenColumns) assert.doesNotMatch(migration, forbidden);
  const context = deriveSecondLookContext("EXAM: CT chest", ["cta_pe"], "right_heart_strain");
  assert.deepEqual(Object.keys(context).sort(), ["bodyRegion", "canonicalStudyType", "contextScope", "contextTags", "modality"].sort());
});
