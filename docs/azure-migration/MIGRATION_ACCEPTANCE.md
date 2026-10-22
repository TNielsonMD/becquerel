# Migration acceptance and next-phase gates

## Readiness

Task 2 established deterministic current-handler contracts; Task 2A resolved its
legacy failures. Task 3 now implements the local bearer boundary described below.
Production cutover is **not ready**:
deployed bearer verification, independent backend, CORS/ingress, SSR removal, clinical review,
stale-client decisions and deployment validation remain outstanding.

## Evidence ladder

1. Source fingerprints: detect reviewed-code drift, not correctness.
2. Existing source/helper tests: useful but not deployed behavior.
3. Current-handler tests: real logic with isolated auth-cookie/provider/REST doubles.
4. PGlite: actual selected SQL with synthetic prerequisites; not production Supabase.
5. Task 3 bearer tests: real adapter/shared policy with controlled verification and
   SDK wire doubles; not deployed signature/revocation verification.
6. Staging listening-server/browser/Supabase/model checks: future authorized work.

Do not report TODO as passed, HTTP 200 as completed stream, or model variability as
transport failure. No simulated future Azure server exists in this task.

## Required technical gates

| Area | Completion criterion |
|---|---|
| Clinical immutability | Reviewed fingerprint delta only; identical model/prompt/schema/request parameters and database contracts |
| Deterministic parity | Same synthetic input/provider events produce exact clinical fields, status/error/cache semantics and side-effect relationships on old/new handlers; UUID/time compared structurally |
| Authentication | Real verification rejects absent/expired/malformed/invalid-signature/wrong-project tokens; active membership rechecked; approved error policy for verifier outage/revocation |
| Ownership | Verified user ID is authoritative for saves, exposure/feedback, usage and clinical activity; privileged clients never substitute for owner checks |
| Permissions | Member cannot administer; developer gate and independent mapping gate preserved; changes in membership/permissions apply on next request |
| CORS | Explicit production/staging origins, authenticated requests with Authorization and trace headers, safe unauthenticated preflight; no wildcard credential policy |
| Streaming | Existing NDJSON parser receives early text through actual ingress; byte splits/order/resources/done/error tested; Stop/disconnect reaches provider and releases lease; no false ledger success |
| Persistence | Actual isolated Supabase integration verifies ownership/RLS/RPC privileges, UUID deduplication and non-atomic partial failures; no production DB access |
| Lifecycle | Keep chat across cases/ordinary navigation/external links; clear fresh visit/refresh; preserve current case snapshots and report state/undo; no transcript rehydration |
| Boundaries | All CLINICAL_DATA_BOUNDARY.md criteria, including SSR/saved/developer/historical deployments and no fallback |
| Operations | Graceful drain/restart accounting, health/readiness, secret separation, repeatable same-artifact deploy and Azure-only rollback rehearsed |

Do not invent numeric performance or clinical pass thresholds. Existing hard
contracts include report bounds 20–100000 chars, Second Look max4, Impression max8,
reconciliation max2, current resource cap2, and Becqi configured limits. Hosting
deadline changes, broader request limits or different HTTP error policies need review.

## Clinical evaluation (not executed)

Use existing `tests/golden/*.json`, `tests/impression/fixtures.ts`,
`tests/becqi/fixtures.ts` and confirmed synthetic latency fixtures. Existing golden
review fixtures cover chronic PE/ground glass, hypotension/negative PE and trauma
with rib/abdominal-wall findings. They contain developer-authored expectations and
require radiologist review; no automatic clinical pass is implied.

Build a case-to-existing-expectation matrix for normal/no meaningful issue,
significant omission, vascular finding, laterality, finding/impression contradiction,
recommendation, Second Look, reconciliation, Learn and case-aware chat. Where a
category is absent, mark missing and obtain a reviewed synthetic fixture; do not
invent clinical expectations just to complete a checklist.

Hold model identifier, reasoning, prompt/schema, fixture, feature flags, history,
cache state and provider project/settings constant. Separate deterministic mock
parity from live clinical assessment; never demand identical live prose as the sole
criterion. Avoid duplicating real user traffic to compare hosts.

Suggested blinded reviewer rubric, separately for each feature:

- Supported findings, preserved uncertainty and no invented pathology.
- Clinically meaningful errors/omissions caught without trivial rewriting.
- Correct laterality/anatomy and safe handling of unresolved contradictions.
- Appropriate Second Look priorities without asserting unseen imaging findings.
- Concise supported impression; dedicated Impression Only remains independent.
- Generic reusable Learn content; verified citations/resources only.
- Becqi current-case authority, relevant history and no unauthorized workspace edits.

Record equivalent / acceptable variation / material regression / cannot assess,
reason and reviewer identity. Proposed safety gate: no unresolved material regression;
developer/radiologist must approve the rubric, sample size and handling of variance.
Do not claim the present deterministic suite establishes clinical quality.

## Historical performance (not measured in Task 2)

| Source | Historical observation | Conditions |
|---|---|---|
| latency-results/impression-latest.md | P50 2.396s; P95 4.294s; n50 | In-process dedicated service, synthetic; excludes browser/network/render |
| latency-results/becqi-latest.md | Mean first text ~3.010s; P95 total ~23.806s; n10 | In-process real stream; excludes auth/rate-limit/browser/network/library |
| latency-results/latest.md | Review P95 16.048s; combined Review/Learn P95 33.091s | Historical latency harness; different workflow/cache conditions |

Do not combine these into an end-to-end baseline or promise improvement on Azure.
Pre-existing untracked lightweight reasoning experiments are preserved, not used
as an approved clinical/performance baseline.

Future protocol: identical synthetic workload/configuration/provider project;
record client/browser region, backend region/runtime, DB region, warm/cold state,
cache state, timestamps and concurrency. Measure browser total, preflight/token
refresh, backend auth, model, DB, first byte, first text, stream gap/continuity,
completion, render and cancellation. Report P50/P90/P95 plus n, errors/timeouts,
memory, concurrent requests and cancellation/lease latency. Use interleaved repeated
runs and a separately approved load level; distinguish CPU/memory from model delay.
Test silent reasoning/stalls near the platform idle timeout rather than assume the
240-second Becqi timer fits ingress. Approval required for thresholds/sample size.

## Original Task 3 brief (historical; local completion below)

Prerequisites: review this baseline and existing failures; decide verifier strategy
(initially Supabase getUser(token) for parity), expected outage statuses, revocation
semantics and whether caller userId is rejected or ignored. The TODO status 400 for
spoofed IDs is a proposed strict contract; current Review strips unknown fields.

Likely files: a new server-only bearer adapter under `lib/auth/`, a minimal reviewed
extraction of existing verified-user membership/provisioning if necessary,
`tests/migration/future-bearer.test.ts`, and baseline/API documentation updates.

Constraints: preserve current cookie authorization and all existing production route
call sites; do not add Azure routing, an independent backend, frontend fetch changes,
database migrations, caching of active membership, prompt/model/schema changes,
new rate-limit behavior, deployments or production credential use.

Tests: controlled verifier responses plus actual selected verification code against
local cryptographic fixtures where applicable; missing/invalid/expired/wrong issuer,
audience and signature; active/unapproved/deactivated users; permission changes;
profile/default preference parity; service-role isolation; safe errors; cookie path
regressions. Bind only genuinely implemented scenarios out of TODO. Update reviewed
fingerprints explicitly for intentional auth source changes. No live production Auth.


## Task 3 local completion and Task 4 handoff

See AUTHENTICATION_BOUNDARY.md and the Task 3 validation record in TEST_RESULTS.md.
The two transports now share membership/provisioning policy; developer/mapping
permissions reuse existing helpers. No clinical HTTP endpoint has switched to bearer.

Task 4 can create a minimal independently runnable Node entry/build path with one
nonclinical authenticated identity endpoint and safe error mapping. Keep frontend
and existing routes unchanged. First prove server-only imports, malformed/duplicate
raw-header rejection, identity isolation, membership freshness, independent privilege
gates, owner predicates, cancellation/deadlines and offline HTTP tests. Extract
clinical adapters in separate small tasks while retaining frozen business logic.
Staging Supabase verification and eventual CORS/ingress/SSR/stale-client data-boundary
work remain mandatory before production cutover. No Azure resources are present.


## Task 4A completion and Task 4B gates

NODE_BACKEND_FOUNDATION.md documents the locally compiled Node 24 foundation.
Two endpoints, raw-header rejection, request isolation, safe HTTP errors, bounded
connection handling and shutdown are validated over actual local HTTP. No Vercel
clinical route, frontend destination, Azure resource or deployment changed.

The next small clinical adaptation should begin with Impression Only, then Full
Review under a separate validation checkpoint. Reuse generateImpressionOnly(),
reviewReport(), applySecondLookPhase1Safely() and trackRequest(); preserve every
clinical prompt/schema/model parameter and old/new deterministic response/side-
effect contract. The Node work drain must explicitly track analytics scheduling;
existing Next after() is not a portable lifecycle guarantee. Establish bounded body
handling, verified-user ownership, cancellation/deadlines and accounting failure
semantics before mounting clinical JSON routes. Streaming Becqi, CORS/ingress,
SSR removal, stale clients and live staging verification remain subsequent gates.

The auth-only response deadline and connection-idle settings are foundation defaults,
not approved clinical route/provider timeout policies. Task 4A originally left underlying operations running; Task 4A.1 adds
transport cancellation and policy checkpoints, with noncooperative work still tracked. Forced CLI termination is a last-resort bound, not durable processing.

## Task 4A.1 completion gate

Checkout reconciled to `.migration-checkout` on the existing migration branch.
Request-local cancellation reaches supported Auth/PostgREST transport and retry waits;
policy checkpoints prevent subsequent effects. Noncooperative work remains observed,
and already-started mutations may commit. Both complete offline runs: 312 tests plus
four scripts, zero failures/TODOs; root/backend TypeScript and compiled HTTP smoke pass.
Historical manifests are preserved; the additive 231-path comparison passes.
Ready for separately authorized Impression Only integration; Task 4B has not begun.
See CHECKOUT_AND_AUTH_MAINTENANCE.md for evidence and residual deployment gates.

## Task 4B local completion

Standalone Impression Only passes real loopback HTTP, twelve exact old/new deterministic
clinical/accounting parity cases and copied compiled-artifact SDK/ledger/cancellation
smoke tests. Backend: 67 passing; migration: 75 + 67; full offline twice: 352 + four
scripts, zero failures/skips/TODOs. Root/backend TypeScript and backend build pass.
Historical manifests remain intact and the additive 234-path checker passes.
Vercel remains active; no frontend redirect or Azure deployment exists. No live model,
real Supabase, clinical equivalence or PHI compliance claim is made. Task 4C is a separate
Full Review integration gate, not implemented here. Details: IMPRESSION_BACKEND_INTEGRATION.md.

## Task 4C local completion

Standalone Full Review/Second Look and Impression run locally with the existing
services. Seventeen success parity cases, eleven partial-failure parity cases, real
HTTP lifecycle/ownership tests, isolated SQL constraints and compiled actual SDK/Phase I
smoke/abort tests pass. Full offline twice: 410 tests plus four scripts, zero failures,
skips or TODOs. Backend 124; migration 76 + 124. Root/backend TypeScript and build pass.
Current additive checker passes 235 paths; five historical manifests remain intact.
No Vercel/frontend/deployment/SQL changes or Task 4D optimization. Remaining database
partial-write, global operation-ID collision, privacy and staging gates are explicit in
FULL_REVIEW_BACKEND_INTEGRATION.md. Task 4C was validated before the user authorized its migration-branch checkpoint.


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


## Task 4D.1 security review — mandatory production getClaims activation gate

The checkpoint review confirms that the production dependency composition still calls
`verifySupabaseAccessToken` → explicit `client.auth.getUser(token)`. No production
getClaims call, decoded-JWT identity, automatic key-based strategy selection, claims-mode
environment switch or test-helper import was found. The compiled default-composition
suite exercises /auth/v1/user and current membership under controlled transports.
JWT research remains assessment-only; nothing here proves deployed signing configuration.

A future activation requires ALL of the following before any production change:

1. Verify the actual Supabase project's nonsecret JWT signing configuration.
2. Confirm supported asymmetric signing and JWKS compatibility for the target runtime.
3. Validate issuer, audience, authenticated-user role, expiration and project identity
   against real synthetic accounts/tokens in an approved isolated Supabase staging project.
4. Approve an explicit session-revocation policy, including sign-out, administrative
   termination, account deletion/bans and security-event freshness requirements.
5. Approve how current user identity/email remains authoritative for the email allowlist;
   a signed but stale email claim is insufficient.
6. Preserve next-request active membership and independent developer/mapping revocation.
7. Pass adversarial, cross-user and concurrent-request security tests in addition to
   existing offline coverage; preserve cancellation and bounded shutdown.
8. Measure actual Supabase latency and cold/warm network behavior; synthetic timings
   alone do not justify changing security policy.
9. Document and test rollback to the established explicit getUser verification path,
   including safe behavior when key retrieval/rotation or an Auth dependency fails.
10. Obtain separate developer authorization to enable the new production strategy.

There is no calendar activation date. Task 4D.1 adds no verifier, schema, credential,
Auth configuration, runtime flag, cache or clinical behavior change. Task 4E is not begun.

## Task 4E.1/4E.1A reconstructed Learn boundary

Local integration acceptance requires exact legacy/Node Learn content/model/accounting
parity, independent 180-second HTTP/shared deadlines, isolated waiter cancellation,
tracked late usage, bounded shutdown and full offline repeatability. The current
additive checker is `node scripts/migration-learn-fingerprints.mjs` (238 paths, nine
preserved historical manifests). Historical checkers intentionally report approved
Learn/runner differences; their manifests must not be regenerated.

Staging gates: real Learn latency, App Service ingress behavior, actual provider retry
cancellation, accepted database mutation completion, late-accounting loss on forced exit
and multi-instance cache behavior. Task 4E.2 is a separate authorized step: existing
Revisions SSR and Vercel Learn routes still process Learn content. The clean Vercel
clinical boundary has not been established by this integration. No deployment occurred.

Local reconstruction acceptance passed: 582 tests + four scripts twice, 85 targeted
Learn tests, TypeScript/build/compiled runtime and 238-path comparison. Ready for review
and separately authorized Task 4E.2. No staging/deployed acceptance is implied.


## Task 4E.2 acceptance additions

- [x] Revisions SSR retains shell auth/preferences/saved IDs while doing no Learn
  generation/retrieval and passing no initial Learn content.
- [x] Both browser Learn pathways use one explicit-origin bearer transport; no
  Vercel relay/fallback, new token storage or auth-policy change.
- [x] Learn-only exact-origin preflight and success/error CORS; cookies cannot
  substitute for bearer authentication.
- [x] Executable transport/coordinator coverage protects canonical keys, errors,
  retry, deduplication, stale responses and cancellation ownership.
- [x] Ten historical manifests remain immutable; unrelated clinical/auth/SQL
  sources remain protected by the additive comparison.
- [ ] Real browser and deployed Next navigation: cloud-browser loopback connection
  was refused; raw HTTP tests do not satisfy this gate.
- [ ] Stage matching frontend/backend origins; validate CSP, ingress, session
  refresh/account changes, report/Becqi preservation and actual provider latency.
- [ ] Retire legacy clients/Vercel Learn and validate remaining PHI/telemetry paths
  under a separate authorized cutover. No deployment is authorized by this task.

Final local command/count evidence is recorded additively in TEST_RESULTS.md and
`test-results.json.task4E2`; these checks do not mark staging gates as completed.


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


## Task 4G.2 resumption acceptance — NOT COMPLETE (2026-10-21)

- Preserved WIP pricing integration and cost mathematics; fixed baseline parity test initialization.
- Added pricing SQL/cancellation/capacity, transport and actual listening HTTP test coverage.
- Added the narrowly scoped pricing fingerprint checker and preserved all seventeen historical manifests.
- Updated the browser destination inventory without weakening AST assertions.
- Root/backend TypeScript, backend/frontend source builds and non-listening test coverage pass.
- Required full offline runs remain failing at the backend stage because this environment denies loopback listeners (`EPERM`). Actual pricing HTTP, copied compiled pricing HTTP and React/browser mutation/lifecycle acceptance are not validated.
- Do not mark this task validated, deploy, merge, retire legacy endpoints or promote a completion commit until every remaining gate passes.


## Task 4G.2 local completion — 2026-10-21

All Task 4G.2 local gates now pass: real pricing HTTP/SQL, rendered React browser lifecycle, copied standalone production distribution, root/backend TypeScript, both builds, destination inventory and fingerprints. Two complete offline runs each pass 1,448 tests plus four assertion scripts with zero failures/skips/TODOs. Operator uncertainty/recovery and remaining real PostgreSQL/Azure ingress/shutdown risks are documented. Task 4G.3 may be separately authorized; it has not begun. No deployment or main merge occurred.


## Task 4G.3 boundary audit — 2026-10-21

Task 4G.3 audit is complete with open findings. Gates A/B/C FAIL for the strict complete data boundary; direct sensitive API routing passes. Gate D retirement inventory/plan PASS; E deployed staging and F HIPAA/private-beta remain NOT VERIFIED. Completed audit does not resolve findings or authorize cutover. Proceed to separately authorized boundary remediation/4G.4; no retirement implemented.

## Task 4G.4A navigation remediation addendum

Acceptance for F001/F002 requires marker-free **new-generated** Learn and developer navigation, HTML, Flight and prefetch, correct direct-backend content/controls, transient owner isolation and unchanged clinical/backend/auth/SQL/pricing bytes. The real production Next/Chrome fixture and additive source guard supply local evidence in [Task 4G.4A](TASK4G4A_NAVIGATION_BOUNDARY.md); the final validation JSON records both complete offline runs and exact commands. Historical manifests/checkers are evaluated unchanged at the original checkpoint, while the new exact navigation delta guards current source.

Legacy bookmarked/manual sensitive URLs are explicitly outside the new-path closure: receipt cannot be undone and remains a 4G.4C gate. Source closure does not authorize deployment/cutover. E6 Vercel/Azure/Supabase/CSP/logging checks, F003–F009, PHI controls and Reporting Signature remain required. No 4G.4B implementation, legacy retirement, deployment or main merge occurred.


## Task 4G.4B local acceptance addendum

F003, F005 and F009 have narrow local behavioral remediations, with separate closure decisions and exact-source test results in [Task 4G.4B](TASK4G4B_SECURITY_HARDENING.md). Acceptance covers canonical source-aware references, preserved Save/Remove and publication identity, marker-free fixed diagnostics, safe legacy mutation uncertainty, readable shutdown responses for all four affected paths, effect-free preflights and no new stopping work. Actual local Chrome/listeners, compiled standalone backend, both full offline runs, builds/types and additive/historical source guards are required and recorded.

This addendum supersedes only the prior open status for these three demonstrated pathways. The original audit verdict and original records remain intact. F001/F002 remain closed only for new-client navigation. F004 (Phase 2), F006 (explicit static-content policy), F007/F008 and stale/legacy URL safeguards (4G.4C), real Azure/Supabase/Vercel integration and HIPAA/private-beta gates remain outstanding. The next retirement task can be separately undertaken; it has not begun and no deployment or main merge is authorized by local acceptance.


## Task 4G.4C Phase 1 readiness acceptance — revised policy

Completion requires **functional, unretired** current Vercel handlers plus protected direct-backend behavior, tested isolated retirement/compatibility models, an exact deployment/credential inventory, staging/cutover/rollback handoff and final local regression evidence. Actual endpoint retirement is explicitly a Phase 2 activation gate, not a Phase 1 completion condition. No blocking gate or new mandatory compatibility request is installed now.

The [readiness report](TASK4G4C_CUTOVER_READINESS.md) and `audit-4g4c/validation.json` record current-handler success, isolated production-Next rejection checks, Chrome workspace/navigation tests, two complete final offline runs and exact source integrity. F006 public generic-education policy is narrowly approved; F004 remains Phase 3, F007/F008 remain open, and deployed E6 is NOT VERIFIED. Source 32-minute clinical budgets versus actual ingress/idle behavior is release-blocking until measured and accepted in Phase 2. Patient PHI/private-beta use needs the separate privacy/compliance/clinical gates. No deployment, production setting/credential change, main merge or Phase 2 execution occurred.
