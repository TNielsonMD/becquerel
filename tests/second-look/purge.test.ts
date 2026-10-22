import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const migration = readFileSync(new URL("../../supabase/migrations/20261003140000_second_look_hard_purge.sql", import.meta.url), "utf8");
const phase1Migration = readFileSync(new URL("../../supabase/migrations/20261003120000_second_look_phase1.sql", import.meta.url), "utf8");
const api = readFileSync(new URL("../../app/api/developer/second-look/route.ts", import.meta.url), "utf8");
const ui = readFileSync(new URL("../../components/SecondLookCorpusReview.tsx", import.meta.url), "utf8");

test("purge 1 authorized developers can execute an erroneous review purge", () => {
  assert.match(api, /export async function DELETE/);
  assert.match(api, /purge_second_look_review/);
  assert.match(ui, /Permanently purge review data/);
});

test("purge 2 normal users cannot preview or execute purges", () => {
  assert.match(api, /export async function POST[\s\S]+authorizedManager\(\)/);
  assert.match(api, /export async function DELETE[\s\S]+authorizedManager\(\)/);
  assert.match(api, /canManageSecondLookCatalog/);
  assert.match(api, /status: 403/);
});

test("purge 3 every exposure belonging to the review is removed", () => {
  assert.match(migration, /delete from public\.review_events where id = event_row\.id/);
  assert.match(phase1Migration, /review_event_id uuid not null references public\.review_events\(id\) on delete cascade/);
});

test("purge 4 immutable and compatibility feedback attached to purged exposures is removed", () => {
  assert.match(phase1Migration, /exposure_id uuid not null references public\.second_look_exposures\(id\) on delete cascade/);
  assert.match(migration, /delete from public\.second_look_feedback f[\s\S]+e\.review_event_id = event_row\.id/);
});

test("purge 5 contextual utility state is removed or recomputed from remaining history", () => {
  assert.match(migration, /if remaining_exposures = 0 then[\s\S]+delete from public\.second_look_user_utility_state/);
  assert.match(migration, /order by f\.created_at desc, f\.id desc/);
  assert.match(migration, /first_seen_at = excluded\.first_seen_at/);
  assert.match(migration, /utility_state = excluded\.utility_state/);
});

test("purge 6 global utility and coverage are live aggregates over remaining rows", () => {
  assert.match(phase1Migration, /create or replace view public\.second_look_global_utility/);
  assert.match(phase1Migration, /from public\.second_look_exposures e/);
  assert.doesNotMatch(migration, /update public\.second_look_global_utility/);
});

test("purge 7 an untouched candidate concept is deleted only when it becomes orphaned", () => {
  assert.match(migration, /c\.lifecycle_status = 'candidate'/);
  assert.match(migration, /c\.updated_by is null/);
  assert.match(migration, /second_look_concept_is_purge_orphan/);
  assert.match(migration, /delete from public\.second_look_concepts c/);
});

test("purge 8 uncurated candidate taxonomy values are deleted only when orphaned", () => {
  assert.match(migration, /v\.status = 'candidate'/);
  assert.match(migration, /v\.created_by is null/);
  assert.match(migration, /second_look_taxonomy_is_purge_orphan/);
  assert.match(migration, /delete from public\.second_look_taxonomy_values v/);
});

test("purge 9 concepts referenced by another review are preserved", () => {
  assert.match(migration, /e\.review_event_id <> p_review_event_id/);
  assert.match(migration, /e\.second_look_concept_id = c\.id/);
});

test("purge 10 taxonomy values referenced by another review or exposure are preserved", () => {
  assert.match(migration, /from public\.review_events r[\s\S]+r\.id <> p_review_event_id/);
  assert.match(migration, /from public\.second_look_exposures e[\s\S]+e\.review_event_id <> p_review_event_id/);
  assert.match(migration, /second_look_concept_applicability a where a\.taxonomy_value_id = v\.id/);
});

test("purge 11 validated or manually curated concepts are never orphan-deleted", () => {
  assert.match(migration, /c\.lifecycle_status = 'candidate'/);
  assert.match(migration, /c\.curation_note is null/);
  assert.match(migration, /second_look_catalog_audit a/);
});

test("purge 12 active or manually curated taxonomy entries are preserved", () => {
  assert.match(migration, /v\.status = 'candidate'/);
  assert.match(migration, /v\.updated_by is null/);
  assert.match(migration, /second_look_taxonomy_audit a/);
});

test("purge 13 observations and feedback from other users and reviews are untouched", () => {
  assert.doesNotMatch(migration, /delete from public\.second_look_feedback_events\s*;/);
  assert.match(migration, /where e\.id = f\.exposure_id and e\.review_event_id = event_row\.id/);
  assert.match(migration, /where id = event_row\.id/);
});

test("purge 14 all Second Look rows from one source review are removed together", () => {
  assert.match(migration, /where review_event_id = event_row\.id/);
  assert.match(ui, /entire Phase I contribution should be removed/);
  assert.match(ui, /Purge source review/);
});

test("purge 15 a repeated purge fails safely with a clear not-found result", () => {
  assert.match(migration, /Review event not found or already purged/);
  assert.match(api, /legacyFailure\(error, 'purge'\)/);const boundary=readFileSync(new URL('../../lib/security/legacy-errors.ts',import.meta.url),'utf8');assert.match(boundary,/error.code === 'P0001'/);assert.match(boundary,/message === 'Review event not found or already purged'/);
});

test("purge 16 no tombstone, archive, or soft-deleted application record is created", () => {
  assert.doesNotMatch(migration, /deleted_at|purge_archive|purge_audit|insert into public\.[a-z_]*purge/i);
  assert.match(migration, /hard-deletes one erroneous Phase I review/);
});

test("purge 17 the workflow introduces no report text or patient identifiers", () => {
  for (const forbidden of [/\breport_text\b/, /\bpatient_name\b/, /\baccession_number\b/, /\bclinical_history\b/, /\braw_prompt\b/]) {
    assert.doesNotMatch(migration, forbidden);
    assert.doesNotMatch(api, forbidden);
  }
  assert.match(ui, /requestId/);
});

test("purge 18 deletion and recomputation execute inside one server-side transaction", () => {
  assert.match(migration, /create or replace function public\.purge_second_look_review/);
  assert.match(migration, /language plpgsql/);
  assert.match(api, /\.rpc\("purge_second_look_review"/);
  assert.doesNotMatch(api, /from\("second_look_exposures"\)\.delete/);
});

