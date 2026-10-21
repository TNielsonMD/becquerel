# Task 4C — standalone Full Review and Second Look integration

## Status and authoritative checkpoint

Full Review now runs locally through POST /api/review in the independent Node backend.
Impression Only, /health and /auth/me remain operational. Work began from a clean
`codex/azure-migration-auth-boundary` at
`5fdf653e22c794e5096d8d288e55f31792660cd2`, matching the remote migration branch.
All work is in `/Users/Gabimaru/Downloads/R-AID/Initial Repo/.migration-checkout`.
No original-checkout/main source changes, merges, deployments,
Azure provisioning, frontend redirects, dependency installation or live requests.
The user subsequently authorized committing and pushing Task 4C to the existing
migration branch. Task 4D authentication optimization has not begun.

## Exact existing dependency map

components/BecquerelApp.tsx sends the report/options and a generated trace ID to the
existing Vercel app/api/review/route.ts POST. That unchanged route creates latency
context, verifies cookies/current membership/provisioning, and calls trackRequest()
with verified user ID, feature review and Next after().

Request parsing strips unknown outer/options fields; it requires a report of inclusive
20–100000 UTF-16 code units and boolean secondLook/majorEditsOnly options. The order is:

1. lib/review/service.ts reviewReport(): synchronous integrity hints and existing
   knowledge/checklist/study extraction.
2. lib/ai/review.ts runReviewModel(): the existing single responses.parse() request,
   REVIEW_PROMPT, OPENAI_REVIEW_MODEL, low default reasoning, store:false and the
   radiology_review structured format. No second clinical model call is added.
3. Record actual usage before schema validation. Preserve telemetry/config hooks.
4. Service postprocessing: normalize/deduplicate lightweight Learn descriptors;
   preserve its existing fallback from finding keys, Edits IDs, impression, study tags,
   optional Second Look generation and four-item selection limit.
5. lib/second-look/phase1.ts applySecondLookPhase1Safely(): skip empty/unconfigured
   analytics; otherwise run the real Phase I pipeline with verified user and trace ID.
6. Return complete no-store JSON; schedule the existing final accounting work.

NextResponse, cookie lookup and after() are framework coupling at the old route.
The actual service, model, taxonomy, ranking and accounting are Node-compatible.
The installed Next route-handler guide was reviewed; no Next handler was copied into
or imported by the standalone runtime.

```mermaid
flowchart TD
  HTTP["Node POST /api/review"] --> Auth["Existing bearer identity and membership"]
  Auth --> Parse["Shared bounded reader and Review schema"]
  Parse --> Review["Existing Review preprocessing and single model call"]
  Review --> SL["Existing Second Look Phase I"]
  SL --> DB["Concepts, taxonomy, events, exposures, utility"]
  SL --> JSON["Complete clinical JSON"]
  Review --> Usage["Existing usage context"]
  Usage --> Accounting["Existing tracked after-response scheduler"]
  Life["Existing cancellation and shutdown work set"] --> HTTP
  Life --> Accounting
```

## Standalone adapter and API parity

backend/src/routes/review.ts contains HTTP orchestration only. It invokes the shared
reviewReport() and applySecondLookPhase1Safely(), including the real taxonomy,
applicability/ranking and persistence. It does not proxy through Vercel. app.ts adds
one explicit route and reuses the existing authentication/controller/body/accounting
infrastructure. No route registry/framework or separate cancellation subsystem was added.

| Concern | Existing Vercel | Standalone |
|---|---|---|
| Endpoint | POST /api/review | Same; other methods 405 Allow: POST |
| Auth | Existing cookie helper | Existing bearer helper, same membership/provisioning policy |
| Report/options | 20–100000 UTF-16 units; two required booleans | Same; unknown outer/options fields stripped, unlike Impression's strict object |
| Model/preprocessing | Existing Review service | Same actual service and model request |
| Output | secondLook, edits, impression, learnTopics, studyTags | Same complete JSON, ordering and nested values |
| Cache | no-store, max-age=0 | Same; existing standalone nosniff headers |
| Validation/provider/schema error | 400 {error:'Review failed. The report was not stored.'} | Same fixed body/status |
| Second Look failure | Clinical fallback through existing fail-open wrapper | Same fallback for non-cancellation failures, sanitized diagnostic |
| JSON Content-Type | Request.json accepts JSON regardless of header | Preserved, including missing/text/plain and UTF-8 BOM |
| Body transport | Platform-dependent | Existing 1 MiB incremental reader, 413 oversize, 415 non-identity encoding |
| Trace/operation ID | Caller x-becquerel-trace-id, then x-r-aid-trace-id, else generated | Same preference/identity; require 1–128 ASCII letters/digits/underscore/hyphen when supplied |
| Bad trace ID | No route-level validation | Fixed 400 invalid_trace_id after auth, before body/model; no clinical ledger entry |
| Deadline | No Review-handler application timer | Same foundation auth deadline, separate Review default 32-minute application budget; 504 review_timeout |
| Admission/shutdown | Platform lifecycle | Existing tracked-work admission threshold and shutdown |
| Database | Existing service-role orchestration | Same predicates/payloads/mutation order and verified identity |
| Accounting | Existing tracker + after | Same tracker + existing Node finish/close scheduler |

The shared byte reader and Impression adapter were not modified. Its ceiling covers
all valid maximum-length report contents with maximal JSON escaping plus normal
options syntax. Excessive whitespace/representation padding is bounded as documented
in Task 4B. No CORS, additional clinical routes, frontend routing or deployments.

Review differs deliberately from Impression's trace behavior: its existing trace ID
is also durable operation identity. Replacing it with an unrelated generated ID would
break deduplication, so valid supplied IDs are retained. This is no new idempotency
scheme. Missing IDs use the same createLatencyTrace generation. Caller IDs are not
identity/ownership proof, and syntactic validation is not PHI detection.

## Second Look algorithm and database effects

All normalization, matching, context, taxonomy and ranking algorithms remain unchanged.
The exact order is:

1. Filter metadata keys; look up aliases and direct concepts.
2. Upsert unique missing concepts on concept_key with ignoreDuplicates. Existing
   display/canonical text truncation, candidate lifecycle and severity are preserved.
3. Resolve concepts and merged targets.
4. Canonicalize contexts using the existing taxonomy registry/aliases; propose missing
   generic study/context candidates with the existing payloads and dimension/key key.
5. Load applicability rules and apply the existing context filter. No eligible rows
   returns an empty Second Look list before event creation.
6. Upsert review_events on globally unique request_id, then resolve by request_id AND
   verified user_id. UUID generation and context-tag aggregation are unchanged.
7. Read user utility state and global coverage; rank using the unchanged clinical,
   novelty/utility, coverage, lifecycle and model-order logic. Missing state stays unrated.
8. Upsert selected exposures on review_event_id/concept/context_scope; resolve persisted
   IDs used by existing feedback. No new feedback endpoint is added.
9. Insert utility state if missing and update existing seen timestamps, preserving
   independent per-user/context keys. Return selected items with IDs/state/context.

Full Review produces lightweight Learn descriptors only. There is no full Learn
article generation, article lookup/cache write, separate Impression call or Becqi work.

## Ownership, deduplication and transaction limits

The service-role client remains server-only and can bypass RLS. Application identity
therefore comes exclusively from verified bearer auth, never a report-body user ID.
The existing user filters and payloads are preserved. Tests verify exposure IDs point
to the correct persisted event/concept/context, owned by the verified caller.

request_id is globally unique, not per user. Same effective operation ID reuses an
event and its constrained exposures, including concurrent retries. Every actual API
request still has a separate model/accounting invocation: domain dedup is not billing
idempotency. Distinct operation IDs for the same report remain legitimate new reviews.

An existing limitation is preserved: if another user reuses a global request ID, the
insert is ignored and the owner-filtered lookup cannot resolve that user's event.
Broad fail-open returns their own generated clinical fallback with a transient ID;
it does not reveal or mutate the other user's exposure. Such IDs cannot authorize
feedback to another user's records. The SQL suite verifies feedback ownership/RPC
restrictions. This can leave the colliding user's clinical suggestions unpersisted;
changing operation identity or collision policy requires a separate design decision.
The unchanged generated trace ID uses three random bytes (24 bits), so accidental
global collisions are also possible as history grows. Review this identity design
before production cutover; no generator or idempotency change was made here.

Phase I is not one database transaction. Concepts/taxonomy/events/exposures/state are
separate requests. A failure can leave a concept, event without exposures, exposure
without utility update, or incomplete timestamps. Existing uniqueness keys prevent
specific duplicates; they do not provide route-wide atomicity. No transaction, RPC,
RLS, schema or mutation-order change was introduced.

## Cancellation and accounting

The existing request controller continues across authentication, parsing, Review model,
Second Look and response. New optional signal parameters in reviewReport/runReviewModel
add a pre-call checkpoint and the supported SDK request signal only. Model parameters,
timeouts/retries, prompts, callbacks and postprocessing are unchanged. Late provider
usage is captured before the adapter observes cancellation and prevents Second Look.

Phase I optionally accepts the same signal and a failure logger. Its admin client
uses Task 4A.1's request-local abort-aware fetch, covering all taxonomy/concept/event/
exposure/state requests made through that client. Cancellation prevents additional
wire operations at the transport checkpoint and aborts supported in-flight fetches.
Its fail-open callback rethrows observed cancellation rather than declaring success.
An accepted remote mutation may still commit; abort never implies rollback.

A narrow cleanup change applies only when a signal is present: all already-started
parallel utility-write siblings are settled before propagating a failure. This keeps
them within existing request tracking. Without a signal, the original Promise.all
behavior remains. It does not start new writes, reorder mutation stages, change
successful outputs or retry mutations. The original complete module digest can be
reconstructed after removing only the explicit transport/logging/settlement additions.

Internal SDK retry waits are not guaranteed to abort immediately: OpenAI sleep is
not signal-aware, and Phase I uses the existing abort-aware fetch rather than rewriting
all PostgREST builder/backoff machinery. No wire request starts after its cancellation
check, but an existing wait or noncooperative dependency can outlive the HTTP response.
It remains observed/tracked until settlement. Grace expiration aborts/closes connections;
the existing CLI forced exit bounds its process, not remote completion. Embedded hosts
must honor forced=true and terminate or complete retained work.

Accounting reuses exactly trackRequest, model usage AsyncLocalStorage, pricing/cost
calculation and Task 4B's after-response scheduler. Review/Second Look contributes one
model call and one usage record when a provider response is available, not a second
charge for domain processing. Failed schema validation retains actual provider usage.
Interrupted requests preserve available tokens with failed/499 client_disconnect,
failed/504 review_timeout or failed/503 server_shutdown classification. Unknown usage
is not invented. Accounting is deliberately independent of the cancelled clinical
signal and remains tracked for graceful drain; existing fail-open persistence semantics
and forced-exit durability limitations remain unchanged.

## Logging and persistence

Standalone Phase I failure emits only fixed second_look_failed metadata. It never
logs the legacy raw error object. The optional logger leaves the existing Vercel
logger unchanged; that older raw-error logging remains a known production privacy
risk until separately reviewed. No report, prompt, full response, SQL or credential
is logged by the new adapter or persisted to a new store.

Existing concept titles/canonical prompt text, model-generated keys and educational
fields remain an unverified free-text persistence surface. They are not proven PHI-free
by their generic intent or length limits. Existing operation IDs are also caller
metadata. This migration does not scrub these fields or certify HIPAA compliance.
PHI controls remain the next sprint phase; only synthetic test content was used.

## Exact source and test changes

| File | Authorized purpose |
|---|---|
| backend/src/routes/review.ts (new) | Review HTTP/schema/trace adapter, actual service and Phase I, safe errors/accounting. |
| backend/src/app.ts | Register Review, route-specific deadline and validation, same controller/scheduler. |
| lib/review/service.ts | Optional signal checkpoint/forwarding only. |
| lib/ai/review.ts | Optional signal checkpoint and supported SDK request option only. |
| lib/second-look/phase1.ts | Optional signal/admin transport/safe logger; observe already-started siblings. |
| scripts/migration-offline.mjs | Include Review HTTP file only in the existing restricted backend child. |
| tests/migration/review-backend.test.ts (new) | 56 Review/Second Look HTTP/parity/lifecycle/concurrency/freeze/timing tests. |
| tests/migration/backend.test.ts | Retain foundation tests; new route method expectations, compiled Review smoke and SDK-abort case. |
| tests/migration/backend/compiled-fixture.cjs | Test-only actual SDK/REST interception including real Phase I writes. |
| tests/migration/impression-backend.test.ts | GET Review now expects 405 because it is registered; Impression behavior unchanged. |
| tests/migration/feedback-database.test.ts | More assertions of actual global operation uniqueness and committed partial state. |
| tests/migration/boundary-guard.test.ts | Active additive comparison and one new unauthorized-drift mutation test. |
| scripts/migration-review-fingerprints.mjs (new) | Strict six-path overlay; preserve five historical manifests. |
| task4c-review-fingerprints.json (new) | Separate reviewed source snapshot, not a historical rewrite. |
| Documentation | This file, API_CONTRACTS, AUTHENTICATION_BOUNDARY, BASELINE, MIGRATION_ACCEPTANCE, NODE_BACKEND_FOUNDATION, TEST_RESULTS and additive test-results.json.task4C. |

No build configuration change was necessary: Task 4B already packages OpenAI while
excluding Next/React/frontend/test inputs. No production Impression, auth, parser,
scheduler, lifecycle, pricing, taxonomy/ranking, legacy route or SQL source changed.

## Validation results

Node v24.21.0; existing dependencies only. All tests use synthetic identities, reports,
provider and database doubles, or isolated PGlite. Original strict offline and registered
loopback guards remain byte-identical; negative network tests still fail closed.

| Command | Passed | Failed/skipped/TODO | Exit |
|---|---:|---:|---:|
| Sanitized offline scripts/test-review-architecture.ts | standalone checks | 0 | 0 |
| Sanitized offline Second Look phase1/taxonomy/purge tests | 71 | 0 | 0 |
| Sanitized offline primary-routes + feedback-database tests | 15 | 0 | 0 |
| npm run test:backend -- --results /tmp/task4c-backend-final.json | 124 | 0 | 0 |
| npm run test:migration -- --results /tmp/task4c-migration-final.json | 200 (76 + 124) | 0 | 0 |
| npm run test:offline -- --results /tmp/task4c-offline-final1.json | 410 + four scripts | 0 | 0 |
| npm run test:offline -- --results /tmp/task4c-offline-final2.json | 410 + four scripts | 0 | 0 |
| npm run typecheck -- --incremental false | pass | 0 | 0 |
| ./node_modules/.bin/tsc -p backend/tsconfig.json | pass | 0 | 0 |
| npm run backend:build | pass | 0 | 0 |
| node scripts/migration-review-fingerprints.mjs | 235 paths | 0 | 0 |
| git diff --check | pass | 0 | 0 |

All 352 earlier tests plus four scripts remain protected. Additions are 56 new Review
HTTP tests, one additional compiled Review SDK-abort test and one fingerprint mutation
test. Seventeen successful legacy/standalone parity cases cover normal, abdominal,
trauma, laterality, contradiction, omission, vascular, multi-candidate, applicability,
existing/new/alias/merged concepts, ranking, long input, disabled Second Look and Learn
fallback. Eleven failure cases compare fallback JSON and the actual partial-write graph.
Parity also compares exact model parameters, complete clinical values/order, normalized
linked database graphs and clinical DB call sequences. Only generated IDs/timestamps/
measured durations are normalized; ownership and exposure relationships are asserted.

Tests cover missing/invalid/expired/inactive auth, stripped caller identity, byte and
character limits, UTF-8/BOM/content-type, trace validation, provider/schema errors,
repeated/concurrent same IDs, distinct legitimate reviews, both user completion orders,
one failed/cancelled user alongside a successful user, every major cancellation stage,
committed concept/exposure retention, sibling-settlement cleanup and graceful/forced
shutdown. Finite source-normalization tests retain original service/model/Phase I hashes.

The existing PGlite suite executes actual Phase I SQL for unique keys, feedback owner,
event idempotency, utility state, RLS and privileged RPC grants. Added assertions verify
the globally unique operation key across users and persisted event-before-exposure state.
Mock HTTP transport establishes orchestration, not real Supabase transactional behavior;
local SQL establishes isolated constraints with explicit synthetic prerequisites, not
a deployed Supabase grant/RLS audit.

Compiled tests build twice and compare artifact hashes, copy dist outside the repo,
and execute Node without Next/tsx or real credentials. All four endpoints run. Actual
SDK structured parsing feeds the real Review/Phase I code, creates events/exposures/
utility state and records usage, then SIGINT/SIGTERM drains. Separate compiled SDK
abort tests cover both Impression and Review. Production dist contains no fixture mode.

Two development test defects were corrected without production concessions: a REST
interceptor tried cloning an already consumed body (now inspected before consumption),
and the finite source normalizer initially removed the wrong indentation (now exact).
No test was skipped, no original hash replaced and no exception suppression added.

## Synthetic timing

Ten samples in the final offline run: total loopback HTTP median ~1.59 ms, range
~1.40–4.88 ms; full authorization with synthetic dependencies median ~0.35 ms;
request parse ~0.1 ms, service ~0.1 ms, Second Look REST-double processing ~0.5 ms
at existing Server-Timing precision. These are local transport/CPU/double measurements,
not real provider, Supabase or Azure latency. Scheduling/serialization/TCP overhead
is included in total time and is not claimed to be independently isolated.
Machine samples and summaries are in test-results.json.task4C.

## Historical baseline integrity

Task 4B's checker passed 234 paths before implementation. All five historical manifests
retain their original bytes. The new checker pins those historical hashes and exactly
six reviewed production/testing-runner paths, discovering 235 current source paths.
It rejects added/deleted/unrelated files. Historical tools deliberately exit 1 for
later approved changes; the immediate Task 4B checker lists exactly these six paths.
209 of 218 original existing entries remain byte-identical; nine differences comprise
previously approved changes plus three current optional transport/lifecycle modules.
Unchanged Impression, auth and pricing remain verified against prior overlays.

## Remaining gates and Task 4D readiness

Ready for Task 4D's scoped auth/authorization latency investigation with regression
protection. Do not equate the tiny double timings with real getUser or database cost.
Prerequisites: read actual installed getClaims/getUser implementations and official
Supabase guidance, establish project signing/JWKS configuration without exposing secrets,
explicitly define active membership versus token/session revocation guarantees, and
measure approved staging auth/provisioning round trips. Preserve per-user ownership,
permission freshness, cookie semantics and provisioning consistency while optimizing.
No getClaims/JWT cache, membership cache or provisioning optimization was added here.

Real Supabase cryptography/revocation/RLS/RPC deployment, real-model clinical equivalence,
Linux/Azure ingress/TLS/deadlines, production-like latency/concurrency, deployment/rollback
and PHI enforcement remain future gates. Vercel production processing is unchanged.
Do not move real patient traffic based solely on these deterministic/offline results.
