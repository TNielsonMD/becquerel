> **Task 4E.2 final cloud validation: 661 tests + four assertion scripts pass in
> each of two offline runs; 402 migration and 234 backend tests pass.
> Real-browser/staging gates remain open. Historical records follow unchanged.**

> **Current Task 4E.1/4E.1A reconstruction: 582 passing tests + four standalone scripts,
> full offline suite passed twice; zero failures/skips/TODOs.** Historical records below
> remain unchanged in meaning. See the final reconstruction section and machine-readable
> `test-results.json.task4E1Reconstruction.finalValidation` for this run's evidence.

# Task 2 offline validation results

**Current status after Task 4C.2: 451 passing tests plus four standalone scripts;
zero failures or TODOs.** Earlier Task 2/2A/3 records remain below. Additive `task4A`, `task4A1`, `task4B` and `task4C`
results preserve that history. All evidence is offline; deployed verification is
still required. See AUTHENTICATION_BOUNDARY.md.

Source revision: `924640fc13a46c0092fec2da14236f64d2fb2efc`. Local Node
24.21.0/npm 11.19.0. Results are local synthetic/offline evidence, not deployed
Vercel/Azure or live-model measurements. Machine results: `test-results.json`.

## Execution and isolation

The allowlisted runner executes existing commands in new child environments with
only PATH/HOME/temp/locale plus test NODE_ENV, UTC and mock default. It does not
inherit model/DB credentials, NODE_OPTIONS or dotenv settings, and does not read
`.env.local`. Test doubles set reserved `.invalid` destinations and synthetic keys
only after their fetch/provider stubs are installed; they never invoke real services.

The preload blocks fetch, TCP, TLS and HTTP(S). Swallowed network attempts still
fail the process on exit. tsx's exact parent Unix IPC pipe is the sole local socket
exception. Guard tests verify that caught fetch/TCP/HTTPS attempts still fail. This
is defense in depth, not an OS sandbox against arbitrary child processes/transports.
No live production requests were made. One existing test attempts a late request
after restoring fetch; it was blocked and is a documented baseline isolation failure.

Existing scripts were inspected before execution. PGlite databases are in-memory;
one existing manifest test creates/removes a temporary fixture. Script/result writes
are limited to authorized test/docs files and optional `/tmp` results. No ingestion,
benchmark, live verification, database migration command or model evaluation ran.
No dependency installation occurred.

## Commands and results

```sh
node scripts/migration-offline.mjs existing --results /tmp/becquerel-baseline-before.json
node scripts/migration-offline.mjs all --results /tmp/becquerel-baseline-after.json
npm run test:migration
npm run typecheck -- --incremental false
npm run baseline:check
git diff --check
```

The runner records the expanded command for every suite in the JSON. All test
commands include the guard and tsx; server-only suites also use react-server.
First valid isolated baseline and final rerun have identical existing pass/failure
counts. Four legacy suite commands return nonzero; the runner deliberately does
not whitelist their exit status. N/A means an assertion script has no Node test count.

| Suite / source | Before → after | Tests / pass / fail | Final wall ms | Dependencies | Protection / limits |
|---|---|---|---:|---|---|
| architecture / scripts/test-review-architecture.ts | pass → pass | N/A | 119 | Stubbed SDK, memory | One Review call/parameters, canonical Learn, cache concurrency; no HTTP ingress |
| auth / scripts/test-auth.ts | fail → fail | N/A | 52 | Source/filesystem | Stale typography assertion; later assertions after failure are not executed |
| learn-workspace / scripts/test-learn-workspace.ts | fail → fail | N/A | 51 | Source/filesystem | Stale workspace variable assertion; no browser execution |
| radiopaedia / scripts/test-radiopaedia.ts | pass → pass | N/A | 50 | Normalization/source | Mapping contracts; no deployed permission proof |
| impression / tests/impression/*.test.ts | pass → pass | 7 / 7 / 0 | 89 | Schema/mock/source | Dedicated output/reconciliation limits; no clinical inference evaluation |
| second-look / tests/second-look/*.test.ts | pass → pass | 71 / 71 / 0 | 96 | Helpers/SQL source | Ranking/taxonomy/purge; most SQL checked as text |
| learn-cache / tests/learn-cache/*.test.ts | pass → pass | 2 / 2 / 0 | 140 | Fetch double/memory | Durable cache/fallback; not separate processes |
| becqi / tests/becqi/*.test.ts | fail → fail | 39 / 38 / 1 | 952 | Provider/fetch doubles, PGlite | Context/stream/rates/resources; stale mounted-workspace source assertion |
| member-analytics / tests/member-analytics/*.test.ts | fail → fail | 13 / 12 / 1 | 367 | Helpers/fetch double | Accounting assertions pass; guard creates file-level failure for late I/O |
| developer-console / tests/developer-console/*.test.ts | pass → pass | 8 / 8 / 0 | 102 | Helpers/SQL source | Filter/cost/aggregate contracts; no production DB |
| developer-database / tests/developer-database/*.test.ts | pass → pass | 19 / 19 / 0 | 138 | Repository/mutation doubles | Pagination/permissions/stale mutations; no Azure origin |
| radiographics / tests/radiographics/*.test.ts | pass → pass | 28 / 28 / 0 | 238 | Local fixtures, filesystem | Public corpus utilities; no ingestion |
| ui / tests/ui/*.test.tsx | pass → pass | 22 / 22 / 0 | 235 | Helpers/server render/source | Editing/reveal/Markdown/memory; not browser E2E |
| migration / tests/migration/*.test.ts | new, pass | 50 / 39 / 0; **11 TODO** | 1157 | Current handlers, synthetic I/O, PGlite, AST | New contracts; future bearer scenarios explicitly unverified |

Node legacy totals: 209 reported cases, 207 passed, 2 failed. This includes the
analytics file-level guard failure; four additional assertion scripts are listed
separately. All newly executable cases pass; 11 future cases remain pending, not
passed or silently skipped. Timings describe test harness runtime, never product
latency. Later focused migration reruns can differ slightly in wall time.

## Existing failures (unchanged; no production fixes)

1. **Auth source assertion:** expects `--becquerel-supporting-text: 12.5px`;
   `app/globals.css:75` uses 14px. This is an existing expectation mismatch, not
   evidence that identity verification fails. The script stops there.
2. **Learn workspace source assertion:** expects an `activeTab === "revisions"`
   branch before ReportEditor; current source uses `workspaceTab`. Existing mismatch.
3. **Becqi mounted session source assertion:** expects hidden to reference activeTab;
   `components/BecquerelApp.tsx:430` uses workspaceTab. Actual browser navigation
   persistence remains staging validation; a stale regex is not proof it is broken.
4. **Analytics test isolation:** the existing post-response scheduling test returns
   with deferred work and restores global fetch. A subsequent I/O attempt reaches
   the guard. Its assertions pass but the process fails on exit. No real request
   leaves the process. The guard remains strict; neither test nor app was changed.

An initial guard setup also treated tsx's local parent pipe as network. It was
corrected in test infrastructure and baseline runs were repeated; those setup-only
results are not counted as application failures.

## New coverage

| File | Evidence |
|---|---|
| primary-routes.test.ts | Actual Review/Impression/Learn exports, actual membership checks, model requests/prompts, output/error/cache contracts, Second Look writes/fail-open/dedup and usage, cache concurrency/outages |
| becqi-streaming.test.ts | Actual Becqi export/service, gated incremental parser/UTF-8, completed/incomplete usage, abort/cancel/lease release, safe errors/rates, resource limit and case snapshot |
| auxiliary-routes.test.ts | Saved owner isolation/dedup, canonical saves vs free text, feedback verified actor, interaction ownership, mapping/developer gates, origin restriction, search embeddings |
| feedback-database.test.ts | Actual Phase I SQL with synthetic prerequisites: feedback owner, duplicate events/exposures, utility state, own-row RLS, anon/member RPC denial |
| deep-link.test.ts | Actual RevisionsPage initial props, preferences/mode gates, model generation without route tracking; component/redirect are doubles |
| boundary-guard.test.ts | AST inventory/new-call detection, duplicate sites, comments excluded, fingerprints and guard self-tests |
| future-bearer.test.ts | 11 TODO requirements; no cryptographic/token-verifier implementation |

PGlite is not Supabase: this test emulates prerequisite roles/auth.uid/table grants
and executes the original migration unchanged. REST doubles test application query
construction, not database policies. Existing Becqi PGlite coverage additionally
protects rate windows, concurrency leases, expiry and console accounting.

## Static checks, exclusions and remaining uncertainty

- Typecheck passed before new TS files and after the final type fix. No incremental
  cache update. Test-only Node ProcessEnv typing was corrected; app code unchanged.
- 218 production/configuration SHA-256 fingerprints match. Prompts, schemas, auth,
  handlers, database migrations, ranking, caching and UI remain unchanged.
- Dependency sections/lockfile unchanged; package.json adds three test scripts only.
- Diff whitespace checks pass. Pre-existing benchmark files remain untouched.
- Production build: **not run**, because safe offline behavior was not guaranteed.
- Live tests/benchmarks/production Auth/Supabase/OpenAI/Azure: **not run** by scope.
- No deployed CORS/HTTP negotiation/SSR/RSC/browser lifecycle/proxy buffering,
  process restart, real token signatures, full Supabase schema/grants or clinical
  quality claims. See API_CONTRACTS.md and MIGRATION_ACCEPTANCE.md.

Development of the bearer adapter can proceed with these limitations explicitly
accepted. Do not use this report to approve production cutover or label all legacy
tests green.

## Task 2A — Legacy test maintenance and offline stabilization

Source commit remains `924640fc13a46c0092fec2da14236f64d2fb2efc`. At entry,
package.json and all untracked Task 2 documentation/scripts/tests were already
present, together with the two lightweight benchmark files. Those unrelated files
were preserved; no branch, commit, dependency install, production edit or deployment.
The baseline check matched 218 fingerprints before and after maintenance; neither
the fingerprint manifest nor the offline runner/preload was edited.

### Root causes and surgical corrections

| Failure | Verified cause / evidence | Test correction |
|---|---|---|
| Authentication typography | scripts/test-auth.ts expected supporting text 12.5px; app/globals.css:75 defines 14px. Commit 924640f explicitly changed 12.5 to 14; docs/ui-ux-implementation-log.md:65–68 records supporting/teaching readability floors | Update exact expectation to 14px. Keep clinical typography, auth, preference, RLS and all other assertions |
| Learn workspace | Commit 924640f introduced effective workspaceTab from full mode + learnEnabled + activeTab. It changed hidden Revisions and conditional Learn rendering to use workspaceTab, preserving selected state while preventing disabled Learn visibility | Check the effective-tab gate, hidden Revisions/ReportEditor, LearnPane and return-to-report action; no application edits |
| Becqi mounting | Same UI refactor changed the hidden wrapper expression. RevisionsRightColumn remains inside the hidden wrapper; BecqiPanel is rendered without case-dependent key and its lifecycle reset effect depends on userId, not case changes | Update hidden-wrapper identifier, retain existing lifecycle/storage/context assertions and add no-remount-key checks |
| Deferred analytics | lib/member-analytics/tracking.ts:22–27 starts an unawaited initial insert; :34–59 schedules persistence that awaits it. The old test discarded the callback and restored fetch immediately after the clinical response. Supabase resolveFetch reads global fetch when invoked (SDK src/lib/fetch.ts:13–17), after asynchronous token lookup (:82–84), so initial work could hit the restored guard before even reaching the old stall mock | Replace never-settling fetch/200ms race with explicit start/release promises. Exercise real trackRequest for HTTP200 and400, execute/await its callback, verify all writes/usage, and drain before restoring globals |

The analytics fault was test lifecycle ownership, not evidence of a production
scheduler defect. The new test explicitly observes a pending initial insert while
the clinical response has returned, then runs scheduled persistence and releases
the insert. It verifies pending → success/failed request accounting, synthetic
user/request IDs, model attempts, token subsets, pricing and usage cost. Exactly
four mock requests complete: initial insert, final update, pricing read, usage insert.

The test's finally block releases the gate and awaits the operation and every queued
or already-running persistence task even after assertions fail. Queue length and
in-flight count must both be zero before restoring fetch/environment/console.
There are no sleep/microtask-flush workarounds. The three-second test timeout only
detects a deadlock; it is not used for synchronization. A small local drain-rejection
test confirms callback errors propagate rather than disappear. Production fail-open
logs are captured and asserted empty so incorrect mock requests cannot pass silently.

### Exact changed files

- scripts/test-auth.ts — verified typography expectation.
- scripts/test-learn-workspace.ts — effective-tab/navigation invariants.
- tests/becqi/session.test.ts — updated mounting expectation and no-remount keys.
- tests/member-analytics/tracking.test.ts — deterministic scheduler lifecycle,
  successful/failed accounting and drain rejection protection.
- docs/azure-migration/BASELINE.md — current test status; original source baseline retained.
- docs/azure-migration/TEST_RESULTS.md — historical results plus this maintenance record.
- docs/azure-migration/test-results.json — additive task2A evidence; original fields retained.

### Targeted commands and repeatability

Targeted subprocesses use the same environment allowlist as the offline runner
(test NODE_ENV/MOCK_AI, UTC, PATH/HOME/temp/locale only). No inherited service
credentials, NODE_OPTIONS or dotenv loading. Exact invocations:

```sh
node --import ./tests/migration/helpers/offline-preload.mjs --import tsx scripts/test-auth.ts
node --import ./tests/migration/helpers/offline-preload.mjs --import tsx scripts/test-learn-workspace.ts
node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test tests/becqi/session.test.ts
node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test tests/member-analytics/tracking.test.ts
npm run test:migration
npm run test:offline -- --results /tmp/task2a-offline-1.json
npm run test:offline -- --results /tmp/task2a-offline-2.json
npm run typecheck -- --incremental false
npm run baseline:check
git diff --check
```

| Validation | Passed | Failed | TODO / skipped | Exit |
|---|---:|---:|---|---:|
| Targeted auth script, twice | Assertion script (no Node count) | 0 | 0 / 0 | 0 |
| Targeted Learn workspace script, twice | Assertion script (no Node count) | 0 | 0 / 0 | 0 |
| Targeted Becqi session file, twice | 6 | 0 | 0 / 0 | 0 |
| Targeted analytics tracking file, twice | 4 | 0 | 0 / 0 | 0 |
| Migration suite | 39 | 0 | 11 / 0 | 0 |
| Full offline run 1 | 249 + 4 assertion scripts | 0 | 11 / 0 | 0 |
| Full offline run 2 | 249 + 4 assertion scripts | 0 | 11 / 0 | 0 |
| Typecheck / whitespace | Checks pass | 0 | N/A | 0 |
| Production/configuration fingerprints | 218 match | 0 | N/A | 0 |

Both full runs have 260 Node-reported cases: 249 executable passes plus 11 future
bearer TODOs. Legacy Node tests now report 210 passes; the extra accounting cases
replace the old leaking test, and the artificial file-level guard failure vanishes.
All 14 suite commands succeed. JSON retains expanded commands, per-suite counts,
durations and repeat results. These timings measure tests, not application latency.

### Isolation, remaining risks and readiness

The runner and network preload are byte-for-byte unchanged. Migration guard tests
still intentionally attempt and block fetch/TCP/HTTPS in child-process negative
controls, including caught exceptions. No unintended request, blocked late analytics
attempt, unhandled rejection or hanging process occurred in the successful runs.
No outbound destination was allowlisted to fix analytics. The mock only serves the
reserved synthetic analytics origin and rejects unexpected operations.

UI checks remain targeted source contracts, not a browser mount/navigation test.
Actual browser lifecycle, deployed Next after(), durable crash recovery, production
Supabase and bearer signatures remain outside this maintenance task. No new
production defect was established. Existing architectural risks in the Task 2
baseline remain; they were not addressed here.

npm emits a nonfatal inherited `Unknown env config "http-proxy"` warning in this
environment. No npm/user environment configuration was changed to suppress it.

Ready for Task 3 — Azure-Compatible Bearer-Token Authentication Boundary. The clean
offline suite removes the legacy test blockers; it does not authorize or establish
production migration readiness. All 11 future bearer scenarios remain pending.


## Task 3 — bearer boundary implementation

Baseline on entry: commit `924640fc13a46c0092fec2da14236f64d2fb2efc`,
249 passing tests plus four standalone scripts, 11 TODOs, and all 218 original
fingerprints matching. Existing uncommitted Task 2/2A work and both untracked
benchmark artifacts were preserved. No commit, install, deployment or real service
call was performed.

### Changes

Production scope is exactly three authentication files:

- Added `lib/auth/authorization-policy.ts`: unchanged extracted membership,
  provisioning, defaults, error class and types.
- Modified `lib/auth/authorized-user.ts`: re-exports shared policy; existing cookie
  resolution and error responses remain unchanged.
- Added `lib/auth/bearer-user.ts`: bounded header parser, installed SDK verification,
  request-scoped context, reused independent permission helpers, safe errors and
  preparatory privilege/ownership guards.

Test and evidence changes:

- `tests/migration/future-bearer.test.ts`: eleven original requirements activated;
  eight additional defensive/parity/wire/portability/lifecycle cases (19 total).
- `tests/impression/impression.test.ts`: one preference source assertion follows
  the unchanged default into authorization-policy.ts; no assertion was removed.
- `tests/migration/boundary-guard.test.ts`: uses explicit Task 3 source delta and
  adds negative comparisons for unrelated/changed/deleted/new sources.
- `scripts/migration-auth-fingerprints.mjs` and
  `docs/azure-migration/task3-auth-fingerprints.json`: compare reviewed auth delta
  while preserving and verifying the original manifest.
- Documentation: AUTHENTICATION_BOUNDARY.md, BASELINE.md, API_CONTRACTS.md,
  MIGRATION_ACCEPTANCE.md, TEST_RESULTS.md and additive test-results.json task3.

### Validation

| Command | Pass | Fail | TODO/skip | Exit |
|---|---:|---:|---:|---:|
| `node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test tests/migration/future-bearer.test.ts` (sanitized environment) | 19 | 0 | 0 | 0 |
| `npm run test:migration -- --results /tmp/becquerel-task3-migration-final.json` | 59 | 0 | 0 | 0 |
| `npm run test:offline -- --results /tmp/becquerel-task3-offline-final1.json` | 269 + 4 scripts | 0 | 0 | 0 |
| `npm run test:offline -- --results /tmp/becquerel-task3-offline-final2.json` | 269 + 4 scripts | 0 | 0 | 0 |
| `npm run typecheck -- --incremental false` | n/a | 0 | n/a | 0 |
| `npm run baseline:check` before implementation | 218 hashes match | 0 | n/a | 0 |
| `npm run baseline:check` after implementation | 217 original unchanged | 3 intentional auth paths differ | n/a | 1 expected |
| `node scripts/migration-auth-fingerprints.mjs` | all 220 current source paths accounted for | 0 | n/a | 0 |
| `git diff --check` | clean | 0 | n/a | 0 |

Exact full child commands/counts are retained in additive machine results. Four
legacy scripts have no Node test counters, so they are counted separately. Existing
39 migration tests remain passing; 19 bearer tests plus one source-comparison test
produce 59 migration tests. All eleven previous TODOs are executable; zero are
reported as deployed security validation.

Both final full runs exited normally without unexpected network calls, unhandled
rejections or dangling asynchronous work. The unchanged offline preload and runner
continue blocking unexpected network traffic; intentional guard-negative subprocess
checks still fail closed as expected. Existing cookie route, ownership/PGlite,
clinical stream/accounting and independent permission suites remain passing.

### Development failures resolved transparently

The first focused run exposed two test-construction errors (a deliberately asserted
token differed on a repeated call, and a child script's escaped regex was malformed).
They were corrected without changing authorization policy. TypeScript also caught
missing SDK AuthApiError constructor arguments and a missing JS module declaration;
tests now use supported constructor arguments and the established Node require
mechanism for the test-only comparison utility.

More materially, a deliberately throwing permission double exposed unfinished
sibling work in the new boundary's initial parallel permission lookups. The offline
guard blocked four late attempts. New production bearer code now awaits each lookup
sequentially; an explicit deferred lifecycle test protects completion/failure
ordering. No exception was suppressed or network guard relaxed.

The first full run subsequently failed one old source assertion because defaults
had moved to the shared module. Only that source path was updated; its assertion
and all related production behavior remain intact. The final full runs above were
performed after these corrections, not counted from that failed run.

### Integrity and limitations

The original source-fingerprints.json was not regenerated. One original file
(authorized-user.ts) changed by extracting shared policy, and two authentication
files were added; 217 original files are byte-identical. Prompts, models, schemas,
clinical services/routes, frontend, OAuth, proxy, Supabase helpers/migrations,
analytics, infrastructure and dependencies remain unchanged. The historical check
continues reporting expected drift; the separate exact overlay comparison enforces
all current sources and the untouched historical manifest.

No live Auth cryptography, wrong-project rejection, production database, deployed
revocation, OAuth browser journey, compiled server or Azure validation occurred.
Offline denial tests demonstrate reactions to controlled verifier responses, not
Supabase cryptographic guarantees. The caller-ID case verifies no override; HTTP
400 strict-body handling remains downstream. The activity-owner case protects the
new reusable guard; future endpoints must load trusted resource ownership.
See AUTHENTICATION_BOUNDARY.md for Node server-only conditions, duplicate raw-header
handling, project-origin alignment, error mapping and mandatory staging gates.

Ready for a narrow Task 4 independent Node entry/build and nonclinical authenticated
endpoint. Existing Vercel routes still use cookies; frontend traffic is unchanged.


## Task 4A — standalone Node backend foundation

### Entry state and scope

Based on remote migration commit `e3bdc4a8761df3c6dc452ce1abc9940c65f309ab`,
branch codex/azure-migration-auth-boundary. Original local checkout still had its
read-only Git metadata and prior Task 2/3 changes on local main. A separate writable
checkout now lives in migration-checkout/ under that project. It matches the saved
migration commit and was clean before Task 4A work. No new commit, push, merge or
deployment occurred. Both unrelated benchmark artifacts remain in the original
checkout; original source files were not overwritten.

Original baseline check before work: expected exit 1 for the three Task 3 auth
paths. Task 3 reviewed-delta check before work: exit 0, 217 original files unchanged,
one reviewed extraction and two new auth files. Task 4A makes no further change to
any file under lib, app, components or supabase, or to proxy, Next config, root
TypeScript config, lockfile or either historical manifest.

### Implementation and changed-file classification

Production backend additions (six): backend/src/app.ts, backend/src/http.ts,
backend/src/lifecycle.ts, backend/src/server.ts, backend/build.mjs and
backend/tsconfig.json. Built-in HTTP supports only GET /health and GET /auth/me;
actual Task 3 bearer composition, duplicate raw-header rejection, minimal identity,
safe errors, bounded connection/auth lifecycle and idempotent shutdown.

Existing configuration changes: package.json adds four backend commands only;
.gitignore excludes backend/dist. Dependency ranges and lockfile are unchanged.

Test-only changes: scripts/migration-offline.mjs adds a separate backend child/mode,
tests/migration/backend.test.ts adds 21 source/compiled HTTP/lifecycle tests,
tests/migration/backend/raw-http.ts provides bounded raw HTTP transport,
tests/migration/backend/compiled-fixture.cjs is an explicit isolated composition,
and tests/migration/backend/loopback-preload.mjs permits only registered loopback
TCP ports while retaining original network denial. The original offline-preload.mjs
is byte-identical. boundary-guard.test.ts adds one Task 4A drift-rejection test.
scripts/migration-backend-fingerprints.mjs chains historical checks with the new exact
backend/configuration/isolation manifest. All other existing test assertions remain.

Documentation: NODE_BACKEND_FOUNDATION.md and task4a-backend-fingerprints.json are
new; BASELINE.md, AUTHENTICATION_BOUNDARY.md, API_CONTRACTS.md,
MIGRATION_ACCEPTANCE.md, TEST_RESULTS.md and additive test-results.json are updated.

### Final validation

| Command | Pass | Fail | TODO/skip | Exit |
|---|---:|---:|---:|---:|
| `npm run backend:build` | backend tsc + compiled artifact | 0 | n/a | 0 |
| `npm run test:backend -- --results /tmp/task4a-backend-final.json` | 21 | 0 | 0 | 0 |
| `env -i PATH="$PATH" HOME="$HOME" TMPDIR="$TMPDIR" NODE_ENV=test node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test tests/migration/future-bearer.test.ts` | 19 | 0 | 0 | 0 |
| `npm run test:migration -- --results /tmp/task4a-migration-final.json` | 81 (60 migration + 21 HTTP) | 0 | 0 | 0 |
| `npm run test:offline -- --results /tmp/task4a-offline-final1.json` | 291 + 4 standalone scripts | 0 | 0 | 0 |
| `npm run test:offline -- --results /tmp/task4a-offline-final2.json` | 291 + 4 standalone scripts | 0 | 0 | 0 |
| `npm run typecheck -- --incremental false` | root TypeScript | 0 | n/a | 0 |
| `npm run baseline:check` | expected Task 3 auth-only diff | n/a | n/a | 1 expected |
| `node scripts/migration-auth-fingerprints.mjs` | historical clinical/auth sources | 0 | n/a | 0 |
| `node scripts/migration-backend-fingerprints.mjs` | historical checks + 10 Task 4A hashes | 0 | n/a | 0 |
| `git diff --check` | clean | 0 | n/a | 0 |

Counts: all 269 previous passing tests retained; one fingerprint mutation test and
21 backend tests added, totaling 291. Four standalone legacy scripts still have no
Node counters and are counted separately. All eleven original bearer requirements
remain executable within 19 bearer tests. Fifteen suite commands in test:offline.
No TODOs or skips are used to conceal a missing local guarantee.

Both full runs exited normally without unexpected outbound traffic, unhandled
rejections or dangling test tasks. Deliberate guard-negative subprocesses continued
failing closed for fetch/HTTPS, unregistered loopback and external TCP. Actual HTTP
requests use registered ephemeral 127.0.0.1 ports; no production services were used.

### Compiled artifact evidence

Node v24.21.0/npm 11.19.0; already installed esbuild 0.28.2 and TypeScript 5.9.3.
No installation. backend/dist has server.cjs, backend.cjs, package/build metadata
and the real server-only package. SDK dependencies are bundled. No Next, React,
OpenAI, frontend or test fixture inputs are allowed in the build.

The compiled test builds twice in sanitized environments and compares server.cjs
hashes. It copies dist outside the source repository and executes the real CLI and
an explicit test-only programmatic composition without tsx, Next or credentials.
Both SIGTERM and SIGINT smoke passes exercise health, missing credentials, default
missing-auth-config denial, controlled successful identity and clean process exit.
Startup command is `node --conditions=react-server server.cjs` from copied dist;
the condition is deliberate, documented and required by the unmodified marker.
Invalid PORT fails safely; removing the server condition is expected to fail.
Generated files are Git-ignored and not staged.

### Development issues corrected

The first backend source test used top-level await, which the current tsx CommonJS
execution mode rejected. The guard is now imported asynchronously inside its test
setup. TypeScript then exposed deliberately invalid successful-looking identity
fixtures and Next's stricter ProcessEnv typing. Those fixtures are explicitly typed
as malformed test inputs, and child environments now state NODE_ENV. No production
authentication behavior was changed to accommodate them.

Lifecycle coverage was expanded before final runs to protect startup/shutdown races,
idle keep-alive close, slow incomplete header timeouts, disconnected clients and a
pending verifier across forced shutdown. Every gate is released and observed before
mock restoration. No arbitrary sleeps or permissive exception handlers were added.

### Remaining gates

Underlying Task 3 Supabase operations do not accept abort signals. A closed/expired
response stops waiting while authorization remains tracked for bounded drain; it
may still provision before completion. Forced CLI shutdown exits 1, rather than
claiming cancellation or durable analytics completion. No post-response analytics
replacement, clinical route, NDJSON transport, CORS, Azure ingress/TLS/timeout policy,
readiness probe or real Supabase cryptographic/revocation verification is implemented.

The Node 24 build is validated on local macOS, not Azure/Linux. Future deployment
must supply reviewed runtime secrets, PORT/HOST and ingress/startup configuration.
Clinical integration must revisit socket inactivity and route-specific provider
cancellation/deadlines. Ready for a narrowly scoped Impression Only JSON adapter,
followed by Full Review/Second Look parity; Task 4B is not implemented.

The original checkout also passed `npm run typecheck -- --incremental false` after
the separate branch checkout was created; its source fingerprint comparison still
passes. No original application/configuration file was changed by that check.

## Task 4A.1 — checkout and cancellation maintenance

All earlier Task 4A results and limitations above are historical. The timeout limitation
is now reduced by request-local cancellation through real SDK transports/query retry
waits and policy checkpoints. Already-dispatched writes may commit; noncooperative
work is tracked until completion and forced CLI shutdown remains bounded.

The original metadata restriction is session filesystem policy. The authoritative
standalone clone is now `.migration-checkout`, renamed after proving 262 nested files
were contaminating the outer TypeScript compilation. Branch/HEAD/status and 396 hashes
were preserved; original working changes and unrelated benchmarks remain untouched.

## Validation and fingerprints

Node v24.21.0; no live credentials, clinical content, provider/database requests or
Azure resources used. Actual HTTP tests permit only registered ephemeral loopback
ports in their isolated child; original legacy/migration network blocking is unchanged.
Explicit negative tests continue rejecting unexpected fetch/HTTPS/TCP destinations.

| Command | Result |
|---|---|
| npm run backend:build | pass; backend tsc and compiled artifact |
| npm run test:backend -- --results /tmp/task4a1-backend-final.json | 28 pass, zero fail/skip/TODO |
| npm run test:migration -- --results /tmp/task4a1-migration-final.json | 74 migration + 28 backend pass |
| npm run test:offline -- --results /tmp/task4a1-offline-final1.json | 312 pass + four scripts; exit 0 |
| npm run test:offline -- --results /tmp/task4a1-offline-final2.json | 312 pass + four scripts; exit 0 |
| npm run typecheck -- --incremental false | pass in authoritative and original checkout |
| ./node_modules/.bin/tsc -p backend/tsconfig.json | pass |
| node scripts/migration-maintenance-fingerprints.mjs | 231 paths match; historical manifests preserved |
| git diff --check | pass |

The compiled smoke is executable within test:backend: build twice, compare hashes,
copy dist outside this repository and run real Node CLI plus controlled composition
without Next/tsx/credentials; both SIGINT/SIGTERM and auth/health contracts run.

Historical comparison commands are also run without changing their meaning:
npm run baseline:check exits 1 for exactly seven paths (the original Task 3 cookie
wrapper, current policy/bearer/admin/permission files, and new cancellation helper).
The Task 3 auth checker exits 1 for six cancellation-related lib paths; Task 4A's
checker exits 1 at that same historical gate. Its backend snapshot additionally has
two reviewed changes, app.ts/lifecycle.ts. The new overlay accounts for exactly these
eight current changes. All three historical manifests are byte-identical. No baseline
was regenerated to hide changes. The 218 original entries remain historical evidence;
214 are still byte-identical, with four existing covered authentication/permission
paths intentionally changed across Task 3 and 4A.1. New files are separately listed.

The backend foundation is ready for a separately authorized Impression Only adapter
phase. No clinical endpoint has been mounted, no frontend redirected, and Task 4B has
not begun. Clinical provider cancellation, request-body limits, accounting/drain parity
and deterministic old/new JSON contracts remain required in that future task.

Exact file-level changes, root cause, tests and remaining SDK limitations are recorded
in CHECKOUT_AND_AUTH_MAINTENANCE.md. Additive machine record: test-results.json.task4A1.
The final authorized checkpoint includes Task 4A and 4A.1 only; no main merge or deployment.

## Task 4B — standalone Impression Only

All prior records remain historical. Final results: 352 passing tests plus four
standalone scripts, twice; 75 migration + 67 backend = 142 in test:migration.
The seven existing Impression tests also passed independently. Zero failures/skips/TODOs.
All 312 prior tests retained; 38 new clinical tests, one compiled-SDK abort test and one
fingerprint mutation test added. Root/backend TypeScript, backend build, copied compiled
HTTP smoke and diff whitespace pass. Active checker: migration-impression-fingerprints.mjs
(234 paths); all four historical manifests untouched. Old checks deliberately report
later approved changes. Task 4B was validated locally before the user authorized its migration-branch
checkpoint; no deployment or redirect.

See IMPRESSION_BACKEND_INTEGRATION.md for exact commands, legacy/new contracts,
file inventory, development failures resolved, numeric synthetic timing and limitations.
Machine results are additive at test-results.json.task4B.

## Task 4C — standalone Full Review and Second Look

All previous results remain historical. Final: 410 tests plus four standalone scripts,
twice; zero failures/skips/TODOs. Backend 124; migration 76 + 124 = 200. Targeted existing
Second Look: 71; existing handler/SQL: 15; Review architecture script passed. Root/backend
TypeScript, backend build, copied compiled SDK/clinical/database smoke and diff check pass.
All 352 previous tests retained; 56 new Review tests, one additional compiled abort case
and one new fingerprint mutation test added. Seventeen success and eleven partial-failure
parity cases compare clinical output, parameters, linked DB state and accounting.

Current checker: migration-review-fingerprints.mjs (235 paths); all five historical
manifests intact. Older commands intentionally report subsequent approved changes.
Exact results, commands, file scope, timing and known limitations are in
FULL_REVIEW_BACKEND_INTEGRATION.md and additive test-results.json.task4C.
Validation preceded the user-authorized Task 4C commit/push. No merge, production
change or Task 4D optimization occurred.


## Task 4C.1 — operation identity maintenance

All prior Task 4C records remain historical evidence. Task 4C.1 begins from clean,
remote-matched 3033c4adb12ee382b059191cc497b1cbfb1f3927. Final results: 128 backend,
84 migration-only (212 combined), 422 offline tests plus four assertion scripts;
full offline suite passed twice, zero failures/skips/TODOs. Targeted actual SQL/generator/
feedback suites: 8 passing. Root/backend TypeScript, backend build, compiled HTTP smoke
and disconnect cases, 236-path additive fingerprint comparison and diff whitespace pass.

New UUIDv4 generation and user-scoped operation resolution preserve historical event/
feedback links and both clinical paths. Six historical manifests remain byte-identical.
See OPERATION_IDENTITY_HARDENING.md for every changed file, root cause, deployment order,
rollback strategy, validation commands and honest PGlite concurrency limits. New additive
machine-readable evidence: test-results.json.task4C1. No commit/push or live migration.


## Task 4C.2 — Second Look transaction integrity

Historical Task 4C.1 results remain unchanged. From clean dd2c05e, the user-linked
Second Look persistence path now calls one service-role-only invoker RPC that reuses
the original user/operation resolver inside the transaction. Event, selected exposure
batch and utility seen writes commit together; global catalogs/accounting remain separate.
Ownership/privilege errors fail closed, while eligible database failures preserve the
clinical fallback. Neither model calls nor ranking moved into SQL.

Final validation: 27 targeted actual SQL/identity/feedback tests; 136 backend tests;
105 migration-only tests (241 combined); 451 offline tests plus four scripts in EACH of
two full runs; zero failures, skips or TODOs. Root/backend TypeScript, backend build,
three separately targeted compiled artifact/SDK abort tests, diff whitespace, and the
237-source additive fingerprint check pass. All seven historical manifests are intact.
Actual commit/lost-receipt/retry and two fresh guarded Node-process retries are tested.

The independent multi-connection PostgreSQL/pg_cancel_backend script is prepared but
NOT RUN because psql/postgres are unavailable. PGlite serializes SQL connections; that
staging gate remains explicit. See SECOND_LOOK_TRANSACTION_INTEGRITY.md for the complete
write map, all changed files, commands, performance qualifications, deployment order,
rollback and remaining limitations. Machine evidence: test-results.json.task4C2.
No commit, push, migration application, Azure change, deployment or Task 4D work.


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

### Task 4D final validation commands

| Command | Passed | Failed | Skipped / TODO | Exit |
|---|---:|---:|---:|---:|
| `npm run test:backend` | 137 | 0 | 0 / 0 | 0 |
| `npm run test:migration` | 286 (149 migration + 137 backend) | 0 | 0 / 0 | 0 |
| `npm run test:offline -- --results /tmp/task4d-offline-1.json` | 496 + four scripts | 0 | 0 / 0 | 0 |
| `npm run test:offline -- --results /tmp/task4d-offline-2.json` | 496 + four scripts | 0 | 0 / 0 | 0 |
| Targeted auth command below | 75 | 0 | 0 / 0 | 0 |
| Targeted compiled command below | 4 | 0 | 0 / 0 | 0 |
| `npm run typecheck -- --incremental false` | Static check | 0 | — | 0 |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json` | Static check | 0 | — | 0 |
| `npm run backend:build` | Independent Node artifact | 0 | — | 0 |
| `node scripts/migration-auth-performance-fingerprints.mjs` | 237 paths, 8 historical manifests | 0 | — | 0 |
| `npm run baseline:check` | Historical comparison | Expected approved drift | — | 1 |
| `node scripts/migration-transaction-fingerprints.mjs` | Previous Task 4C.2 comparison | Exactly the two approved auth paths | — | 1 |
| `git diff --check` | Whitespace | 0 | — | 0 |

```sh
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test tests/migration/future-bearer.test.ts tests/migration/auth-performance.test.ts tests/migration/jwt-verification.test.ts tests/migration/auth-cancellation.test.ts
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test MOCK_AI=true TZ=UTC node --conditions=react-server --import ./tests/migration/backend/loopback-preload.mjs --import tsx --test --test-name-pattern='[Cc]ompiled' tests/migration/backend.test.ts
```

The 19 existing Task 3 tests remain passing, preserving all eleven originally pending
requirements. New net executable coverage: 45 tests (44 migration, one backend). No
staging-only cryptographic/session guarantees were falsely converted into passing offline
assertions. Existing actual PGlite transaction/ownership/feedback tests, taxonomy/ranking,
Full Review/Impression parity and cancellation/accounting suites remain green. Real
multi-connection PostgreSQL and real Supabase signing/revocation/latency remain staging
gates. The network guard remains unchanged and its deliberate negative probes pass.


## Task 4D.1 — checkpoint security verification

Revalidated the unchanged Task 4D implementation from parent
`0a87e552a9e8aed6bf9200f857c7be84dd8d7faf`. Production still calls explicit
getUser(token); all getClaims references outside the SDK are confined to JWT tests,
assessment tooling and documentation. No automatic/flag-based activation or claim-derived
production identity was found. Mandatory future activation gates are now explicit in
AUTH_PERFORMANCE_OPTIMIZATION.md and MIGRATION_ACCEPTANCE.md, including separate approval,
staging claim/session/email checks, live latency measurement and tested getUser rollback.
No further production optimization, clinical, schema, dependency or infrastructure changes.

Fresh Task 4D.1 validation: test:backend 137; test:migration 286 (149 migration plus 137
backend); full test:offline 496 tests plus four scripts in EACH of two runs; targeted
auth 75; separately targeted compiled authentication/clinical HTTP tests 4. All pass,
zero failures/skips/TODOs. Root TypeScript (--incremental false), backend TypeScript
(tsc -p backend/tsconfig.json), explicit backend:build, 237-source/eight-manifest additive
checker and git diff --check pass. The offline runner/guard remain unchanged.

Git CLI remote authentication failed because osxkeychain was unavailable in this session.
The existing authenticated GitHub connection independently confirmed the migration head at
the parent above. Publication uses Git data APIs with exact tree/object verification and
non-forced compare-and-swap branch update. Final commit/remote equality is reported after
publication; this validation record does not pre-claim a successful push. No deployment
commands are executed; external automatic deployment behavior has not been verified.

## Task 4E.1 + 4E.1A authorized reconstruction — initial checkpoint

Starting SHA `75d6497520a5e2b6356324733d7d19e5db987a47`, Node v24.19.0/npm 11.9.0,
Linux cloud workspace. Exact locked dependencies installed without lifecycle scripts;
package.json/package-lock.json unchanged. No production environment files or credentials.
Fresh baseline: `npm run test:offline -- --results /tmp/becquerel-before.json`:
496 passed + four standalone scripts, zero failures/skips/TODOs. Initial reconstructed
`npm run test:backend`: 208 passed; targeted lifecycle/auth/source guards: 39 passed.
Compiled Learn synthetic HTTP test passed, including independent HTTP/shared timeouts
and late usage. Backend TypeScript and build passed. Initial source comparison passes
238 paths/nine historical manifests. Full post-reconstruction validation is pending
at this WIP checkpoint; final executed results will be appended, preserving this record.


## Task 4E.1 + 4E.1A reconstruction — final validated results

Starting revision `75d6497520a5e2b6356324733d7d19e5db987a47`; preservation checkpoint
`9a436a37af4fc64e7530336d601ab4c723676533`. Node v24.19.0/npm 11.9.0, Linux cloud.
These are newly executed results, distinct from the lost workspace's 557/59/196 reports.

| Executed command/check | Passed | Failed | Skipped/TODO | Exit |
| --- | ---: | ---: | ---: | ---: |
| Targeted Learn HTTP + resolver lifecycle (command below) | 85 | 0 | 0/0 | 0 |
| `npm run test:backend -- --results /tmp/becquerel-backend-accepted.json` | 212 | 0 | 0/0 | 0 |
| `npm run test:migration -- --results /tmp/becquerel-migration-final.json` | 372 (160 migration + 212 backend) | 0 | 0/0 | 0 |
| `npm run test:offline -- --results /tmp/becquerel-offline-accepted-1.json` | 582 + 4 scripts | 0 | 0/0 | 0 |
| `npm run test:offline -- --results /tmp/becquerel-offline-accepted-2.json` | 582 + 4 scripts | 0 | 0/0 | 0 |
| `npm run typecheck -- --incremental false` | static check | 0 | — | 0 |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json` | static check | 0 | — | 0 |
| `npm run backend:build` | build | 0 | — | 0 |
| Selected compiled HTTP tests (command below) | 5 | 0 | 0/0 | 0 |
| `node scripts/migration-learn-fingerprints.mjs` | 238 paths / 9 historical manifests | 0 | — | 0 |
| `git diff --check` | clean | 0 | — | 0 |

```sh
node --conditions=react-server --import ./tests/migration/backend/loopback-preload.mjs --import tsx --test --test-concurrency=1 tests/migration/learn-backend.test.ts tests/migration/learn-lifecycle.test.ts
node --conditions=react-server --import ./tests/migration/backend/loopback-preload.mjs --import tsx --test --test-concurrency=1 --test-name-pattern='[Cc]ompiled' tests/migration/backend.test.ts tests/migration/learn-backend.test.ts
```

The final offline runs took 57599 ms and 51986 ms across suite subprocesses.
Baseline: 496 tests + four scripts. Added: 75 Learn HTTP/contract tests, ten resolver/SDK
lifecycle tests and one additive-fingerprint adversarial test = 86 additional tests.
The 22 valid/failure legacy-versus-Node cases and eight strict-input comparisons assert
complete content/status/accounting parity; catalog results and schema-valid candidate,
verified/rejected mapping behavior are explicitly checked. An initial fixture review
corrected `approved` to the real `verified` database status before both final full runs.
The migration command preceded that test-fixture-only review; both final full offline
runs and the final backend/targeted runs exercise the reviewed fixtures.

Compiled artifacts were copied to fresh directories outside the repository and executed
without Next.js. Tests cover health/auth, existing Review/Impression, Learn generation,
sharing/disconnect, independent deadlines, late usage, revocation and shutdown. Real SDK
JSON parsing and getUser wire transports use controlled synthetic responses. No real
Auth/model/database service was contacted. Offline guard code and loopback allowlisting
are unchanged; existing adversarial guard tests still fail child processes on swallowed
unexpected external attempts. No unhandled rejections or dangling handles were observed.

The runner adds Learn only to the loopback backend group and serializes backend test
files because compiled suites rebuild/copy the same dist directory. Request-concurrency
tests remain concurrent. Existing unknown-route assertions now expect Learn GET 405;
other unknown routes retain 404. The catalog/mapping source-normalization guard admits
only optional cancellation plumbing; the original normalized hashes still match.

Clinical prompts/models/schemas, auth implementation, Vercel routes/SSR, frontend,
Second Look identity and atomic SQL, pricing/accounting and dependency manifests remain
unchanged. Ten production Learn/transport files plus the test runner form the reviewed
11-path overlay; all nine historical manifests remain byte-identical. Source and file
rationales are in `task4e1a-learn-fingerprints.json` and LEARN_BACKEND_INTEGRATION.md.
No Azure resources, production database operations, frontend cutover or merge occurred.

Remaining gates: real Learn latency/ingress calibration; SDK non-cooperative retry waits;
late accounting durability on forced exit; multi-instance cache behavior; separate
Task 4E.2 SSR/browser-direct integration. Local Task 4E.1/4E.1A reconstruction is ready
for approval. Task 4E.2 is not implemented.


## Task 4E.2 — fresh implementation and final cloud validation

Starting remote `8e63090a2b0f9df81c0f14c264cd6bab0d028231`; validation-pending
WIP `f0a388bf8b605ca6a9f954d009d67d6ded324a1a` was pushed before lengthy runs.
All results below were newly executed in the current cloud checkout, Node24.19.0.
Previous uncommitted Task 4E.2 source/results were not used.

| Command | Passing tests | Failed | Skipped/TODO | Exit |
|---|---:|---:|---:|---:|
| Targeted browser transport/state (offline preload + tsx) | 49 | 0 | 0 | 0 |
| Targeted executed SSR page (react-server + offline preload + tsx) | 10 | 0 | 0 | 0 |
| Targeted listening HTTP/CORS (react-server + loopback preload + tsx) | 22 | 0 | 0 | 0 |
| `npm run test:backend` | 234 | 0 | 0 | 0 |
| `npm run test:migration -- --verbose` (sequential final repeat) | 402 | 0 | 0 | 0 |
| `npm run test:offline` run 1 | 661 + 4 scripts | 0 | 0 | 0 |
| `npm run test:offline` run 2 | 661 + 4 scripts | 0 | 0 | 0 |
| `npm run typecheck -- --incremental false` | n/a | n/a | n/a | 0 |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json` | n/a | n/a | n/a | 0 |
| `npm run backend:build` | n/a | n/a | n/a | 0 |
| `node scripts/migration-frontend-build.mjs` | n/a | n/a | n/a | 0 |
| `node scripts/migration-learn-ssr-fingerprints.mjs` | 243 source paths; 10 historical manifests | 0 | n/a | 0 |
| `git diff --check` | n/a | n/a | n/a | 0 |

Complete expanded child commands/counts are in `test-results.json.task4E2`.
The 402 migration tests comprise 168 migration + 234 backend cases. Full offline
runs include five compiled-runtime cases (the real distribution copied outside
the repository), actual SQL/ownership/idempotency tests, Learn parity/sharing/
cancellation/accounting, auth/session/permissions, and network-guard probes.
No guard was disabled, no assertions relaxed, no test skipped.

An earlier migration-only run failed in unchanged SQL lost-response timing tests
while builds overlapped: 168 migration passed; backend reported 232 passed and
one failure out of 234, with both lost-response cases named in filtered output.
Exact cause is unproven; contention is a hypothesis. The same tests passed both
full runs and the final sequential verbose repeat. Preserve the failed attempt
in machine-readable results; investigate recurrence rather than increasing timeouts.

The initial frontend build failed because the test-only branding PNG was invalid.
After replacing that synthetic pixel, actual Next16.3.7 production compilation,
type checking and route generation passed. The build uses synthetic config,
Next-supported mocked font responses and branding pixels in a temporary copy;
it cannot establish visual correctness of unavailable binary assets. It neither
reads real environment files nor alters the application or committed images.

A real cloud browser was attempted but loopback returned ERR_CONNECTION_REFUSED.
The browser fixture was stopped after the failed connectivity probe. Browser-
enforced CORS, mounted Strict Mode/Next navigation and staging deployment remain
explicit gates, not passing test claims. Existing prompts/models/schemas/services/
SQL/auth/pricing are unchanged. See LEARN_SSR_BOUNDARY.md for all source deltas,
CORS/origin configuration, privacy exposure and rollout requirements.

## Task 4E.3 — Saved resources and Profile Library

Starting authoritative GitHub checkpoint: `254d216e0ceb4b7dc32b0d6783abd44a043b4739`. Newly executed baseline: **661 passing tests plus four standalone assertion scripts**. The initial fresh download omitted a large RadioGraphics manifest; it was restored with a verified Git blob before accepting the baseline. No production assertion was changed to hide that setup failure.

Final source validation on Node v24.21.0:

| Command | Passed | Failed | Skipped / TODO | Exit |
|---|---:|---:|---:|---:|
| Targeted resource transport/state, executed SSR and actual SQL (offline-preloaded Node) | 31 | 0 | 0 / 0 | 0 |
| Targeted resource HTTP, cancellation and compiled artifact (loopback-preloaded Node) | 23 | 0 | 0 / 0 | 0 |
| `npm run test:backend` | 257 | 0 | 0 / 0 | 0 |
| `npm run test:migration` | 457 (200 migration + 257 backend) | 0 | 0 / 0 | 0 |
| `npm run test:offline` — final run 1 | 716 + 4 standalone assertion scripts | 0 | 0 / 0 | 0 |
| `npm run test:offline` — final run 2 | 716 + 4 standalone assertion scripts | 0 | 0 / 0 | 0 |
| `npm run typecheck -- --incremental false` | static check | 0 | — | 0 |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json` | static check | 0 | — | 0 |
| `npm run backend:build` | independent Node 24 bundle | 0 | — | 0 |
| `node scripts/migration-frontend-build.mjs` | isolated Next 16.3.7 webpack source build | 0 | — | 0 |
| `node scripts/migration-saved-resources-fingerprints.mjs` | 249 paths, 11 historical manifests, 18 explicit deltas | 0 | — | 0 |
| `git diff --check` | whitespace check | 0 | — | 0 |

The 55 added tests comprise 23 resource-backend tests (including actual copied-distribution HTTP), 26 browser transport/state tests, four Profile SSR/source tests, one actual historical-SQL/PGlite test and one additive fingerprint adversarial guard. Existing Revisions SSR and resource-target assertions were updated to protect the new boundary without removing their underlying intent. Existing health/auth/Impression/Review/Learn compiled tests remain passing.

Test development exposed SQL-fixture UUID typing and missing fixture auth metadata, corrected only in tests. The browser-call inventory is explicitly reviewed: seven relative saved-resource fetch sites replaced by one direct typed transport, total 26→20. An oversized-upload TCP reset race was removed by testing its over-limit Content-Length before transmitting the rejected body; the original shared HTTP helper remains unchanged. A trial helper change was reverted because it affected an unrelated Learn close-event barrier. None of those trial failures are counted as successful final validation.

Both final offline runs have zero blocked external attempts, unhandled rejections, cancelled tests or dangling process diagnostics. The guard is unchanged and its adversarial self-test still proves unexpected fetch/TCP/HTTPS attempts fail the process even if exceptions are caught. Existing legacy suites remain 259 tests plus four scripts; migration 200 and backend 257 give 716 total.

**Validation limitations:** the connected browser could not reach the executor's test listener (`ERR_CONNECTION_REFUSED`) although an executor HTTP request succeeded. Interactive React/browser CORS validation is not claimed; it remains an explicit staging/manual gate. The manual synthetic frontend fixture now includes Library/Settings and saved-resource controls. PGlite validates actual SQL/RLS/constraints, not deployed PostgREST or multi-connection production behavior. The isolated frontend build uses the existing synthetic config/font and missing-branding substitutions; no visual asset/deployed OAuth validation is implied.

Machine-readable evidence is appended under `task4e3` in `test-results.json`; all prior records/manifests are preserved. See [SAVED_RESOURCES_PROFILE_BACKEND.md](SAVED_RESOURCES_PROFILE_BACKEND.md) for contracts, files, cancellation/uncertain commits, source deltas, CORS/deployment order and remaining PHI boundaries. No production services, migrations or deployment were invoked.


## Task 4E.4 — Newly executed final validation

Starting checkpoint `6dde012f918a8aa80f29eb33ca3e4333aa8f6d24`; Node v24.21.0. Historical results above are preserved.

| Command | Passed | Fail / skip / TODO | Exit |
|---|---:|---:|---:|
| Targeted supporting backend (loopback-preload, tsx --test supporting-backend.test.ts) | 91 | 0 / 0 / 0 | 0 |
| Targeted supporting browser/source/unconfigured (offline-preload, tsx --test) | 45 | 0 / 0 / 0 | 0 |
| `npm run test:backend` | 348 | 0 / 0 / 0 | 0 |
| `npm run test:migration` | 594 (246 strict + 348 backend) | 0 / 0 / 0 | 0 |
| `npm run test:offline`, run 1 | 853 + four scripts | 0 / 0 / 0 | 0 |
| `npm run test:offline`, run 2 | 853 + four scripts | 0 / 0 / 0 | 0 |
| `npm run typecheck -- --incremental false` | Static check | — | 0 |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json` | Static check | — | 0 |
| `npm run backend:build` | Compiled build | — | 0 |
| `node scripts/migration-frontend-build.mjs` | Isolated Next production source build | — | 0 |
| `node scripts/migration-supporting-fingerprints.mjs` | 255 paths; 12 preserved manifests; 16 deltas | — | 0 |
| `git diff --check` | Whitespace check | — | 0 |

The targeted commands use `node --conditions=react-server --import ./tests/migration/backend/loopback-preload.mjs --import tsx --test tests/migration/supporting-backend.test.ts` and `node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test tests/migration/supporting-browser.test.ts tests/migration/supporting-source.test.ts tests/migration/supporting-unconfigured.test.ts`. Complete suite commands and diagnostics are recorded in `test-results.json.task4e4`. All final processes exited normally; no unexpected external request, unhandled rejection or dangling-work failure was observed. Network blocking remains active.

Copied-distribution compiled HTTP tests exercise normal feedback/events/search, feedback/search deadlines with late settlement, and shutdown with pending work; existing compiled health/auth/Review/Impression/Learn/saved-resource fixtures remain green. Isolated SQL tests execute the historical migrations and actual feedback function, including utility rollback, owned exposure checks, duplicates, collisions and commit-with-lost-ack retry. Multi-connection PostgreSQL remains staging validation.

Initial validation issues were corrected without skips: platform AbortError text; a raw-socket test cleanup barrier; frozen-function selection; obsolete feedback 404 expectation; and a test-only TypeScript union narrowing. Final release suites were run after the last three shutdown/CORS checks were added.

One connected-browser attempt could not reach executor loopback (ERR_CONNECTION_REFUSED); executor HTTP evidence succeeded. No visual/browser-CORS success is claimed. The Next source build uses synthetic configuration/font responses and branding placeholders. Actual browser flows, deployed CSP, Supabase/provider integration, concurrency and privacy safeguards remain staging gates.


## Task 4E.5 — Newly executed privileged migration validation

Starting checkpoint `fba821640d1691c48aa25d1d703d6d532975e838`, Node v24.21.0. Historical results above are unchanged.

| Command | Passed | Fail / skip / TODO | Exit |
|---|---:|---:|---:|
| Targeted privileged backend, loopback preload + tsx --test | 138 | 0 / 0 / 0 | 0 |
| Targeted browser/SSR/presentation/purge, offline preload + tsx --test | 60 | 0 / 0 / 0 | 0 |
| `npm run test:backend` | 486 | 0 / 0 / 0 | 0 |
| `npm run test:migration` | 793 (307 strict + 486 backend) | 0 / 0 / 0 | 0 |
| `npm run test:offline`, run1 | 1052 + four scripts | 0 / 0 / 0 | 0 |
| `npm run test:offline`, run2 | 1052 + four scripts | 0 / 0 / 0 | 0 |
| `npm run typecheck -- --incremental false` | Pass | — | 0 |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json` | Pass | — | 0 |
| `npm run backend:build` | Pass | — | 0 |
| `node scripts/migration-frontend-build.mjs` | Pass | — | 0 |
| `node scripts/migration-privileged-fingerprints.mjs` | 265 paths / 13 historical manifests / 22 deltas | — | 0 |
| `git diff --check` | Pass | — | 0 |

Exact targeted commands: `node --conditions=react-server --import ./tests/migration/backend/loopback-preload.mjs --import tsx --test tests/migration/privileged-backend.test.ts` and `node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test tests/migration/privileged-browser.test.ts tests/migration/privileged-ssr.test.ts tests/migration/privileged-presentation.test.ts tests/migration/privileged-purge.test.ts`. Suite commands/counts/diagnostics are preserved in `test-results.json.task4e5`. The test total increased199 from the newly executed853 baseline; totals overlap between targeted/migration/backend commands and must not be added together.

New evidence includes all8 synthetic account classes, all10 database and12 corpus action variants, mapping parity, actual listening CORS/auth/body/timeout/disconnect/shutdown, actual historical purge SQL with rollback/retention/role restrictions/lost acknowledgement, an HTTP-to-SQL purge test and two copied-distribution compiled modes. Twenty-one exact real React legacy/current HTML comparisons protect seven database sections and query/detail states. The two intentionally changed Learn mapping functions have explicit reviewed hashes; the other41 original function hashes and historical fixture remain unchanged.

Actual isolated browser testing succeeded: navigation/search, successful catalog save/refresh, failed save retaining input, corpus edit, article detail, Learn mapping verification, sign-out clearing and account switching. Displayed network evidence recorded24 backend requests/preflights, zero frontend API calls and zero unexpected dependency requests. Browser/provider/auth are synthetic fixtures; deployed browser/OAuth/Supabase/CSP and full destructive UI workflows remain staging gates. The temporary listener and tab were closed.

Initial full validation found two obsolete source-level assertions tied to the old SSR/corpus implementation, corrected without weakening authorization/algorithm checks. Earlier fixture issues involved OR/in parsing, timestamp/JSON normalization, valid operation-ID length, SSR image stubs, CommonJS async entry, copied server-only marker and test-only TypeScript fields. An execution transport disconnection interrupted work; uncommitted files were preserved, access restored and validation resumed. No test was skipped, no network safeguard disabled and no timeout increased to hide a failure. Both final offline runs exited normally without unexpected outbound attempts, unhandled rejections or dangling-work failures.

The Next build is the existing isolated production source build with synthetic public config/fonts and branding placeholders. Real multi-connection PostgreSQL concurrency, large-catalog capacity, actual provider/Supabase behavior, production CORS/CSP and Phase2 PHI controls remain gates. No production service, migration, deployment or main merge occurred.


## Task 4E.6 — Developer analytics boundary (newly executed)

Starting commit `c9a758d2bd9b195def9492736844b8db9263074f`. Member overview/detail, Analytics, Costs and System now hydrate through direct developer-bearer backend reads. The permitted allowlist administration stays on Vercel; pricing backfill is explicitly sensitive and remains a future cutover requirement. No complete Vercel clinical-boundary claim. See DEVELOPER_ANALYTICS_BOUNDARY.md and test-results.json.task4e6.

| Command | Passing | Failures/skips/TODOs | Exit |
|---|---:|---|---:|
| Targeted analytics backend |64|0/0/0|0|
| Targeted browser, SSR and parity |34|0/0/0|0|
| npm run test:backend |554|0/0/0|0|
| npm run test:migration |898 (344 strict +554 backend)|0/0/0|0|
| npm run test:offline, run1 |1157 +4 assertion scripts|0/0/0|0|
| npm run test:offline, run2 |1157 +4 assertion scripts|0/0/0|0|
| npm run typecheck -- --incremental false |pass|—|0|
| node node_modules/typescript/bin/tsc -p backend/tsconfig.json |pass|—|0|
| npm run backend:build |pass|—|0|
| node scripts/migration-frontend-build.mjs |pass|—|0|
| node scripts/migration-analytics-fingerprints.mjs |269 paths;14 historical manifests;15 reviewed paths|—|0|
| git diff --check |pass|—|0|

Five exact baseline/current React HTML comparisons; immutable loader contract scenarios and unchanged metric/SQL/presenter checks; actual listening and copied-distribution HTTP checks. Interactive synthetic browser workflows verified member controls, filters, details, safe failure/retry, cancellation navigation and auth-scope clearing, with zero sensitive frontend API requests and zero unexpected requests. No live services. New totals are newly executed, not copied historical results. Test setup/source-assertion corrections and remaining staging gates are recorded in the focused document and JSON.


## Task 4F — Becqi streaming integration (newly executed)

Starting3d2879ec3120c2030c26b86a0214dfe70c5d9e89; WIPc908bbfb9eb92b571eff37adf6b4a4e7a59a0550 was preserved before long validation. Historical1157+4 baseline was rerun before implementation.

| Command | Passed | Failed | Skipped/TODO | Status |
|---|---:|---:|---:|---|
| Targeted client/execution/immutable parity/legacy suites |85|0|0|pass|
| Targeted listening Becqi including copied compiled SDK HTTP |35|0|0|pass|
| npm run test:backend |589|0|0|pass|
| npm run test:migration |980 (391 migration+589 backend)|0|0|pass|
| npm run test:offline, validated run1 |1239+4 assertion scripts|0|0|pass|
| npm run test:offline, validated run2 |1239+4 assertion scripts|0|0|pass|
| npm run typecheck -- --incremental false |—|0|—|pass|
| node_modules/.bin/tsc -p backend/tsconfig.json |—|0|—|pass|
| npm run backend:build |—|0|—|pass|
| node scripts/migration-frontend-build.mjs |—|0|—|pass; isolated fonts/config/pixels|
| node scripts/migration-becqi-fingerprints.mjs |275 paths;15 historical manifests;16 deltas|0|—|pass|
| git diff --check |—|0|—|pass|

Targeted commands use existing network-blocking preloads (`helpers/offline-preload.mjs`, or `backend/loopback-preload.mjs` for explicitly registered local listeners) and tsx/react-server conditions. Exact runner-expanded commands and suite durations are in test-results.json.task4f. No external dependency requests, unhandled rejections or dangling test work were reported. Copied compiled test executes outside Next and repository distribution paths, including actual installed OpenAI SSE decoding and Supabase wire shapes with synthetic transports. Existing other-route compiled tests are retained.

Interactive browser: real panel+separate loopback backend, first text before gated terminal, case A→B snapshot retention, minimize/reopen, Stop and subsequent request, resource fallback, canonical card/save and account clearing passed.0 frontend API calls,0 unexpected dependency calls. Deployed combined Review/Learn/navigation and original-branding visual QA remain gates.

Synthetic5-sample listening HTTP observations: first-delta median0.784ms (range0.705–2.018); total median1.193ms (range1.074–2.789). Gate was closed when first frame arrived in every sample; three frames per request. These are local fake-provider/Auth/database measurements, not clinical/provider/Azure latency evidence or before/after speed claims. Slow TCP test additionally verified bounded production under write(false).

Initial full run found two incomplete new-checker fixture references and two old route-absence assertions. Corrected explicitly; final twice-green records retain the first failure record. New blank-output failure, safe pre-header HTTP mapping, bounded frame validation, once-only scoped lease cleanup and retained late known usage are documented integrity repairs. Clinical response/model/prompt/SQL/ranking remain frozen. See BECQI_STREAMING_BACKEND.md.


## Task 4G.1 — Primary clinical browser integration (newly executed)

Startingc2613dae001a86e42de0a159aff0ab752fc1e3f6, WIPcbff6f48ab27c1cb67adb7bc316791997c880f29 pushed before long validation. Fresh baseline1239 tests+4 scripts passed. Historical results remain; new machine evidence is test-results.json.task4g1.

| Command | Passed | Failed | Skips/TODO | Result |
|---|---:|---:|---:|---|
| Targeted primary-browser.test.ts |70|0|0|pass|
| Targeted primary-source/supporting-source tests |4|0|0|pass|
| Targeted primary-backend.test.ts including copied compiled HTTP |39|0|0|pass|
| npm run test:backend |628|0|0|pass|
| npm run test:migration |1092 (464 strict+628 backend)|0|0|pass|
| npm run test:offline, final1 |1351+4 assertion scripts|0|0|pass|
| npm run test:offline, final2 |1351+4 assertion scripts|0|0|pass|
| npm run typecheck -- --incremental false |—|0|—|pass|
| node_modules/.bin/tsc -p backend/tsconfig.json |—|0|—|pass|
| npm run backend:build |—|0|—|pass|
| node scripts/migration-frontend-build.mjs |—|0|—|pass; isolated config/fonts/pixels|
| node scripts/migration-primary-fingerprints.mjs |279 paths;16 manifests;8 reviewed paths|0|—|pass|
| git diff --check |—|0|—|pass|

Targeted invocations use node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test (primary-browser/source/supporting-source), or backend/loopback-preload.mjs for primary-backend. Full runner-expanded commands and actual durations are stored in task4g1. Copied distribution tests execute outside Next/source checkout with actual SDK decoding and controlled wire I/O, retain original compiled other-route tests and final shutdown assertions. No unexpected external calls, unhandled rejections or dangling work reported; network-blocking policy unchanged.

Actual React browser: direct cross-origin Review and Impression, one model from double click, loading/results, edits/impression/Undo, feedback, Learn/Becqi, obsolete case/clear/mode/options/navigation/signout/account/delayed-token races and explicit retry verified with gates. Final rebuilt source repeated critical scenarios. Both browser records show0 frontend clinical API requests and0 unexpected dependencies. Full deployed OAuth/ingress/original-branding QA is a staging gate.

Initial failures are retained in the machine record. Updated method/CORS expectations for newly enabled primary endpoints; preserved historical function hashes with exactly6 approved primary lifecycle overrides; fixed the new oversize CORS fixture to use the actual1MiB declared bound without a racing unnecessary body write. Existing counted-body tests still run. No production clinical/auth/model/SQL changes.

The old4F checker intentionally reports7 approved primary changes, not a newly green historical baseline. New8-path additive manifest includes the checker itself;16 prior manifests and historical fixtures remain unchanged. Browser inventory remains11 sites, replacing only the relative primary call. See PRIMARY_CLINICAL_BROWSER_INTEGRATION.md for exact contracts, deadlines and remaining gates.

Synthetic loopback review:5 samples, total median1.003ms, range0.862–3.264ms.
Synthetic loopback impression:5 samples, total median0.993ms, range0.650–3.176ms.
These use synthetic instant Auth/provider/database. The raw HTTP adapter returns a fully buffered HTTP result, so its firstResponse is not real TTFB. No production/Azure latency improvement is claimed. Existing32min primary deadlines/provider retries are unchanged; actual App Service idle/latency calibration remains a production-cutover gate.


## Task 4G.2 resumption — validation blocked (2026-10-21)

Source: remote WIP b4353f93347e49f40849748bdc99639aa660bf67; fully validated parent 29e8482e176a0c9143f0e9b034218c2a8b2601ea. Pricing implementation and formulas were preserved. Added strict transport, SQL/cancellation/capacity and listening HTTP coverage, corrected legacy parity harness initialization, created the additive checker and removed the obsolete relative pricing browser allowance.

- Targeted non-listening coverage: 93/93 passed, zero skipped/TODOs.
- Complete offline attempt 1: 797 numbered tests and 4 assertion scripts passed; backend stage failed (spawnSync /usr/local/bin/node ETIMEDOUT).
- Complete offline attempt 2: 797 numbered tests and 4 assertion scripts passed; backend stage failed (spawnSync /usr/local/bin/node ETIMEDOUT).
- Pricing HTTP: 0/8 passed; all fail at listener startup. Independent minimal Node listener reports EPERM on 127.0.0.1. No listener tests were skipped or replaced with mocks to claim success.
- Root/backend TypeScript, backend build and isolated frontend production build pass. Historical primary fingerprint checker passes on the exact validated source (279 paths); pricing checker passes on 283 paths with seventeen historical manifests preserved. Git connectivity and diff whitespace checks pass.

Not a validated completion checkpoint. Actual pricing HTTP behavior, copied compiled pricing HTTP coverage and real React/browser mutation/lifecycle acceptance remain open. No remote update, deployment or merge. Full machine-readable attempt records are additive under task4g2Resumption in test-results.json. See MODEL_PRICING_BACKFILL_MIGRATION.md and TASK4G2_RESUMPTION_REPORT.md.


## Task 4G.2 local completion — newly executed 2026-10-21

This supersedes the blocked completion status above; prior evidence remains intact. The actual starting checkout and fetched remote head were `2ae5210`; the available `96ea08d` commit has the identical tree. WIP `21d75e7` was safely pushed before final validation.

| Command/check | Passed | Failed | Skipped/TODO | Result |
| --- | ---: | ---: | ---: | --- |
| Targeted pricing SQL + transport | 71 | 0 | 0 | pass |
| Rendered Chrome pricing lifecycle/deadline | 8 | 0 | 0 | pass |
| Focused pricing HTTP/runtime, included in backend | 13 | 0 | 0 | pass; 3 copied CJS/SQL modes |
| npm run test:backend | 643 | 0 | 0 | pass |
| npm run test:migration | 1189 | 0 | 0 | pass; 546 migration + 643 backend |
| npm run test:offline, final 1 | 1448 + 4 scripts | 0 | 0 | pass |
| npm run test:offline, final 2 | 1448 + 4 scripts | 0 | 0 | pass |
| npm run typecheck -- --incremental false | — | 0 | — | pass |
| node node_modules/typescript/bin/tsc -p backend/tsconfig.json | — | 0 | — | pass |
| npm run backend:build | — | 0 | — | pass |
| node scripts/migration-frontend-build.mjs | — | 0 | — | pass; isolated synthetic public config/fonts/branding fallback |
| Historical primary checker on exact 29e8482 archive | 279 paths | 0 | — | pass; 16 historical manifests |
| node scripts/migration-pricing-fingerprints.mjs | 284 paths | 0 | — | pass; 17 historical manifests, 15 reviewed paths |
| Browser AST destination inventory | 10 known sites | 0 | — | pass; zero unreviewed changes |
| git diff --check | — | 0 | — | pass |

Machine record: `test-results.json.task4g2LocalCompletion`, including both final run expansions/durations and diagnostic corrections. Existing outbound guards remain active. HTTP listeners/Chrome/Git required permission outside the execution sandbox; the listener check then succeeded. No security tests were disabled. No unexpected app/dependency requests, unhandled rejections or dangling final test work were observed.

Chrome used the existing bundled Playwright Core 1.62.1 via `BECQUEREL_BROWSER_TEST_MODULE` and installed Chrome 156.0.8078.48. Set that variable to an available module or provide resolvable `playwright-core`; optional `BECQUEREL_TEST_CHROME` selects an executable. Missing tooling fails acceptance rather than skips tests. The full commands were `npm run test:offline -- --results /tmp/4g2-offline-final-1.json` and the corresponding `-2.json`, with that module override.

The copied distribution runs outside the repository/Next with actual SDK Auth and pricing service against the historical PGlite SQL schema. The real React browser uses synthetic identity/fetch only and separately verifies direct requests, double submission, safe errors, explicit verification, analytics refresh, retained controls, sign-out/account/unmount and actual deadline/late-response behavior. These are local acceptance results, not deployed Supabase/Azure, multi-connection PostgreSQL, ingress, CSP/OAuth, PHI controls or forced-exit accounting approval. See `TASK4G2_LOCAL_COMPLETION_REPORT.md`.


## Task 4G.3 boundary audit — 2026-10-21

Newly executed baseline: 1,448 tests + four scripts. Final exact-source runs: 1,507 tests + four scripts each; zero failures/skips/TODOs. Final stages: 605 migration + 643 backend + 259 other numbered tests. New audit cases: 51 deterministic/static/child-HTTP and eight Chrome, included in both full runs. Explicit backend command passed 643; explicit migration passed 1,248 before the trace-only correction; both final full runs repeat its complete 605+643 stages on final exact source.

Root/backend TypeScript, independent build, existing isolated frontend production build, actual Next audit build/20 HTML+Flight responses, all pricing/destination/inventory/checkpoint guards and whitespace pass. Copied standalone tests remain active. Real HTTP covers all nineteen sensitive paths. Final Chrome capture contains 76 sanitized requests, including 69 observed 200 responses, one each of 401/403/503 and 4 without observed HTTP headers. 7 failure/cancellation events are deliberate negative/Stop cases, not unexpected egress or failed tests. Startup requests canceled before transmission can vary trace count.

Passing finding-reproduction tests does not resolve F001/F002/F003/F004/F005/F009. Diagnostic failures and pre-final passes are retained in audit-4g3/validation.json. All historical result properties/manifests remain intact. No live service, production configuration or E6 staging was tested. Chrome uses the existing BECQUEREL_BROWSER_TEST_MODULE override.


## Task 4G.4A navigation remediation

Validated source commit: `b62c1210493393c657dc095198d73a38ce717556`; pushed WIP: `37ac76fa7b79ca6cc8d458d3f22a9b336465b819`. The final documentation/evidence commit is reported with its independently verified remote SHA in the conversation. No production source changes followed these final runs.

Both complete offline runs pass **1,528 numbered tests plus four assertion scripts each**, with zero failures/skips/TODOs: 626 migration + 643 backend + 259 other tests. Separately executed backend: 643; migration: 1,269 including backend; focused boundary/navigation: 79 (51 deterministic audit + eight Chrome + twenty new navigation cases). Both TypeScript checks, both builds, actual production Next/Chrome and destination/source guards pass.

Actual Next: 36 routes, 62 client assets, 30 authenticated HTML/Flight responses: twenty new safe-route responses have zero markers; ten explicitly legacy query responses retain markers. Real Chrome: 35 rendered scenario groups, 912 sanitized requests, 621 new-client Next requests, 299 framework prefetch requests; zero new-path URL/body/header/response markers, unexpected destinations, page errors or sensitive storage writes. Trace counts can vary with canceled prefetches. The companion current transport trace exercises all nineteen direct sensitive API paths. No secret references/values/source maps were found; the two pre-existing generic education assets remain F006.

Exact protection: 508 baseline non-documentation paths, 33 approved exact source paths (17 production, three tooling, thirteen tests), and 35 byte-preserved historical evidence/manifests including all eighteen fingerprint manifests. Original finding fields remain unchanged; the new register entries cite this source commit. Historical pricing/audit checkers pass against the original archived checkpoint and intentionally reject the corrected current bytes. Current source passes the additive navigation checker. F001 **PASS**, F002 **PASS** for the corrected local new-client pathway; legacy URL and E6 gates remain.


## Task 4G.4B targeted security hardening

Validated source: `1585e4826e25947c56c5ef0f5225f87c30422544`; starting remote: `52cbf2a1bda710e112e0d9e46bda082652323f8c`; pushed WIP: `316885a75a9161c96db7c795fafaccb4f0047896`. Final evidence is in [Task 4G.4B](TASK4G4B_SECURITY_HARDENING.md), `audit-4g4b/validation.json` and its new evidence index. No production source change followed these runs.

Both complete offline executions pass **1,572 numbered tests + four assertion scripts each**, with zero failures/skips/TODOs: 670 migration + 643 backend + 259 other numbered tests. Separate backend passes 643, migration passes 1,313 including backend, and focused audit/navigation/security passes 123 (79 prior + 44 added). Root/backend TypeScript, both builds, destination inventory, exact source guard and original archived historical checkers pass. The backend suites retain copied standalone compiled tests. Existing outbound-blocking preloads remain byte-identical.

Actual production Next/Chrome: 36 routes, 62 client assets, 30 HTML/Flight responses (twenty new safe responses marker-free; ten known legacy echoes), 35 rendered scenario groups, 910 sanitized request records, 603 new-client Next records including 186 prefetches; zero new-path markers, unexpected destinations, page errors or sensitive storage writes. One prior unchanged fixture run timed out during a pending Learn tab transition; unchanged rerun passes. Fixture-only image/SDK-expectation and exact old-behavior assertion corrections are recorded, without raw diagnostics.

Rendered resource tests click nine legitimate references with no unsafe/automatic external navigation and verify Save/Remove. Source tests preserve all 1,102 shipped RadioGraphics publication URLs. Actual local HTTP and Chrome cover all four shutdown paths and read 503 JSON, with no new auth/DB/provider admissions, pending work leakage or unhandled rejections. Seven sentinel categories leave no raw markers in tested diagnostic/error outputs; fixed safe codes remain observable and partial mutation returns uncertainty. All nineteen sensitive direct destinations remain observed.

Integrity: 515 baseline non-documentation paths, 35 exact approved paths (14 production, three tools, eighteen tests), 43 historical evidence/manifests including eighteen fingerprint manifests preserved byte-for-byte. Original finding properties/prior closure entries remain intact; three new local PASS entries are appended. F001/F002 new-client closure remains protected. F004/F006/F007/F008, thirteen legacy handlers and deployed E6 remain open. No deployment, main merge or 4G.4C work.


## Task 4G.4C Phase 1 readiness — 2026-10-22

Starting remote: `aa3b5255479d88ad501b6681b8215dadb3bb8d8e`; initial pushed WIP: `f3c2646b44d5d5f11bcaff5d0e6e2200b1c1a48a`; validated implementation: `7881688310cad727eee9862f9ec4ba96fd009a37`. All production code/configuration remains byte-identical to the start. Both final offline runs follow the last test-only correction and pass **1,610 numbered tests + four assertion scripts each**, with zero failures/skips/TODOs: 708 migration + 643 backend + 259 other numbered tests. Separate backend passes 643, separate migration 1,351 including backend; 38 new focused tests pass and remain in the full runs. Root/backend TypeScript, independent build, isolated frontend build, destination inventory and current/historical source guards pass.

Actual current and future disposable production-Next builds each pass 36 routes, 62 client assets, 30 HTML/Flight responses and 35 Chrome scenario groups. Twenty safe responses remain marker-free; ten known legacy query echoes remain. Future retirement checks pass 208 HTTP cases without auth/DB effects; real current thirteen cookie adapters separately return successful current behavior with synthetic boundaries. Pure/readable HTTP and Chrome compatibility/workspace cases preserve copyable report/impression/chat, suppress no accepted work, add no storage or inactive-policy request, and never auto-reload/replay.

Two existing timing races were reproduced and fixed in fixtures: Learn clear/refill is synchronized in a disposable historical fixture copy; compiled Becqi cancellation is separated from its unchanged 100ms timeout assertion. One earlier separate backend run passed 642/643 before that fix; both final full runs and separate required commands after it pass. Other fixture setup/import/contract corrections and the deterministic delayed reproduction are retained in `audit-4g4c/fixture-reproductions.json` without raw errors or content. No existing test was excluded and no production timeout/retry changed.

Integrity: 524 baseline non-documentation paths, fifteen exact tests/tools, zero production changes; 55 historical audit artifacts/manifests including all eighteen fingerprint manifests preserved byte-for-byte. Existing outbound guards remain intact. All nineteen sensitive new-client paths remain independent-backend direct; thirteen old handlers remain intentionally active. F006 current generic public-education policy is narrowly approved; F004 belongs to Phase 3, F007/F008 and deployed E6 remain open. Full commands/stage expansions: [readiness report](TASK4G4C_CUTOVER_READINESS.md) and `audit-4g4c/validation.json`. No deployment, main merge or Phase 2 execution.
