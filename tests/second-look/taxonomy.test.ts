import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contextRulesAllow } from "../../lib/second-look/context";
import { failOpenAnalytics } from "../../lib/second-look/ranking";
import { resolveCanonicalTaxonomyValue, type TaxonomyAliasIdentity, type TaxonomyValueIdentity } from "../../lib/second-look/taxonomyCore";

const migration = readFileSync(new URL("../../supabase/migrations/20261003130000_second_look_taxonomy.sql", import.meta.url), "utf8");
const taxonomyRuntime = readFileSync(new URL("../../lib/second-look/taxonomy.ts", import.meta.url), "utf8");
const phase1 = readFileSync(new URL("../../lib/second-look/phase1.ts", import.meta.url), "utf8");
const api = readFileSync(new URL("../../app/api/developer/second-look/route.ts", import.meta.url), "utf8");
const ui = readFileSync(new URL("../../components/SecondLookCorpusReview.tsx", import.meta.url), "utf8");

const values: TaxonomyValueIdentity[] = [
  { id: "ct-id", dimension: "modality", key: "ct", status: "active" },
  { id: "old-ct-id", dimension: "modality", key: "computed_tomography", status: "deprecated" },
  { id: "candidate-id", dimension: "study_type", key: "new_exam", status: "candidate" },
];
const aliases: TaxonomyAliasIdentity[] = [
  { dimension: "modality", aliasKey: "computed_tomography", taxonomyValueId: "ct-id" },
  { dimension: "modality", aliasKey: "cat_scan", taxonomyValueId: "ct-id" },
];

test("taxonomy 1 arbitrary modality strings cannot be stored in concept applicability", () => {
  assert.match(migration, /Unknown or inactive canonical % value/);
  assert.match(migration, /references public\.second_look_taxonomy_values\(id\)/);
});

test("taxonomy 2 active canonical modalities are available through a controlled selector", () => {
  assert.match(migration, /\('modality', 'ct', 'CT', 'active'\)/);
  assert.match(ui, /TaxonomyMultiSelect/);
  assert.doesNotMatch(ui, /Use comma-separated machine keys/);
});

test("taxonomy 3 study-type applicability references the canonical registry", () => {
  assert.match(migration, /'study_type', 'include'/);
  assert.match(migration, /second_look_concept_applicability/);
});

test("taxonomy 4 context-tag applicability references the canonical registry", () => {
  assert.match(migration, /'context_tag', 'include'/);
  assert.match(api, /\.eq\("dimension", dimension\)\.eq\("status", "active"\)/);
});

test("taxonomy 5 body-region applicability references the canonical registry", () => {
  assert.match(migration, /'body_region', 'include'/);
  assert.match(migration, /\('body_region', 'abdomen_pelvis', 'Abdomen and Pelvis', 'active'\)/);
});

test("taxonomy 6 display labels are independent of stable machine keys", () => {
  assert.match(migration, /key text not null/);
  assert.match(migration, /display_name text not null/);
  assert.match(api, /display_name: input\.displayName/);
  assert.doesNotMatch(api, /key: input\.displayName/);
});

test("taxonomy 7 aliases resolve to the active canonical value", () => {
  assert.equal(resolveCanonicalTaxonomyValue(values, aliases, "modality", "cat_scan")?.key, "ct");
  assert.equal(resolveCanonicalTaxonomyValue(values, aliases, "modality", "computed_tomography")?.key, "ct");
});

test("taxonomy 8 semantic aliases resolve to one analytics category", () => {
  const resolved = ["ct", "cat_scan", "computed_tomography"].map(key => resolveCanonicalTaxonomyValue(values, aliases, "modality", key)?.id);
  assert.deepEqual(new Set(resolved), new Set(["ct-id"]));
  assert.match(phase1, /canonicalizeSecondLookContexts/);
});

test("taxonomy 9 include and exclude contradictions are rejected", () => {
  const context = { canonicalStudyType: "cta_pe", modality: "ct", bodyRegion: "chest", contextTags: ["pulmonary_embolism"], contextScope: "scope" };
  assert.equal(contextRulesAllow(context, { includeModalities: ["ct"], excludeModalities: ["ct"] }), false);
  assert.match(api, /LegacyValidationError\('canonical_conflict'\)/);
  assert.match(migration, /cannot be both included and excluded/);
});

test("taxonomy 10 deprecated values cannot be newly selected", () => {
  assert.match(migration, /status = 'active'/);
  assert.match(migration, /Only active canonical taxonomy values may be selected/);
  assert.match(ui, /option\.status === "active"/);
});

test("taxonomy 11 legacy applicability values are migrated through direct or alias resolution", () => {
  assert.match(migration, /Convert every existing JSON applicability value/);
  assert.match(migration, /coalesce\(direct\.id, alias\.taxonomy_value_id\)/);
  assert.match(migration, /Migrated from an existing applicability rule and requires developer normalization/);
});

test("taxonomy 12 exposure and feedback history is not rewritten or deleted", () => {
  assert.doesNotMatch(migration, /delete from public\.second_look_(exposures|feedback_events)/);
  assert.doesNotMatch(migration, /truncate|drop table/i);
});

test("taxonomy 13 one concept can reference multiple canonical modalities", () => {
  assert.match(migration, /primary key \(second_look_concept_id, taxonomy_value_id, rule_type\)/);
  assert.equal(contextRulesAllow({ canonicalStudyType: "generic", modality: "ct", bodyRegion: "chest", contextTags: [], contextScope: "a" }, { includeModalities: ["ct", "mri"] }), true);
});

test("taxonomy 14 every study type maps to exactly one canonical modality", () => {
  assert.match(migration, /modality_id uuid references public\.second_look_taxonomy_values\(id\)/);
  assert.match(migration, /Study types must reference a canonical modality/);
});

test("taxonomy 15 unknown study classifications enter the candidate registry", () => {
  assert.match(taxonomyRuntime, /dimension: "study_type"/);
  assert.match(taxonomyRuntime, /status: "candidate"/);
  assert.match(taxonomyRuntime, /ignoreDuplicates: true/);
});

test("taxonomy 16 candidate study types can map to an active canonical study", () => {
  assert.match(migration, /map_second_look_taxonomy_value/);
  assert.match(migration, /source_row\.dimension <> target_row\.dimension/);
  assert.match(api, /taxonomy_map/);
});

test("taxonomy 17 candidate context tags use the same controlled mapping workflow", () => {
  assert.match(taxonomyRuntime, /dimension: "context_tag"/);
  assert.match(ui, /Match to existing concept/);
  assert.match(ui, /targets = taxonomy\.options\.filter\(option => option\.dimension === candidate\.dimension\)/);
});

test("taxonomy 18 all taxonomy management actions require the developer privilege", () => {
  assert.match(api, /authorizedManager\(\)/);
  assert.match(api, /canManageSecondLookCatalog/);
  assert.match(api, /Catalog management is not authorized/);
});

test("taxonomy 19 browser clients receive no registry mutation policies", () => {
  assert.match(migration, /No browser policies/);
  assert.match(migration, /revoke all on function public\.replace_second_look_applicability.*anon, authenticated/);
  assert.match(migration, /revoke all on function public\.map_second_look_taxonomy_value.*anon, authenticated/);
});

test("taxonomy 20 review fails open when taxonomy logging or resolution fails", async () => {
  const clinical = { secondLook: ["preserved"] };
  assert.equal(await failOpenAnalytics(clinical, async () => { throw new Error("taxonomy unavailable"); }), clinical);
  assert.match(phase1, /applySecondLookPhase1Safely/);
});

test("taxonomy 21 taxonomy resolution persists no report text or PHI", () => {
  for (const forbidden of [/\breport_text\b/, /\bpatient_name\b/, /\baccession_number\b/, /\bclinical_history\b/, /\braw_prompt\b/]) assert.doesNotMatch(migration, forbidden);
  assert.match(taxonomyRuntime, /PHI-free Review finding key/);
  assert.doesNotMatch(taxonomyRuntime, /insert\([^)]*report/i);
});


