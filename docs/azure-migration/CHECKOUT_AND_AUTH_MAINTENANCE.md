# Task 4A.1 — checkout reconciliation and authentication cancellation

## Authoritative checkout

Use `/Users/Gabimaru/Downloads/R-AID/Initial Repo/.migration-checkout` on
`codex/azure-migration-auth-boundary`. This is a standalone clone of
`https://github.com/TNielsonMD/becquerel.git`, not a linked Git worktree.
The authoritative clone includes the saved Task 3 migration commit
`e3bdc4a8761df3c6dc452ce1abc9940c65f309ab`; the original checkout itself remains
on its older local main with its uncommitted baseline/authentication work.
The remote migration branch and authoritative HEAD were identical before this task.

The original directory's `.git` is explicitly read-only under the session filesystem
policy. Ordinary owner permissions and file flags did not explain the restriction.
No chmod, production-branch switch, history rewrite or worktree deletion was needed.
The second clone provides writable independent Git metadata.

The initially visible nested `migration-checkout` was included in the original
Next TypeScript glob: 262 nested TypeScript files contaminated its compilation.
Renaming that directory atomically to `.migration-checkout` excludes them without
changing either tsconfig. Before/after comparison preserved branch, HEAD, status and
396 source/document hashes exactly. The original checkout typecheck now passes with
zero nested files. Existing original uncommitted work and the two untracked
`latency-results/review-6.1-reasoning-lightweight.{json,md}` benchmarks remain there.
Ignored dist artifacts stay in the authoritative clone; its node_modules symlink
reuses the existing installation. No dependencies were installed.

Do not stage the nested clone as files or a submodule in the original repository.

Task 4A's uncommitted implementation was inspected and backed up before maintenance.
Task 4A and this maintenance are checkpointed together only to the existing migration
branch. Final local/remote SHA verification belongs to the completion report; this
file deliberately does not contain a self-referential commit hash.

## Root cause and implementation

Previously the HTTP Promise.race stopped waiting on deadline/disconnect, but did not
signal the real bearer verifier or shared authorization policy. They could continue
membership reads, profile upserts, preference initialization and permission lookups.
Tracking the promise prevented unhandled rejection, but did not prevent later effects.

Each HTTP authentication now owns an AbortController. Its signal reaches the real
Supabase Auth client's request-local custom fetch, the admin client's request-local
custom fetch, and each PostgREST builder's abortSignal. The latter also interrupts
the installed SDK's retry backoff. getUser(token) has no direct signal parameter;
its supported custom transport supplies cancellation instead. No shared client/session
or module-level token is introduced. The adapter and policy check cancellation before
work and after every awaited stage, including failure paths. No subsequent policy or
permission operation starts after cancellation has been observed.

A deadline retains the existing 503 authentication_timeout response. Disconnect closes
without another response. The adapter's standalone cancellation outcome is sanitized
503 authentication_cancelled. Successful requests do not abort their signals.
Request work stays tracked until its underlying promise settles, even when a custom
transport ignores cancellation. Graceful shutdown first drains; grace expiration
aborts remaining auth and closes connections. The CLI retains its bounded forced-exit
behavior. All promise outcomes are observed and test gates settle before mock teardown.

### Production maintenance file review

| File | Exact authorized change |
|---|---|
| lib/auth/cancellation.ts | New server-only cancellation checkpoints, request-local fetch and query signal helper. |
| lib/auth/bearer-user.ts | Optional signal across verifier/dependencies; cancellation checks; stable cancellation failure. |
| lib/auth/authorization-policy.ts | Optional signal, existing queries bound to it, checks between unchanged provisioning stages. |
| lib/supabase/admin.ts | Optional signal transport; no-signal clients preserve existing options. |
| lib/second-look/catalog.ts | Only canManageSecondLookCatalog receives/checks signal; predicate and other code frozen. |
| lib/radiopaedia/topicMapping.ts | Only canManageRadiopaedia receives/checks signal; predicate and other code frozen. |
| backend/src/app.ts | Per-request controllers, deadline/disconnect abort, pending-work retention. |
| backend/src/lifecycle.ts | Abort pending authentication when shutdown grace expires. |

The original cookie helper, routes, frontend, prompts, model settings, schemas,
accounting, database migrations and permission predicates are unchanged. Without a
signal the shared policy/admin/permission functions preserve their existing behavior.
Finite source normalization tests pin the old policy and the complete catalog/mapping
files, ignoring only explicitly enumerated cancellation plumbing.

### Test/infrastructure maintenance

- tests/migration/auth-cancellation.test.ts: 13 real-adapter/SDK tests with controlled
  Auth/REST transports; pre-cancel, every policy/permission stage, committed mutation,
  SDK retry wait, cookie parity, concurrent identities and frozen unrelated code.
- tests/migration/backend.test.ts: seven added HTTP/lifecycle cases; retains all 21
  earlier tests, including copied compiled CLI and signal smoke tests.
- tests/migration/future-bearer.test.ts: retains all 19 tests and the original policy
  digest via finite cancellation-only normalization.
- tests/migration/boundary-guard.test.ts: retains historical comparator mutation tests;
  current source validation uses the additive maintenance comparator; one new mutation test.
- scripts/migration-maintenance-fingerprints.mjs and
  task4a1-cancellation-fingerprints.json: exact eight-path overlay, historical manifest
  hashes and detection of added/deleted/unrelated files. Old manifests/tools unchanged.
- Documentation updates: this record, NODE_BACKEND_FOUNDATION.md,
  AUTHENTICATION_BOUNDARY.md, BASELINE.md, API_CONTRACTS.md,
  MIGRATION_ACCEPTANCE.md, TEST_RESULTS.md and additive test-results.json.task4A1.

## Cancellation limitations

Aborting a request cannot roll back a database mutation already accepted by Supabase.
A profile or preference write may commit despite loss of its response. Tests simulate
that explicitly, then verify no later provisioning step or authorized context occurs.
No transaction/schema change, unsafe force cancellation or client disposal was added.
A deliberately noncooperative dependency can remain pending until it settles; tracked
work and forced CLI exit bound shutdown, not remote operation completion. Embedded
programmatic hosts must honor a forced shutdown result and terminate or finish retained
work. Supabase may finish processing an already dispatched request remotely.

The installed PostgREST retry-sleep helper leaves one inert onAbort listener on an
already-aborted signal after clearing its timer. The deterministic retry test records
this SDK behavior explicitly. It leaves no active retry timer/network operation; the
request-local signal/listener can be collected together. No dependency was modified
and no unrelated listener/error was suppressed.

Offline controlled verification establishes adapter behavior, not deployed Supabase
cryptography, remote cancellation/rollback, Azure/Linux behavior or production OAuth.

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

Before maintenance, Task 3 and Task 4A comparisons passed; the original baseline
reported only the three documented Task 3 auth paths. The original checkout
continues to pass its own unchanged Task 3 comparison after reconciliation.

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
