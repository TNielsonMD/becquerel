# Azure migration baseline

This baseline freezes the existing application before backend extraction. It is not
evidence of an Azure deployment, HIPAA compliance, or clinical validation.

## Source and execution environment

- Source commit: `924640fc13a46c0092fec2da14236f64d2fb2efc`.
- Initial tracked working tree: clean. Pre-existing untracked files, preserved:
  `latency-results/review-6.1-reasoning-lightweight.json` and `.md`.
- Local execution: Node `v24.21.0`, npm `11.19.0`, macOS; production runtime unverified.
- Package manager: npm; `package-lock.json` lockfile version 3. No installation,
  dependency update, lockfile change, branch, commit, or deployment in Task 2.
- Installed versions: Next `16.3.7`; React/React DOM `19.3.0`; TypeScript `5.9.3`;
  OpenAI `6.49.0`; Supabase SSR `0.12.7`; Supabase JS `2.117.2`; tsx `4.23.15`;
  PGlite `0.5.8`. These are installed package metadata, not inferred caret ranges.
- Installed Next requires Node >=20.9.0. The root package does not pin runtime.
- Deployment revision, actual production models/base URL/provider project,
  Supabase region, deployed schema/grants and dashboard telemetry are **unverified**.

## Safe commands

```sh
npm run test:migration
npm run test:offline
npm run baseline:check
npm run typecheck -- --incremental false
```

Task 2 recorded four failing legacy suite commands. Task 2A corrected their stale
test expectations and asynchronous teardown; `test:offline` now succeeds. The
historical failures and maintenance results remain in TEST_RESULTS.md and JSON.
Task 2 recorded explicitly pending bearer requirements. Task 3 activates all
eleven as offline tests; real Supabase verification remains a deployment gate. Detailed commands/counts are in TEST_RESULTS.md and
test-results.json. `--incremental false` avoids changing the existing build cache.

Do not substitute live evaluations, benchmarks, verification or ingestion scripts.
No production build was run: it loads Next environment/build integrations and
Google font fetching, and an offline build guarantee was not established. The
installed Next route-handler and `after()` guides were read before test work.

## Clinical configuration mechanisms (production values unverified)

| Feature | Source and frozen configuration |
|---|---|
| Full Review | `lib/review/service.ts`; `lib/ai/review.ts`; `OPENAI_REVIEW_MODEL` required; default reasoning `low`; one Responses structured call; `store:false`; no streaming |
| Review prompt/schema | `lib/ai/prompts/reviewPrompt.ts`; `lib/ai/schemas/review.ts`; up to 4 Second Looks, Findings/integrity edits, up to 8 impression items, up to 4 lightweight Learn descriptors |
| Impression Only | `lib/impression/service.ts`; `lib/ai/impression.ts`; `OPENAI_IMPRESSION_MODEL` fallback `gpt-6.1-sol`; `OPENAI_IMPRESSION_REASONING` fallback `medium`; separate structured JSON workflow |
| Impression prompt/schema | `lib/ai/prompts/impressionPrompt.ts`, version 1.0.0; `lib/ai/schemas/impression.ts`; strict `impression` and max 2 `material_internal_contradiction` alerts |
| Learn | `lib/learn/service.ts`; `lib/ai/learn.ts`; `OPENAI_LEARN_MODEL` required; reasoning `low`; prompt `lib/ai/prompts/learnPrompt.ts`; schema `lib/ai/schemas/learn.ts` |
| Becqi | `lib/becqi/config.ts`, `prompt.ts`, `context.ts`, `service.ts`, `handler.ts`; model fallback `gpt-6.1-sol`, reasoning fallback `medium`; max output 8000; `store:false`; no tools; NDJSON |
| Becqi bounds | 600000 actual body bytes; question max 12000 chars; max 20 history entries, 24000 chars/entry; server history budget 32000; total conversation budget 160000; oversize current case rejected whole |
| Embeddings | `lib/radiographics/config.ts`, `embedding.ts`; default `text-embedding-3-small`, 1536 dimensions; `RADIOGRAPHICS_EMBEDDING_MODEL` override |
| Second Look | `lib/second-look/*`; applicability/taxonomy/user utility/global coverage/ranking; default `SECOND_LOOK_PHASE1_COVERAGE_TARGET=.5`, clamped 0–1; fail-open unchanged review |
| Rate limiting | `lib/becqi/rate-limit.ts`; defaults 10/min, 100/hour, 500/day; DB-backed one-generation lease, 5-minute crash expiry; overrides `BECQI_RATE_LIMIT_PER_*` |
| Web search | `lib/becqi/search.ts`; effective mode disabled regardless of requested mode until approved provider exists |
| Shared provider | `lib/ai/client.ts`; API key required for real mode; SDK environment overrides for base URL/project/organization may apply; no values inspected |
| Timeouts/retries | Installed shared SDK defaults 10 minutes, 2 retries. Review/Impression/Learn set no per-call deadline/caller abort signal. Becqi overrides timeout 240000ms, retries 0, logging off, and propagates abort |
| Mock mode | `MOCK_AI=true` OR missing API key enables mocks. Missing production configuration does not necessarily fail startup |

Test-only synthetic model names are assigned only inside isolated child processes.
They do not change production configuration or establish deployed model values.

## Fingerprints and intentional updates

`source-fingerprints.json` records SHA-256 for 218 files. Its roots include all
tracked/nonignored files under app, components, lib and supabase plus the lockfile,
Next/TypeScript configuration, proxy and AGENTS.md. This discovers new production
files and detects changes/deletions; it is not a manually curated prompt list.
No `.env` file is read. package.json is excluded because this task adds test scripts;
dependency versions remain protected by the unchanged lockfile.

```sh
node scripts/migration-fingerprints.mjs          # compare, never updates
node scripts/migration-fingerprints.mjs --write  # explicit reviewed rebaseline only
```

Compare before and after every extraction task. Review any fingerprint update in
the same change as the intentional source modification; never regenerate merely to
hide a failing check. This is a review aid, not a tamper-proof authorization system.

## Persistence boundary

| Data | Existing behavior | Executable evidence and limitation |
|---|---|---|
| Report/workspace and accepted edits | React plus user-scoped transient memory; no report-history write in inspected flow | Existing UI/memory helpers and new real Review handler; not browser or DB-wide non-persistence proof |
| Becqi conversation | In-memory transcript; obsolete sessionStorage key removed; case changes retain history | Existing context/session helpers and route snapshot/stream tests; Task 2A corrected the stale mounting source assertion, not browser E2E validation |
| Second Look | Model-derived candidate title/prompt text, generic context, events, exposures, feedback, utility | New real service + reduced REST double; real Phase I SQL in PGlite; not production schema validation |
| Learn | Seed/process memory → durable Supabase → generation; failed persistence retains memory | Existing cache tests, new route cache/concurrency/outage tests; no cross-process deduplication proof |
| Saved resources | User-scoped topics and article metadata; ordinary saves accept bounded free text | New current-handler ownership/dedup tests; not PHI detection |
| Request/model ledger | User-linked timings, outcomes, model/token/cost, session metadata; no request body intended | New real tracking path with wire double and terminal stream tests |
| Developer analytics | Aggregates and detailed user-linked exposures/topics/concept names read server-side | Existing tests plus source inventory; deployed data content unverified |

Generic-key syntax and prompts are not PHI certification. Candidate titles and saved
free text can contaminate persisted prose; profile/developer SSR can read it later.
`lib/privacy/prepare.ts` bounds/decodes input; it does not remove PHI.

## Known frozen operational limitations

- Review trace IDs drive global event uniqueness but are short/random or caller supplied;
  same trace can deduplicate exposure rows while still calling the model again.
- Second Look writes span multiple calls; partial DB writes can precede fail-open.
- Learn pending promises are process-local, not distributed locks.
- Embedding calls do not participate in the normal model-usage recording helper.
- Shared SDK/Second Look errors can log raw details; Becqi suppresses provider logs.
- Next `after()` is not a durable queue; restarts can leave pending usage.
- SSR Learn deep links can generate without the route's usage wrapper.
- Historical documentation describing anonymous/localStorage feedback is stale.

These findings are recorded, not fixed. See MIGRATION_ACCEPTANCE.md for later work.


## Task 3 authentication delta

The server-only bearer adapter is implemented locally; existing clinical routes and
cookie entry points remain in use. See AUTHENTICATION_BOUNDARY.md for architecture,
error contracts, Node launch conditions and offline-vs-deployed evidence.

The original 218-file manifest remains frozen. `baseline:check` intentionally reports
one modified authentication helper and two new authentication files. The separate
`node scripts/migration-auth-fingerprints.mjs` comparison must succeed: it verifies
217 unchanged original files, the reviewed auth extraction and the two new files.
It also checks the historical manifest hash and rejects any unrelated source drift.
No clinical prompt, model, schema, route or database source changed.


## Task 4A standalone foundation

The independent Node backend now exists locally with only GET /health and GET
/auth/me. See NODE_BACKEND_FOUNDATION.md for its commands, artifact, safe contracts,
branch checkout location and outstanding integration gates. Current Next/Vercel
routes and frontend remain unchanged; no clinical operation is mounted on Node.

Task 3's original and authorized-delta comparisons retain their previous results.
Task 4A adds task4a-backend-fingerprints.json and the read-only comparison:

```sh
node scripts/migration-backend-fingerprints.mjs
```

It first checks the historical clinical/auth sources, then verifies ten exact
backend/build/configuration/isolation paths. Neither older manifest was regenerated.
backend/dist is generated and Git-ignored. backend:build uses only already installed
TypeScript/esbuild; it does not invoke Next, install dependencies or load env files.
The backend HTTP child is now included in test:migration and test:offline with a
separate tightly restricted loopback guard; the original guard is unchanged.

## Task 4A.1 active source comparison

Historical manifests remain unchanged. Run
`node scripts/migration-maintenance-fingerprints.mjs` for the current reviewed state:
231 source/configuration paths, exactly eight cancellation changes relative to the
Task 3/4A overlays. Older comparison commands intentionally report later changes.
The additional manifest pins all three historical manifest hashes. See
CHECKOUT_AND_AUTH_MAINTENANCE.md for exact differences and checkout location.

## Task 4B active comparison

Run `node scripts/migration-impression-fingerprints.mjs` for the current state:
234 paths, exactly ten reviewed integration files, all four historical manifests pinned
and unchanged. The Task 4A.1 checker now deliberately reports these ten later changes.
The two modified clinical source files contain optional signal plumbing only; finite
normalization tests reproduce their original hashes. Prompts/config/schema/pricing and
unrelated clinical code remain frozen. See IMPRESSION_BACKEND_INTEGRATION.md.

## Task 4C active comparison

Run `node scripts/migration-review-fingerprints.mjs`: 235 paths, exactly six reviewed
integration files, all five historical manifests preserved. Task 4B's old checker now
correctly lists those six new differences. Optional Review service/model/Phase I
transport additions have finite original-source digest checks. Impression, auth,
prompts, schemas, taxonomy/ranking, pricing and SQL remain unchanged.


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

## Authorized Task 4E.1/4E.1A reconstruction checkpoint

Reconstructed from committed migration SHA `75d6497520a5e2b6356324733d7d19e5db987a47`
in the cloud workspace. Fresh pre-change verification: 496 tests plus four assertion
scripts; Task 4D checker passed 237 source paths. Lost-workspace 557-test reports are
historical, not this run's results. New additive evidence:
`task4e1a-learn-fingerprints.json` and `scripts/migration-learn-fingerprints.mjs`.
All nine prior manifests remain unchanged. Production changes are restricted to ten
Learn/transport files; the eleventh overlay entry is the offline runner. See the Learn
integration/deadline documents and additive test-result record for validation status.

Final reconstructed baseline: 582 tests + four standalone scripts, full offline suite
passed twice with zero failures/skips/TODOs. 85 targeted Learn tests, 212 backend,
372 migration/backend, five selected compiled tests; root/backend TypeScript, build
and 238-path comparison pass. See additive test-results.json evidence.


## Task 4E.2 additive baseline

Fresh source starts at remote `8e63090a2b0f9df81c0f14c264cd6bab0d028231`;
Task 4E.1A's 238-path comparison passed before editing. The new Learn SSR/browser
delta protects 243 paths and preserves all ten earlier manifests. It permits only
eight production Learn-boundary paths and runner/destination-inventory changes.
Use `node scripts/migration-learn-ssr-fingerprints.mjs` for the current baseline;
older checkers intentionally report authorized subsequent changes. See
LEARN_SSR_BOUNDARY.md and TEST_RESULTS.md. No clinical/auth/SQL/model/pricing change.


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


## Task 4G.2 resumption checkpoint (2026-10-21)

Authoritative remote WIP: `b4353f93347e49f40849748bdc99639aa660bf67`, parent/last fully validated checkpoint: `29e8482e176a0c9143f0e9b034218c2a8b2601ea`. Retrieved through GitHub because terminal DNS is unavailable. Source blob, tree and commit identities were verified; full missing history back to the existing local checkout was restored without changing either pre-existing dirty checkout. Task 4G.1 checker passes on the exact archived validated checkpoint (279 paths). New pricing checker passes on 283 paths, fourteen reviewed deltas and seventeen immutable historical manifests. No existing manifest was rewritten. Status remains validation pending because actual loopback listeners are denied.


## Task 4G.2 local completion — 2026-10-21

Actual starting remote/local commit was `2ae52105ec2f7df0b28579f81668a93072419076`; available `96ea08d` has the identical tree, so no recovery cherry-pick/reset was needed. WIP `21d75e71e4f66dd79b5419ca9f1a6af228b5f9db` was pushed before final validation. Current pricing protection covers 284 paths, 17 unchanged historical manifests and 15 explicit reviewed source/tooling paths, including the isolated frontend build's file-URL correction for spaced paths. The prior primary checker independently passes its exact `29e8482` checkpoint (279 paths). Both final full offline runs pass 1,448 tests plus four assertion scripts. Earlier failed records remain historical evidence.


## Task 4G.3 boundary audit — 2026-10-21

Audit baseline: 00344340863f0fac996dcd2ee23b4203abfd51f8. Production behavior, existing tests and runner are unchanged. Existing 284-path pricing checker passes. Audit checkpoint freezes 344 starting runtime/tooling/data/assets, 18 historical fingerprint manifests and nine exact added audit sources. Both full final runs pass 1,507 tests + four scripts. Artifacts: audit-4g3/.
