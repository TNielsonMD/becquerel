# Current API regression contracts

## Evidence levels and harness boundaries

New tests import **actual current exported route handlers**. They execute real
validation, membership/provisioning, services, prompts/schemas, Second Look,
resource lookup and usage tracking. The harness replaces only Next cookie access,
`after()`, provider I/O, and Supabase wire transport. It is not a listening HTTP
server, deployed Vercel, an Azure adapter, a JWT verifier or a production database.
The new PGlite test separately executes the unmodified Phase I SQL.

`route-harness.ts` uses process-local CommonJS cache substitution supported by this
repository's tsx setup. Tests in each file are sequential; different files get
isolated Node test processes. No runtime dependencies are added. Reduced REST
double semantics are not evidence of PostgreSQL/RLS behavior. Unknown endpoints,
tables/operators fail; predicates/projections cover only exercised cases.

No clinical prose is normalized. Dynamic UUIDs/timestamps are checked by relation,
identity ownership and structural expectations rather than exact snapshots.
Provider IDs in canned events are synthetic. Tests compare exact clinical fields
for deterministic provider output. No future-Azure transport parity is claimed.

## Common transport/authentication

- Current handlers use Next cookie authentication, then active allowlist membership.
  Missing/invalid user → 401; inactive/unapproved → 403; allowlist outage → 500.
  Auth error bodies are generic; no provider/database text is returned there.
- Browser JSON requests normally send Content-Type application/json. Current routes
  parse `request.json()` without enforcing that header: valid JSON with text/plain
  is accepted. Do not invent a baseline 415 requirement.
- Existing handlers still require cookie authentication. Task 3 adds an unconnected
  bearer boundary; its executable offline contracts and remaining deployment gates
  are documented in AUTHENTICATION_BOUNDARY.md. No current route accepts bearer
  authentication merely because that module now exists.
- Trace headers on Review/Impression/Learn are optional; diagnostic response headers
  depend on environment. No trace/timestamp normalization hides clinical content.
- The table lists exported methods. Next's synthesized OPTIONS/HEAD/405 behavior
  is a framework/deployed test requirement; direct invocation does not establish it.

## Endpoint matrix

All paths map to `app/api/<path>/route.ts`.

| Path/method | Request → response | Errors/cache | Side effects | Evidence |
|---|---|---|---|---|
| review POST | report 20–100000 chars, required secondLook/majorEditsOnly options → secondLook, edits, impression, learnTopics, studyTags JSON | Parse/provider/schema failure 400, generic error; no-store,max-age=0 | Authorization/profile defaults, concepts/taxonomy/events/exposures/utility, usage | primary-routes: real model contract, inclusive bounds, disabled flags, side effects/dedup, fail-open/errors |
| impression POST | Strict report-only object → impression ≤8, reconciliationAlerts ≤2; category material_internal_contradiction | 400 generic failure; no-store,max-age=0 | Authorization and request/model ledger only | primary-routes: dedicated model/prompt/reasoning, strict input/output, limits and safe errors |
| learn POST | Strict topicKeys array 1–4, strings 1–120; normalized alphabetic keys → topics, cache hits/misses, suggestedReading | 400 generic failure; no-store,max-age=0 | Missing canonical generation/persistence; candidate mappings; usage | primary-routes: seeds/durable/cache miss/concurrency/outage/model failure |
| becqi POST | Strict message/sessionId/turnNumber plus optional reviewMode/history/shownResourceIds/caseContext → NDJSON | 400 malformed, 413 oversized, 429 with Retry-After, safe model/timeout errors; no-store,max-age=0 | DB lease/windows, final usage/accounting | becqi-streaming: actual route + real service, progressive parser, cancellation, safe errors, resource/case paths |
| radiographics/search POST | Strict query 2–180 → results array | Invalid request 400; retrieval failure can return 200 empty results; no-store | Query embedding, catalog RPC/abstract reads | auxiliary-routes: actual embedding-call parameters and fallback |
| feedback POST | Strict exposureId/clientEventId UUIDs, useful/not_useful → ok,persisted | 400 safe failure; no-store | Ownership-checking RPC; immutable event/state/compatibility feedback | auxiliary route forwarding + actual RPC/PGlite ownership/uniqueness |
| analytics/events POST | Strict UUID/action plus optional exposure/topic key → ok | Ownership/topic/shape failures 400; success no-store | Deduplicated interaction upsert | auxiliary-routes: cross-user exposure rejection, idempotent UUID and strict input |
| saved-topics GET/POST/DELETE | Own keys/topics; ordinary save accepts key/title/description/icon; Becqi save resolves canonical key; delete key | Bad save/delete 400; read DB error 500; explicit no-store absent | Own row read/upsert/delete | auxiliary-routes: owner isolation, dedup, canonical-only Becqi branch, caller ID rejection |
| saved-articles GET/POST/DELETE | Own keys; catalog save resolves ID; PubMed save resolves PMID; other sources accept bounded metadata | Bad save/delete 400; read DB error 500; explicit no-store absent | Own saved rows; catalog/PubMed lookup | auxiliary-routes: catalog/owner/dedup/free-text branch; existing Becqi resource tests cover mocked PubMed |
| radiopaedia-mappings PATCH | verify/reject/edit mapping, optional corrected URL → mapping | Membership then independent mapping permission; denial403; mutation400 | Status/URL/verifier writes | auxiliary-routes verifies separate permission and actor; existing normalization tests |
| developer/database PATCH | Discriminated catalog mutation → ok | Developer gate, independent mapping gate, same-origin enforcement;403/400; success no-store | Catalog mutations | Real-route denials/origin checks; existing mutation-double success coverage; complete authorized wire coverage deferred |
| developer/second-look GET/POST/DELETE/PATCH | Corpus; purge preview; confirmed purge; taxonomy/concept curation | Developer403;400/404/500 depending path; no-store success | Privileged reads/purge/curation/audit | Real-route unauthorized/member rejection; existing SQL/source purge and taxonomy tests; authorized integration deferred |
| preferences GET/PATCH | Nonclinical preferences | Member required | Own preferences | Existing auth/source tests only; not new full-route contract |
| developer/members GET/POST/PATCH | Membership identity/status | Developer required | Allowlist writes | Existing source checks; not new full-route contract |
| developer/model-pricing POST | Price/effective date/optional backfill | Developer required | Pricing and historical cost updates | Existing cost/helper/source tests; not new full-route contract |

## NDJSON sequence and terminal semantics

Content-Type is `application/x-ndjson`, not SSE. Events are newline-terminated JSON:
`delta{text}`, optional `resources{sources,topics,resources}`, terminal `done`, or
`error{code,message}`. Resources use actual verified catalog metadata and the current
default cap of two; discovery can bypass the model completely.

Before streaming, errors use JSON HTTP status. Once headers are sent, a provider
failure retains HTTP 200 but emits error, never done. The ledger must reflect the
terminal failed outcome rather than infer success from those initial headers.

The incremental test pauses provider generation after the first delta, passes each
byte separately through the existing client parser, verifies first text arrives
before completion, then releases the remaining stream. This protects UTF-8,
ordering, terminal usage and delayed ledger persistence. Separate tests exercise
consumer cancellation, incoming request abort, incomplete provider terminal usage,
lease release and case snapshots. It does not prove Azure flush/backpressure.

## SSR Learn contract

`deep-link.test.ts` calls real `RevisionsPage` with a client component marker and
redirect double. It checks seeded and generated `initialLearn` props, Learn tab,
saved-key reads and preference/mode gating. It demonstrates model execution without
an API call/request ledger wrapper on a cache miss. It does not render a browser.

Future behavior: preserve the visible requested topic/tab through authenticated
browser-to-Azure loading, with Vercel handling only the shell. Test navigation,
loading/error states, refresh, feature gating and authentication in staging.

## Explicit remaining gaps

- Full listening-server method negotiation, HTTP compression/buffering, connection
  teardown, CORS, cookies, proxy and timeout behavior.
- Actual Supabase deployment state, all later migrations together, database failure
  races, durable restart accounting, real service-role grants and load concurrency.
- Separate-process Learn cache retrieval/dedup and complete catalog-hit Learn reads.
- Browser-rendered lifecycle, profile/developer SSR removal, full authorized curation.
- Provider clinical behavior: canned contradictions protect routing and schema, not
  the model's ability to identify contradictions.


## Task 4A independent local HTTP contracts

Only the new standalone backend supports these paths; current Next handlers retain
cookie authentication and existing destinations. No clinical endpoint moved.

| Method/path | Response | Auth and side effects |
|---|---|---|
| GET /health | 200 {"status":"ok"} | Public process liveness; no dependency or provisioning call |
| GET /auth/me | 200 userId, approvedMember:true, independent permissions flags | Actual Task 3 bearer adapter; existing active membership/provisioning policy |

All application responses are JSON and no-store; no CORS headers. Auth failures
map stable Task 3 categories to 401/403/500/503; raw duplicate credentials fail before
verification. No body parser exists; unexpected bodies fail 400 and close the
connection. Unknown routes are 404; other methods on the two paths are 405 with
Allow: GET. Node parser failures return sanitized 400/408/431. Full details and
runtime/shutdown limitations are in NODE_BACKEND_FOUNDATION.md. Listening HTTP
and copied compiled-artifact tests establish local transport behavior only.

## Task 4A.1 authentication cancellation

HTTP authentication deadline still returns 503 authentication_timeout and now aborts
the request-local authentication signal. Disconnect aborts without writing a response.
A standalone cancelled bearer invocation rejects with authentication_cancelled/503.
Shutdown aborts pending auth when grace expires. Operations already dispatched may
commit; cancellation prevents subsequent stages, not rollback. GET routes, identity
shape, permissions and clinical endpoint absence remain unchanged.

## Task 4B — independent POST /api/impression

Uses the real bearer adapter and active membership, then strict {report:string}
validation with unchanged inclusive 20–100000-code-unit bounds. Returns the existing
complete impression/reconciliation JSON and no-store, max-age=0. Legacy generic 400
validation/provider/schema errors are preserved, including provider timeout.
New transport outcomes: 413 body_too_large (1 MiB), 415 unsupported_encoding,
504 impression_timeout, 503 backend_busy; existing auth/parser errors remain.
JSON is accepted regardless of Content-Type, preserving legacy behavior. Caller IDs
and role fields are not accepted. Server trace IDs are generated rather than reflected.
See IMPRESSION_BACKEND_INTEGRATION.md for the complete compatibility matrix and
interrupted-request accounting. Other clinical endpoints remain absent.

## Task 4C — standalone POST /api/review

Requires the unchanged bearer/membership boundary. Reuses strict report character
bounds but preserves Review's stripping of unknown outer/options fields, requiring
boolean secondLook and majorEditsOnly. Calls the original Review service and full
Second Look Phase I. Complete JSON/no-store and legacy generic 400 are preserved.
Task 4B body/encoding/auth/admission conventions apply. Review adds 504 review_timeout
and 400 invalid_trace_id. Valid x-becquerel-trace-id/x-r-aid-trace-id operation IDs are
preserved for existing deduplication, bounded to 1–128 safe ASCII characters. See
FULL_REVIEW_BACKEND_INTEGRATION.md for database, ownership and collision limitations.


## Task 4C.1 additive operation-identity update

Current checker: `node scripts/migration-operation-fingerprints.mjs` (236 sources;
all six historical manifests preserved). UUIDv4 replaces the 24-bit browser/server
generators. Review operation identity is (verified user_id, operation_id); historical
request_id remains a unique storage alias. Both Review paths use the shared resolver.
The additive migration must be applied before deploying that adapter; nothing has been
applied remotely. Same-user retries deduplicate, different users with identical IDs
persist independently, and existing event/exposure/feedback UUIDs are preserved.
422 tests plus four scripts pass; full offline suite passes twice. See
OPERATION_IDENTITY_HARDENING.md for SQL/privilege changes, complete validation, mixed-version
rollout limits and the required real PostgreSQL concurrency/deployment gates.
Task 4C.2/4D has not begun; no commit, push, merge or deployment in Task 4C.1.


## Task 4C.2 additive transaction update

Current source checker: `node scripts/migration-transaction-fingerprints.mjs` — 237
sources, seven byte-identical historical manifests, exactly two approved persistence
paths. Shared Phase I retains Task 4C.1 (verified user_id, operation_id) identity and
now calls `persist_second_look_review(uuid,text,text,text,text,text[],jsonb,timestamptz)`.
That restricted invoker function calls the existing resolver and atomically persists
event, exposures and utility seen state; the public Review schema/ranking stays unchanged.
Apply the additive 20261021160000 migration AFTER Task 4C.1 and BEFORE deploying the
new shared module. Old callers remain schema-compatible but nontransactional until updated.

451 tests plus four scripts pass in both full offline runs. Real PostgreSQL contention,
server cancellation, deployed PostgREST grants/cache/isolation and production rollout
remain separate gates; the prepared local multi-connection script was not executed.
See SECOND_LOOK_TRANSACTION_INTEGRITY.md and test-results.json.task4C2 for complete
SQL/ownership/retry/uncertain-commit evidence and remaining partial-persistence limits.
No production database, commit/push, deployment or Task 4D changes in this assignment.


## Task 4D — authentication latency optimization (additive)

Verified clean, fetched Task 4C.2 checkpoint `0a87e552a9e8aed6bf9200f857c7be84dd8d7faf`
on `codex/azure-migration-auth-boundary`. Pre-edit baseline: 451 tests plus four scripts;
237-source comparison passed. Final: 496 tests plus four scripts in EACH of two complete
offline runs; zero failures/skips/TODOs. Targeted auth: 75; migration-only: 149; backend:
137 (286 combined migration/backend); separately targeted compiled artifact tests: 4.
Root/backend TypeScript, explicit backend build, source comparison and diff check pass.

Established default bearer authorization falls from seven HTTP calls to four (one remote
Auth plus three DB reads), with zero mutation requests instead of two. Missing/different
profiles and missing preferences still initialize/synchronize with existing unique upserts.
Both fresh permission flags reuse the active membership query. Cookie transport/return
contract and fresh preferences are preserved. Cookie first-use DB calls rise from four
to six; established-user DB calls fall from four to three. This tradeoff is documented.

Local getClaims verification is assessed with real SDK/synthetic asymmetric signatures,
JWKS rotation/cache/errors and adversarial claims. It remains DISABLED in production:
actual signing configuration and session policy are unknown, and membership depends on
the current Auth email. Existing explicit getUser remains the production verifier.
There is no new environment flag, cache, schema, dependency or deployed configuration.

Current checker: `node scripts/migration-auth-performance-fingerprints.mjs` — 237 sources,
eight unchanged historical manifests and exactly two approved authentication paths.
Older original/Task 4C.2 commands intentionally report already documented authorized
differences; do not regenerate historical manifests. No clinical code, Second Look SQL,
UUID identity, pricing/accounting, frontend or route/lifecycle implementation changed.
See AUTH_PERFORMANCE_OPTIMIZATION.md and test-results.json.task4D for exact measurements,
commands, all files and staging gates. No commit/push, merge, deployment, real credentials,
live clinical request, Auth key rotation, Azure change or Task 4E implementation.

## Task 4E.1 + 4E.1A reconstruction (current additive contract)

Standalone `POST /api/learn` now uses the existing strict topicKeys schema and complete
Learn JSON contract, bearer getUser authentication and active membership. Body bound:
16 KiB. HTTP and independent shared-generation deadlines: each 180 seconds by default,
configurable as safe integers 1..180000 through backend options. Safe HTTP timeout:
504 `learn_timeout`; shared timeout: 504 `learn_generation_timeout`. Per-request
cancellation never transfers another user's identity or usage ownership. Mapping
permission is refreshed after resolution. No frontend/Vercel/SSR cutover has occurred.
See LEARN_BACKEND_INTEGRATION.md and LEARN_DEADLINE_HARDENING.md. Earlier statements
that Task 4E is not begun remain historical records, superseded by this section.


## Task 4E.2 browser Learn contract

Both ordinary Learn and `/revisions?tab=learn&topic=...` use a browser POST directly
to `${NEXT_PUBLIC_BECQUEREL_API_ORIGIN}/api/learn`. The explicit frontend origin
setting is public/build-time, with no relative fallback. Existing Supabase access
token goes in Authorization; JSON body contains only canonical topicKeys.
Credentials are omitted, redirects fail, and cancellations use AbortSignal.
The existing complete JSON response and backend getUser/membership policy remain.

Server `BECQUEREL_LEARN_ALLOWED_ORIGINS` is a comma-separated exact allowlist,
HTTPS except explicit loopback development, maximum 16. Only Learn OPTIONS/POST
permits Authorization/Content-Type; preflight is effect-free. Cookies are never
allowed as cross-origin credentials. Safe CORS covers approved-origin errors as
well as success. Other routes are unchanged. HTTP/shared deadlines stay 180seconds.
Legacy Vercel Learn handler remains for old clients; no proxy or fallback is added.


## Task 4E.3 — Saved resources/Profile Library (additive)

Saved topics/articles GET/POST/DELETE and full GET `/api/library` now have independent Node bearer-authorized adapters. Profile/Revisions SSR no longer query or hydrate saved resources. Learn/Becqi/Profile controls use the existing explicit backend origin directly; legacy Next saved endpoints remain unchanged for older clients. Scoped exact-origin resource CORS uses `BECQUEREL_RESOURCE_ALLOWED_ORIGINS`; Learn CORS/auth/clinical behavior are unchanged. No schema/deployment change occurred.

See [SAVED_RESOURCES_PROFILE_BACKEND.md](SAVED_RESOURCES_PROFILE_BACKEND.md) for contracts, authorized source deltas, ownership/cancellation, deployment order, the deliberate stricter catalog envelope, validation and outstanding browser/staging gates. `node scripts/migration-saved-resources-fingerprints.mjs` is the current additive check (249 paths, eleven preserved manifests); historical checkers remain historical and may report these approved deltas.


## Task 4E.4 — Supporting clinical operations (additive)

Standalone POST `/api/feedback`, `/api/analytics/events` and `/api/radiographics/search` now reuse existing bearer getUser/member policy, feedback RPC/owner checks, action ingestion and RadioGraphics embedding/retrieval contracts. The three browser operations use a fixed authenticated direct transport; legacy Next handlers are unchanged and remain for pre-cutover releases. No SQL, clinical/model/accounting or auth policy change occurred.

Supporting CORS has its own exact-origin `BECQUEREL_SUPPORT_ALLOWED_ORIGINS`. Defaults after auth: feedback/events 10 s and search 60 s; bodies 4 KiB and 2 KiB respectively. Cancellation is not an acknowledgement of rollback. Global event-UUID suppression, uncertain feedback commit ordering, best-effort keepalive/unload delivery, free-text PHI risk and real browser/staging gates are documented in [SUPPORTING_CLINICAL_APIS.md](SUPPORTING_CLINICAL_APIS.md). Post-cutover rollback must remain Azure-only, without reactivating Vercel clinical fallback.

Current additive check: `node scripts/migration-supporting-fingerprints.mjs` (255 paths, twelve historical manifests, sixteen scoped source/tooling deltas). Older manifests/checkers remain immutable historical evidence and can report these approved deltas. Forty-three unchanged function fingerprints additionally protect clinical/reading/UI behavior within narrowly changed files. No Task 4E.5 or deployment is included.


## Task 4E.5 additive status

Privileged catalog/corpus retrieval and database/corpus/mapping mutations now have fixed independent bearer-authorized routes and direct browser transports. Developer section SSR returns only its authorized shell and route metadata; article abstracts, topic prose, catalog rows and corpus/taxonomy are browser-loaded. Developer/mapping permissions remain independent and fresh on every backend request; production getUser and cookie policies are unchanged. The default privileged operation budget is30s after existing10s auth, body32KiB, browser45s, separate exact `BECQUEREL_DEVELOPER_ALLOWED_ORIGINS`. No proxy/fallback/schema/deployment change. Unexpected purge-provider results are503 uncertain; no destructive replay, require explicit refresh/new preview. Legacy handlers remain byte-identical.

Newly executed validation:1052 tests + four scripts in each of two offline runs;486 backend;793 migration; TypeScript, copied compiled HTTP, isolated Next source build and265-path additive check pass. Thirteen historical manifests are unchanged. Interactive synthetic browser direct-CORS/navigation/edit/account-change checks pass. Existing partial catalog/audit writes and accepted-purge uncertainty remain documented. Mixed developer member/analytics/cost/system SSR, existing URL metadata, other clinical pathways and missing PHI safeguards remain explicit Task4E6/final-boundary gates. See `PRIVILEGED_CLINICAL_APIS.md` and `test-results.json.task4e5` for contracts, actor matrix, source deltas, evidence, limitations and Azure-only post-cutover rollback. Task4E6 is not implemented.


## Task 4E.6 additive acceptance

Five developer page renderers no longer retrieve/serialize mixed analytics; fixed GET `/api/developer/member-analytics` (optional UUID memberId) and `/api/developer/console` (kind plus existing normalized filters) use direct browser bearer transport, fresh active developer authorization and existing exact-origin developer CORS. No relay/fallback. Existing member administration is permitted and unchanged. Model-pricing backfill reads sensitive user-linked operational metadata; unchanged, explicitly requiring a separate migration/cutover before claiming the complete Vercel boundary. All metric/pricing formulas, clinical services, auth verification and SQL remain unchanged.

Newly executed validation:1157 tests+4 scripts twice;554 backend;898 migration; root/backend TypeScript, independent build/copied-distribution HTTP and isolated frontend build passed. Latest checker `node scripts/migration-analytics-fingerprints.mjs`:269 paths,14 preserved historical manifests,15 reviewed deltas. Exact contracts, resource limits, missing-member shell status difference, browser evidence, source classification and staging gates: DEVELOPER_ANALYTICS_BOUNDARY.md; machine evidence: test-results.json.task4e6. No deployment, live services, new SQL or Task4F implementation.


## Task 4F additive status — Becqi

Standalone POST `/api/becqi` now reuses cookie-independent shared execution, existing getUser/active membership, database limits/leases, model configuration, internal resource matching and terminal usage tracking. BecqiPanel uses fixed authenticated direct backend transport; no proxy/fallback/replay. NDJSON remains progressive delta/resources/done/error with bounded parsing/backpressure, safe terminal handling,240s total post-auth budget, independent socket restoration, observed cancellation and tracked accounting. Separate exact `BECQUEREL_BECQI_ALLOWED_ORIGINS` is required alongside existing frontend API origin. Prompts/config/context schema/CSS/SQL/auth/other clinical services remain unchanged.

New validation:1239 tests+4 scripts in each of two offline runs;589 backend;980 migration;85 targeted legacy/client/core/parity plus35 listening/compiled tests. Root/backend TypeScript, independent build/copied SDK HTTP and isolated Next source build passed. Current additive check `node scripts/migration-becqi-fingerprints.mjs`:275 paths,15 unchanged historical manifests,16 explicit deltas. Historical checkers remain historical. See BECQI_STREAMING_BACKEND.md and test-results.json.task4f for contracts, source list, browser evidence, observed synthetic timings, failures corrected and limitations.

Legacy Vercel Becqi route remains byte-identical and available to older clients; complete clinical boundary is not established. Endpoint retirement/stale clients, remaining relative clinical requests, model-pricing backfill, PHI safeguards, real Azure ingress, multi-instance rate-lock validation and forced-exit accounting remain separate gates. No deployment/production database access/SQL change or Task4G.


## Task 4G.1 additive status — Full Review/Impression browser boundary

BecquerelApp now uses a closed two-operation direct bearer browser transport for POST /api/review and /api/impression. Existing API origin validation, getSession owner checks, backend getUser/fresh membership, exact report/options payloads and unmodified clinical services/SQL/accounting are retained. No proxy, fallback or automatic retry. A synchronous request owner, existing generation counter, immutable submission and latest user/report/mode/options guard prevent duplicate/stale updates; case/mode/options/account/unmount transitions abort obsolete work. Main UI JSX/CSS and downstream Learn/Becqi/feedback/application functions are preserved.

Separate exact BECQUEREL_PRIMARY_ALLOWED_ORIGINS permits POST preflight Authorization,Content-Type and optional X-Becquerel-Trace-ID, exposes Server-Timing/X-Becquerel-Trace-ID, and retains CORS on approved errors/busy/shutdown. No wildcard/cookie credentials/other-route expansion. Review adopts its UUID operation ID; Impression retains server-generated ID. New explicit Review click means new UUID; persistence dedup does not prevent another model charge after manual resubmission.

New validation:1351 tests+4 scripts in each of two full offline runs;628 backend;1092 migration;70 transport+4 source+39 listening/copied compiled targeted. Root/backend TypeScript, independent build, copied SDK clinical HTTP and isolated frontend build passed. Latest check node scripts/migration-primary-fingerprints.mjs:279 paths,16 preserved historical manifests,8 reviewed source/tooling paths,6 explicit UI lifecycle function overrides. Historical4F check intentionally reports its7 approved source differences; no old manifest regenerated. Full records: test-results.json.task4g1 and PRIMARY_CLINICAL_BROWSER_INTEGRATION.md.

32min JSON request/provider budgets are unchanged and do not establish Azure ingress compatibility. Real latency/deadline/idle validation is a staging cutover gate. Legacy Vercel handlers remain unchanged for current releases; stale clients/retirement are Task4G.4. Model-pricing backfill Task4G.2, production deployment, global boundary verification and Phase2 PHI safeguards are not implemented. No deployment/main merge/production credential/database/model access or migration.


## Task 4G.2 resumption — validation pending (2026-10-21)

The direct backend `POST /api/developer/model-pricing` and retained cookie adapter share the exact legacy pricing schema/service. Success remains `{ok:true,updated:number}`. Strict validation/duplicate conflicts are confirmed 400 rejections; standalone 503 failures, 504 deadlines and lost/malformed acknowledgements are uncertain and never automatically replayed. See [MODEL_PRICING_BACKFILL_MIGRATION.md](MODEL_PRICING_BACKFILL_MIGRATION.md) for field mappings, partial persistence, capacity and operator verification. Actual listening HTTP/compiled/browser acceptance remains blocked by local listener permissions.


## Task 4G.2 local completion — 2026-10-21

Task 4G.2 direct pricing acceptance now passes actual HTTP and copied production CJS tests. Strict six-field input, duplicate version rejection, `{ok:true,updated:number}` acknowledged-statement counting, conditional null-cost updates and uncertainty contracts are unchanged. Eight rendered Chrome tests verify direct pricing and analytics refresh. Details and authorized read-only recovery SQL: MODEL_PRICING_BACKFILL_MIGRATION.md. Legacy cookie routing remains available for deployed clients.
