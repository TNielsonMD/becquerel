# Task 2 offline validation results

**Current status after Task 3: 269 passing tests plus four standalone scripts;
zero failures or TODOs.** Task 2 and Task 2A records remain below. Additive `task3`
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
