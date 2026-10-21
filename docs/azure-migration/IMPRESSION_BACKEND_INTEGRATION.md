# Task 4B — standalone Impression Only integration

## Status and checkout

Implemented locally in `/Users/Gabimaru/Downloads/R-AID/Initial Repo/.migration-checkout`
on `codex/azure-migration-auth-boundary`, starting from clean committed Task 4A.1
`7a262aebba4e6d3b9676a0f5f0a8c915f8c450ad`. At validation completion HEAD was unchanged and Task 4B was uncommitted.
The user subsequently authorized committing and pushing this checkpoint to the migration branch. No original-checkout/main files were edited.

The independent backend now supports GET /health, GET /auth/me and POST /api/impression.
Existing Vercel Impression Only remains active and unchanged. No browser destination,
proxy, deployment, Azure resource, Supabase contract or PHI scrubber was changed.
No live credentials, real clinical data, model calls or production database were used.

## Existing execution trace

Browser components/BecquerelApp.tsx sends its Impression Only JSON request to the
same-origin app/api/impression/route.ts POST. That handler creates latency context,
uses cookie requireAuthorizedUser(), checks current allowed_users and provisions the
existing profile/preferences. It wraps parsing and generateImpressionOnly() in
trackRequest(verifiedUserId, 'impression', operation, after).

The strict request object is {report:string}, with inclusive 20–100,000 UTF-16-code-unit
bounds. Request.json() accepts JSON regardless of Content-Type. generateImpressionOnly()
uses the existing mock branch or runImpressionModel(). The latter invokes the existing
OpenAI client's responses.parse() with the unchanged prompt, model/reasoning environment
configuration, store:false and radiology_impression_only Zod text format. It records
usage before checking output_parsed and validating the existing model schema. Service
postprocessing preserves the eight-impression/two-reconciliation limits. The complete
JSON response uses no-store, max-age=0; caught parsing/provider/schema failures use
fixed generic HTTP 400. NextResponse, cookies and after() are framework coupling in
the route, not in the reused service/accounting implementation.

trackRequest starts the pending request ledger write, captures attempts/usage in
AsyncLocalStorage, and schedules final ledger/pricing/usage writes through after().
It already accepts an injected scheduler, so the accounting engine needed no changes.
The Next after() documentation in the installed package was reviewed before adapting it.

## Standalone architecture

```mermaid
flowchart TD
  HTTP["Node POST /api/impression"] --> Auth["Existing bearer verification and membership"]
  Auth --> Body["Bounded JSON and existing strict input contract"]
  Body --> Shared["Existing Impression Only service and schema"]
  Shared --> Provider["Existing OpenAI client"]
  Shared --> JSON["Complete JSON response"]
  Shared --> Usage["Existing request and model usage context"]
  Usage --> Ledger["Tracked after-response accounting"]
  Ledger --> DB["Existing Supabase ledger and pricing"]
  Lifecycle["Existing cancellation and bounded shutdown"] --> HTTP
  Lifecycle --> Ledger
```

app.ts owns routing, request-scoped controllers, deadlines and the existing work set.
The small routes/impression.ts adapter owns clinical HTTP orchestration. It invokes
the actual shared service and existing trackRequest; it contains no alternate model,
prompt, reconciliation or pricing engine. Existing health/auth response contracts and
all 28 previous foundation tests are retained. Review, Learn and Becqi routes remain 404.

## API compatibility

| Concern | Vercel legacy | Standalone |
|---|---|---|
| Path/method | POST /api/impression | Same; other methods 405 Allow: POST |
| Identity | Existing Supabase cookie | Verified bearer token and identical membership policy |
| Input | Strict {report:string}, 20–100000 UTF-16 units | Same; caller userId/role fields rejected |
| Content-Type | JSON parsed regardless of header | Same, including missing/text/plain/octet-stream |
| Unicode | Request.json UTF-8 decoding | TextDecoder UTF-8 decoding, including BOM compatibility |
| Response | {impression:string[], reconciliationAlerts:[{category:'material_internal_contradiction',message:string}]} | Same complete JSON and item ordering; no streaming |
| Limits | Schema max 8 impression items, 2 alerts | Same unchanged shared schema/service |
| Successful cache | no-store, max-age=0 | Same; application responses also nosniff |
| Invalid JSON/schema | Generic HTTP 400 | Same fixed legacy body |
| Provider/schema failure or provider timeout | Generic HTTP 400 | Same; provider timeout has safe operational classification |
| Authentication | Existing cookie error bodies | Existing bearer 401/403/500/503 sanitized categories |
| Body transport | Platform-dependent; route has no byte bound | 1 MiB incremental cap, 413 body_too_large |
| Content-Encoding | No explicit handler policy | Non-identity encoding rejected 415; case-insensitive identity accepted |
| HTTP framing | Next/platform behavior | Existing Node parser rejects conflicting framing; Expect rejected 400 |
| App deadline | No handler-specific timer | Existing auth budget 10 s, then Impression budget 32 minutes; 504 impression_timeout |
| Admission | Platform-dependent | New clinical requests rejected 503 backend_busy when existing work count reaches 128 |
| Traces | Accepts caller trace header | Generates bounded server ID; caller trace strings never reflected |
| Accounting | Existing trackRequest + Next after | Same trackRequest + tracked finish/close scheduler |

The 1 MiB limit covers every valid 100000-code-unit report even if each code unit is
represented by a six-byte JSON escape, with ample structural overhead. It does not
reduce report length or exclude Unicode/control characters valid in JSON strings.
It intentionally bounds representation padding: otherwise-valid JSON with excessive
whitespace/duplicate keys beyond 1 MiB is rejected. No unlimited representation can
be accepted by a bounded reader. Tests cover exact 1 MiB, maximal escaping, multibyte
text, advertised oversize and actual chunked oversize. Buffers are released on every
terminal path; no body is written to disk or logged. Authentication runs before body
consumption/model calls, while Node's paused stream buffers provide transport backpressure.

All input/provider/schema error bodies remain exactly:
{"error":"Impression generation failed. The report was not stored."}
New transport errors use fixed {error:{code,message:'Request unavailable.'}} objects.
Header/parser/auth errors use their pre-existing safe foundation cache behavior.
The clinical adapter's trace starts after authorization, so its timing events do not
claim to measure the full authentication stage. It does not reuse arbitrary client IDs.

## Authentication, ownership and isolation

Task 3/4A.1 auth files are unchanged in this task. Raw duplicate Authorization fields
reject before the real adapter. The adapter verifies the presented identity, active
membership, profile/preferences and independent elevated permissions. No request-body
identity can override the verified ID passed to trackRequest. Supabase service-role
capability does not bypass this application-level gate. Tokens never enter provider
parameters, JSON responses, trace IDs, accounting metadata or diagnostics.

Every request has its own signal/context; model parameters are per call and usage
uses the existing AsyncLocalStorage. Concurrent requests run in both completion
orders, with one cancelled while the other succeeds, without attribution crossover.

## Cancellation, deadlines and shutdown

The existing Task 4A.1 controller/work infrastructure is extended, not replaced.
The controller remains registered through the entire clinical pipeline. Authentication
retains its deadline; after it succeeds, that same signal covers parsing/inference.
The socket's old 60-second inactivity setting is replaced only for this route by its
application budget plus a small response margin, then restored on response completion.
The existing 30-second complete-request/body receive timeout remains in place.

The 32-minute application deadline accommodates default SDK 10-minute attempts and
two retries with ordinary default backoff, without changing timeout/maxRetries settings.
This is not an Azure ingress guarantee or a recommended final production SLA. Existing
SDK Retry-After handling can choose longer delays; see limitations below. No wrapper
clinical retry was added. CORS/readiness/ingress/deployment remain later gates.

Two optional transport-only signal parameters were added to the existing service/model
functions. Old callers pass none and retain the original SDK call/options. New callers
check before starting the shared service and pass the signal as the supported SDK
request option. Prompt construction, model/config, store:false, schemas, reconciliation,
mock selection and output slicing are unchanged. A finite normalization test reproduces
the original source digest for both files after removing only these exact additions.

HTTP client disconnect aborts the request and stops responding; deadline returns 504
and aborts. Graceful shutdown stops admission and drains inference/accounting. Grace
expiration aborts active request controllers and closes connections, with the existing
CLI forced-exit bound. Health/auth keep their existing behavior. Standalone host callers
must honor forced=true and finish retained work or terminate their process.

Cancellation cannot undo accepted remote model work or database writes, and does not
prove tokens stopped being billed. The installed OpenAI SDK retry sleep is plain
await sleep(timeoutMillis), not signal-aware; an existing retry wait may outlive abort
before makeRequest observes the signal. Arbitrary injected noncooperative operations
also remain tracked until actual settlement. A provider-supplied long Retry-After may
outlast the response budget. These behaviors were not changed by adding unsafe forced
cancellation, new retry policy, disposal of shared clients or altered SDK configuration.

## Accounting lifecycle and cancellation outcomes

The shared analytics implementation, context, cost formula and database writes are
byte-identical. A request starts the existing pending ledger row after authorization,
including invalid authenticated payloads as before. Usage capture remains immediately
after the provider response and before structured output validation.

The scheduler admits exactly one callback for each tracked request. It runs only after
Node response finish/close, or immediately when that event has already occurred. It
joins the same application work set, removes its event listeners, observes task failure
with a fixed diagnostic, and participates in shutdown drain. Existing tracker failure
handling remains fail-open. Admission is bounded before side effects when work backs
up; there is no unbounded detached callback queue and no intentionally dropped ledger
callback. An after-response task does not retain a body buffer or provider payload.

The tracker still performs its same pending insert, final update (or existing fallback
insert if the start failed), effective pricing lookup and model usage insert. There is
no new persistence retry or duplicate final record. Provider/schema failures preserve
legacy HTTP/accounting semantics, including recorded usage for schema-invalid responses.
Missing token totals remain null and estimated cost stays null when inputs are unknown.

New interrupted operations use existing TrackingOptions.failureCategory and response
status mechanisms: client disconnect -> failed/499/client_disconnect; application
deadline -> failed/504/impression_timeout; forced server shutdown -> failed/503/server_shutdown.
499 is an internal accounting marker, not an attempted response to a closed client.
A cancelled noncooperative model returning later still records real supplied usage,
then finishes as an interrupted request. Aborting does not delete that usage. If SDK
abort rejects without delivering response usage, no token totals are invented.
Network/transport closure cannot always establish why a peer disappeared; source
classification reflects the lifecycle event observed, not a forensic billing guarantee.

Accounting deliberately does not use the cancelled clinical signal. Billing/usage
writes already required by the existing contract must remain eligible after disconnect.
A nonabortable accounting operation can outlive HTTP/grace; it remains observed and
tracked, with the CLI process bound and explicit possible incomplete persistence on
forced exit. This remains fail-open in-process accounting, not a durable work queue.

## Exact file review

| File | Necessity |
|---|---|
| backend/src/routes/impression.ts | Dedicated clinical HTTP adapter; same service/tracker/input contract. |
| backend/src/clinical/body.ts | Incremental bounded JSON/encoding/abort handling. |
| backend/src/clinical/accounting.ts | Single finish/close callback through existing work tracking. |
| backend/src/app.ts | One new route; reuse controller/tracking; deadlines, safe forwarding, overload bound. |
| backend/src/http.ts | Optional cache value so clinical responses preserve legacy header; foundation default unchanged. |
| backend/src/lifecycle.ts | Call the request-wide cancellation hook after grace. |
| backend/build.mjs | Permit required OpenAI SDK dependency while retaining Next/React/frontend/test rejection. |
| lib/impression/service.ts | Optional signal/checkpoint/forwarding only. |
| lib/ai/impression.ts | Optional signal/checkpoint and SDK request option only. |
| scripts/migration-offline.mjs | Run new HTTP file under the existing backend-only guard, not the strict migration child. |
| tests/migration/impression-backend.test.ts | 38 synthetic parity, body, auth, lifecycle, isolation, cost, scheduler and source-freeze tests. |
| tests/migration/backend.test.ts | Retain 28 previous tests, extend compiled smoke for clinical path, add real-SDK abort test. |
| tests/migration/backend/compiled-fixture.cjs | Test-only wire interception for actual compiled SDK/service/ledger; never bundled. |
| tests/migration/boundary-guard.test.ts | Current additive checker plus one mutation test; old pure comparisons retained. |
| scripts/migration-impression-fingerprints.mjs | Strict ten-path overlay and historical hash preservation. |
| task4b-impression-fingerprints.json | Separate approved source hashes; previous manifests untouched. |
| Documentation | This file, NODE_BACKEND_FOUNDATION.md, API_CONTRACTS.md, AUTHENTICATION_BOUNDARY.md, BASELINE.md, MIGRATION_ACCEPTANCE.md, TEST_RESULTS.md and additive test-results.json.task4B. |

No dependencies, lockfiles, actual env files, cookie/auth policy files, frontend files,
legacy API routes, prompts, schemas, pricing, other clinical engines or SQL files changed.

## Validation evidence

| Command | Passed | Failed/skipped/TODO | Exit |
|---|---:|---:|---:|
| Sanitized node --test tests/impression/impression.test.ts with original offline preload | 7 | 0 | 0 |
| npm run test:backend -- --results /tmp/task4b-backend-final.json | 67 | 0 | 0 |
| npm run test:migration -- --results /tmp/task4b-migration-final.json | 142 (75 + 67) | 0 | 0 |
| npm run test:offline -- --results /tmp/task4b-offline-final1.json | 352 + four scripts | 0 | 0 |
| npm run test:offline -- --results /tmp/task4b-offline-final2.json | 352 + four scripts | 0 | 0 |
| npm run typecheck -- --incremental false | pass | 0 | 0 |
| ./node_modules/.bin/tsc -p backend/tsconfig.json | pass | 0 | 0 |
| npm run backend:build | pass | 0 | 0 |
| node scripts/migration-impression-fingerprints.mjs | 234 source/configuration paths | 0 | 0 |
| git diff --check | pass | 0 | 0 |

All 312 previously passing tests plus four scripts remain protected; 38 new standalone
clinical tests, one compiled-SDK cancellation test and one fingerprint mutation test
bring the count to 352. All 11 original bearer requirements remain executable within
the existing 19 bearer tests. There are no skips or TODOs added to conceal gaps.
Original offline guard and backend port guard remain byte-identical. Strict migration
children still have no loopback allowance; backend HTTP children permit only explicitly
registered ephemeral ports. Deliberate negative guard subprocesses continue failing
closed for unexpected destinations.

Twelve old/new parity cases cover normal/multiple findings, all nine existing synthetic
reconciliation fixtures, laterality/contradictions and maximum eight/two output limits.
They compare exact clinical JSON and provider parameters, statuses, cache headers and
normalized ledger/usage/cost rows. Only UUIDs, timestamps and measured durations are
removed from ledger comparison. Failure parity includes provider timeout, provider
exception and schema-invalid output, preserving the generic 400 response. Tests do not
assert new medical correctness or compare live-model output quality.

Additional cases cover max characters/escaping/UTF-8/BOM, malformed/extra input, actual
chunked overflow, auth denial, concurrent users, observed abort before inference,
cooperative and noncooperative cancellation, provider usage after disconnect, callback
failure, bounded admission, successful/forced inference and accounting shutdown, and
mock/null-usage behavior. A test-only injected abort event at the JSON parsing boundary
protects the pre-inference checkpoint; it is not a claim of exact physical disconnect
ordering between two synchronous JavaScript instructions.

Compiled tests build twice, compare hashes, copy the entire artifact outside the repo,
and start the real CLI/programmatic composition under Node without Next/tsx. They
exercise health/auth/impression, authenticated complete JSON, actual SDK structured
parse, ledger+usage writes, and SIGINT/SIGTERM drain. A further compiled process blocks
its controlled OpenAI fetch, disconnects the HTTP client, proves the SDK transport
signal aborts, and verifies failed accounting with no invented usage before clean exit.
No production fixture mode exists: the test composition is outside backend/dist.

## Synthetic transport timing

The final offline run records ten warm loopback samples with synthetic identity,
provider and REST dependencies. Total local HTTP median ~0.80 ms (range ~0.68–1.57 ms);
verifier-double median ~0.008 ms; provider-double median ~0.003 ms. Server-Timing shows
parsing/service stages at its existing 0.1 ms precision. These are test transport
measurements, not clinical inference or Azure performance estimates. Acceptance,
full database authorization, serialization, scheduling and TCP overhead are included
in the HTTP total and are not claimed as individually isolated measurements.
Raw numeric samples and aggregate summary are in test-results.json.task4B.
Do not compare these with historical live-model P50/P95 measurements.

## Baseline integrity

The clean pre-task Task 4A.1 checker passed 231 paths. Its manifest and all earlier
manifests are byte-identical after this task. Old commands now correctly exit 1:
original baseline lists nine historical differences, Task 3 lists eight, Task 4A
stops at its Task 3 gate, and Task 4A.1 lists exactly ten integration paths.
The new overlay pins all four historical manifests, accepts exactly those ten paths,
and discovers 234 current paths, rejecting added/deleted/unrelated sources.

212 of the original 218 existing entries are still byte-identical. Four differing
existing entries are the previously approved auth/permission changes. Two are the
new optional signal plumbing in the existing Impression service/model files; their
original digests still match after finite transport-only normalization. Prompt/schema,
Full Review, Second Look, Learn, Becqi, pricing and SQL contracts remain unchanged.
No historical hash was regenerated to conceal drift.

## Development failures resolved

Early test runs found fixture issues, not an engine change: cached legacy route imports
retained an earlier fixture's after() scheduler; client-side destroy without an error
left the old raw-response promise pending; and releasing a noncooperative provider
before the server observed close raced the intended assertion. Fixtures now reload
the legacy route, explicitly observe disconnect, and await the server-side abort gate.
An advertised-oversize test now sends only headers rather than racing rejection with
an unnecessary 1 MiB upload. The initial build test's OpenAI exclusion was intentionally
updated to require the new SDK dependency while still excluding frontend/Next imports.
Final full runs are repeatably green; none of these failures was hidden by skipping.

## Remaining gates and Task 4C recommendation

This proves local synthetic service/HTTP/accounting equivalence. Real Supabase token
cryptography/revocation/RLS, real-model clinical equivalence, Linux/Azure runtime,
ingress/TLS/request limits, deployment/rollback and comparable clinical latency remain
staging gates. PHI detection/enforcement is Phase 2; moving backend code is not HIPAA
compliance. Vercel still handles the unchanged production clinical traffic today.

Next implement only Full Review's POST /api/review through the same HTTP/body/controller/
accounting facilities. Reuse reviewReport() and applySecondLookPhase1Safely() with
verified owner and a reviewed server-generated operation identity. Preserve input
schema stripping versus Impression's strictness, options/feature flags, current
preprocessing, taxonomy/ranking, trace-linked deduplication, review events/exposures,
fail-open Second Look behavior and unchanged pricing. Add deterministic old/new output
and actual HTTP comparisons, owner checks, duplicate/racing exposure tests, accounting
and shutdown tests, copied compiled-artifact smoke and a new additive fingerprint
manifest. Do not integrate Learn/Becqi, frontend routing, PHI work or deployment in
that task. Task 4C has not begun.
