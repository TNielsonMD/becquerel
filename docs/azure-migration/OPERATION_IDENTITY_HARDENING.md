# Task 4C.1 — operation identity and deduplication hardening

## Status and scope

Implemented locally in the authoritative `.migration-checkout`, branch
`codex/azure-migration-auth-boundary`. Started clean at Task 4C commit
`3033c4adb12ee382b059191cc497b1cbfb1f3927`, matching `git ls-remote origin`.
The pre-change Task 4C checker passed 235 sources. No original-checkout/main edits,
commit, push, production database access, migration application, deployment,
dependency installation or Azure resources. Task 4C.2 and Task 4D have not begun.

## A. Verified identifier lifecycle and root cause

| Identifier | Producer and consumer | Contract before this task / current distinction |
|---|---|---|
| Browser clinical correlation ID | `components/BecquerelApp.tsx:230–248,451–458`; new ID on each Review/Impression click; separate Learn load at 275–280 | Previously three cryptographic random bytes, six hex characters, prefixed BECQUEREL-LATENCY-. Exactly 24 random bits. Now UUIDv4 from browser crypto.randomUUID(), 36 characters / 122 random bits. No automatic clinical HTTP retry exists here. |
| Server fallback correlation ID | `lib/latency/trace.ts:31–37` | Same previous 24-bit scheme; now Node crypto.randomUUID(). Explicit supplied historical strings remain strings and are retained. |
| Review logical operation | `app/api/review/route.ts:21,30–33`; `backend/src/routes/review.ts:14,25–27,46–51` | Preferred x-becquerel-trace-id, then x-r-aid-trace-id, else generated ID. Reused as the operation key. Standalone supplied IDs allow 1–128 ASCII alphanumeric/underscore/hyphen characters. Existing SQL accepts 8–160 characters. The smaller-than-eight legacy SQL failure behavior is retained, not silently rewritten. |
| Impression correlation | `app/api/impression/route.ts:14`; `backend/src/routes/impression.ts:13` | Legacy retains supplied trace; standalone generates one independently. Neither creates Second Look events. This pre-existing difference is unchanged. |
| Durable review event | `supabase/migrations/20261003120000_second_look_phase1.sql:35–45`; `lib/second-look/phase1.ts:123–135` | UUID primary key; request_id was both globally unique operation key and correlation alias. Now operation_id is the user-scoped logical key; request_id remains globally unique storage alias. |
| Exposure / feedback reference | `lib/second-look/phase1.ts:163–193`; original SQL 48–69 | Random UUID exposure ID, unique (review_event_id, concept_id, context_scope). Returned as feedbackId; not the trace string or event ID. All existing IDs/FKs remain valid. |
| Request ledger / model usage | `lib/member-analytics/tracking.ts:17–19,52`; `lib/member-analytics/context.ts:7` | Independent UUID per actual request and model-usage entry. member_model_usage.request_id references the ledger UUID, not Review trace/request_id. Retries still perform and account for actual model calls. No billing idempotency added. |
| Feedback idempotency | `components/BecquerelApp.tsx:402–403`; `app/api/feedback/route.ts:9–27`; record_second_look_feedback in original SQL | Independent clientEventId UUID, exposure UUID, verified user identity. Existing ownership checks and grants unchanged. |
| Interaction analytics | `lib/member-analytics/client.ts:2–3`; `app/api/analytics/events/route.ts:5–16` | Independent interaction UUID; optional exposure UUID validated against verified owner. Not a clinical operation identifier. |

Original Phase I upserted on global request_id, ignored conflicts, then selected by
request_id AND verified user_id. A different user sharing the ID got no event;
fail-open returned their own clinical result without persisted suggestions. The owner
predicate prevented the demonstrated cross-user read, but not persistence suppression.
The old generation and exact event block remain recorded in the historical manifest
and `tests/migration/fixtures/review-event-identity.json`. This root cause was reported
before implementation; strengthening randomness alone would not stop deliberate reuse.

## B. Selected design

Add `review_events.operation_id`, backfilled from request_id, with NOT NULL,
8–160-character check and UNIQUE(user_id, operation_id). Retain the historical
global request_id unique constraint, event primary keys, exposures, feedback and RLS.
A BEFORE INSERT trigger supplies operation_id=request_id for older writers.

The service-role-only, SECURITY INVOKER RPC resolve_second_look_review_event:

1. Checks basic identity input and looks up ONLY the verified user/operation pair.
2. Inserts without overwriting an existing event. ON CONFLICT(user_id,operation_id)
   DO NOTHING plus owner-scoped lookup resolves same-user retries.
3. Tries the submitted operation as request_id for compatibility with ordinary old
   writers. Only a violation of the original request_id unique constraint switches
   that storage alias to a database-generated UUIDv4. It does NOT switch operation_id.
4. Makes at most three insert attempts. Unexpected constraints/errors fail rather
   than linking another owner's event. No other owner's row is selected or updated.

Under PostgreSQL READ COMMITTED, the separate lookup after ON CONFLICT can see the
committed concurrent winner. The unique composite key arbitrates same-user races;
the original global key arbitrates alias collisions. No custom hashing, namespace
encoding, report hashing, token persistence or client-supplied ownership evidence.
The RPC and caller's fixed identity error expose no raw provider/SQL error details.

## C. Exact changes

Production (only four fingerprint-approved paths):

- `components/BecquerelApp.tsx`: one generator expression becomes crypto.randomUUID().
- `lib/latency/trace.ts`: Node UUIDv4 generation; explicit string return type preserves
  acceptance of historical supplied IDs rather than narrowing to TypeScript's UUID type.
- `lib/second-look/phase1.ts`: replaces only event upsert/lookup with the shared RPC.
  Context inputs, ranking, selection, exposure/state writes and cancellation are unchanged.
- `supabase/migrations/20261021150000_review_operation_identity.sql`: additive column,
  composite unique/check, compatibility trigger, privileged resolver and grants.

Tests / fingerprint infrastructure:

- `tests/migration/operation-identity.test.ts` (new): crypto design, finite generator
  source restoration, actual SQL migration/backfill/resolver/feedback/role tests.
- `tests/migration/review-backend.test.ts`: overlap/collision/retry/interruption tests;
  existing collision expectation now requires TWO owned persisted events/exposures.
  Fail-open injection targets the new RPC; parity still compares actual RPC payloads.
  Cookie helper cache is cleared per fixture so changing synthetic users cannot reuse
  a prior fixture's createClient closure. Trace test names sanitize slash characters.
- `tests/migration/helpers/route-harness.ts`: small in-memory resolver double.
- `tests/migration/backend/compiled-fixture.cjs`: corresponding compiled-wire resolver.
- `tests/migration/impression-backend.test.ts`: generated trace assertion requires UUIDv4.
- `tests/migration/fixtures/review-event-identity.json` (new): exact before/after event
  block for finite normalization against the ORIGINAL complete Phase I hash.
- `tests/migration/boundary-guard.test.ts`: new active overlay, unauthorized-drift tests;
  all historical pure-comparison/mutation tests retained.
- `scripts/migration-operation-fingerprints.mjs` and
  `docs/azure-migration/task4c1-operation-fingerprints.json` (new): additive four-path
  approval, pinning all six historical manifests and checking all 236 current sources.
- Documentation: this file, TEST_RESULTS.md, test-results.json, BASELINE.md,
  API_CONTRACTS.md and MIGRATION_ACCEPTANCE.md.

No API handler, standalone HTTP adapter, auth policy, model, prompt, schema, pricing,
taxonomy/ranking, feedback handler, analytics handler or existing SQL migration changed.

## D. Backward compatibility and retry semantics

- UUIDv4 fits existing header/SQL bounds. Existing BECQUEREL-LATENCY-* strings and
  other accepted IDs remain opaque valid IDs; no history is regenerated.
- Existing events retain their request_id and UUID; backfill records their logical
  operation. Existing exposures/feedback remain linked. Old inserts omitting the
  new column and ON CONFLICT(request_id) continue to work after the additive migration.
- Both current legacy Vercel and standalone Review import the SAME Phase I module
  and resolver. Existing browser sessions and API request/response schemas are unchanged.
- Same verified user + same operation => same event and constrained exposures, even
  after a committed event followed by failure/disconnect. Different users => independent
  events. Different operation IDs => separate reviews even for identical report text.
- A fresh UI review click creates a new UUID; transport retries must retain the original
  ID. This does not add a browser retry mechanism or cache model responses.
- Deliberately reusing an ID for a different report within the SAME user still means
  the same logical operation. No report digest is stored to distinguish that misuse.
  Historical accidental same-user short-ID collisions cannot be reconstructed.

Older deployed server BINARIES retain their old global collision defect until their
shared module is updated. They remain schema-compatible, but cannot resolve an alias
that had to change after a cross-user collision. Thus mixed-version rolling operation
cannot promise retry parity for those exceptional collisions. Deploy the shared fix
to both Review paths before declaring the boundary fixed; keep retry traffic on the
updated version during rollout. This is not claimed solved by the additive schema alone.

## E. User isolation and diagnostics

The legacy cookie helper and Node bearer adapter still supply userId; report-body
userId is ignored/stripped. The RPC is not granted to anon/authenticated/PUBLIC;
service-role code supplies the verified ID. SECURITY INVOKER does not grant new table
powers; existing service-role table grants/BYPASSRLS remain required. Existing feedback
RPC and interaction handler ownership checks continue to use exposure UUID + user ID.
Knowing another user's logical operation or internal storage alias grants no rights.

Only the operation field already supplied as metadata is added to the database. It
is not a PHI scrubber. Caller trace metadata can contain sensitive values in the
legacy pathway; existing metadata policies still require separate review. Clinical
text is not copied into a new identifier column by this implementation.

## F. Final validation

Node v24.21.0; installed dependencies only. Sanitized runner child environments,
original network guard and registered-port loopback guard are unchanged. No live APIs.

| Command | Pass | Fail / skipped / TODO | Exit |
|---|---:|---:|---:|
| Sanitized node --test tests/migration/operation-identity.test.ts tests/migration/feedback-database.test.ts | 8 | 0 / 0 / 0 | 0 |
| npm run test:backend -- --results /tmp/task4c1-backend.json | 128 | 0 / 0 / 0 | 0 |
| npm run test:migration -- --results /tmp/task4c1-migration.json | 212 (84 + 128) | 0 / 0 / 0 | 0 |
| npm run test:offline -- --results /tmp/task4c1-offline1.json | 422 + four scripts | 0 / 0 / 0 | 0 |
| npm run test:offline -- --results /tmp/task4c1-offline2.json | 422 + four scripts | 0 / 0 / 0 | 0 |
| npm run typecheck -- --incremental false | pass | 0 | 0 |
| ./node_modules/.bin/tsc -p backend/tsconfig.json | pass | 0 | 0 |
| npm run backend:build | pass | 0 | 0 |
| node scripts/migration-operation-fingerprints.mjs | 236 sources | 0 | 0 |
| git diff --check | pass | 0 | 0 |

The targeted SQL/generator command was:

```sh
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test MOCK_AI=true TZ=UTC \
  node --conditions=react-server \
  --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test \
  tests/migration/operation-identity.test.ts tests/migration/feedback-database.test.ts
```

Backend tests include the copied standalone compiled artifact, repeated HTTP smoke
for health/auth/Impression/Review, actual SDK parsing with intercepted wire I/O,
Second Look writes and SIGINT/SIGTERM shutdown; both compiled provider-disconnect
cases still pass. Original 410 tests/four scripts remain; twelve tests added, none skipped.

Actual PGlite runs old SQL plus the new migration, historical feedback before/after,
same/different-user keys, alias attack, old insert/upsert, invalid inputs and denied
browser roles. Overlapping real HTTP requests use explicit model gates. PGlite itself
serializes one connection, so Promise.all SQL callers are queued, NOT independent
simultaneous PostgreSQL transactions. Real multi-connection contention, target database
grants/schema cache and deployed Supabase behavior remain staging gates.

Initial development checks caught old collision assertions, fixture cache/test-label
issues and UUID return-type inference; these were corrected without relaxing ownership,
clinical hash or isolation assertions. The final runs above are green.

## G. Database impact and future deployment sequence

Nothing has been applied remotely. Future approved rollout must:

1. Inspect target catalog for the expected original request_id constraint, service-role
   table grants, existing custom triggers and schema drift. Run multi-connection tests
   under READ COMMITTED, including same-user and cross-user simultaneous insert races.
2. Apply the additive migration FIRST; its explicit transaction takes table locks for
   column/backfill/constraint work. Measure representative table size and lock duration
   in staging before scheduling production. Refresh/verify PostgREST's RPC schema cache.
3. Verify old application insert/upsert and historical feedback, then deploy the shared
   Phase I fix to BOTH Review paths. Keep the additive schema if rolling code back.
4. Verify unique event/exposure ownership, retries and accounting after rollout. Update
   browser code for UUID generation; stale clients' short identifiers remain accepted.

Rollback the application before removing any function it calls. Leaving the additive
column/constraints/trigger is the safe compatibility rollback. Do NOT drop operation_id
once new collision-resolved events exist: their logical ID may differ from request_id,
and deleting that mapping would lose retry identity. A destructive schema rollback
would need an explicit data-preserving plan; none was executed or supplied as automatic SQL.

## H. Clinical baseline integrity

Six historical manifests retain identical bytes. Immediate prior Task 4C checker now
intentionally reports exactly four paths (three edits, one added migration). New additive
checker passes all 236 paths and rejects unauthorized edits/additions/deletions. Complete
original Phase I, browser component and trace module hashes are reconstructed by exact,
finite removal of only approved changes in executable tests. Clinical service/model hashes,
all prompts/schemas, ranking/taxonomy, auth, usage accounting and existing migrations remain
protected. Historical baseline commands still report prior approved changes, by design.

## I. Remaining risks and Task 4C.2 readiness

Ready locally for separately authorized transaction-integrity work; it has NOT begun.
Only event identity resolution is transactional. Concepts/taxonomy/event/exposure/utility
writes remain separate and can partially commit. Cancellation cannot undo an accepted
mutation. Same-ID retries may run a new model and may add different concept exposures;
this preserves existing domain deduplication rather than promising whole-response replay
or exactly-once billing. Retry callers must preserve logical IDs and issue fresh ones for
new reviews. The bounded UUID alias retries can fail safely under exceptional repeated
collisions; they never adopt another user's event.

Before production: multi-connection PostgreSQL race tests, deployment ordering, lock/grant/
RPC-cache validation, mixed-version rollout handling and existing PHI controls remain gates.
No migration production-readiness or HIPAA claim follows from these offline tests.
