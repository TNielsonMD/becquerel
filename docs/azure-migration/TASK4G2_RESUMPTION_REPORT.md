# Task 4G.2 engineering report — blocked

Task 4G.2 is not fully validated and no completion commit was pushed.

GitHub branch: codex/azure-migration-auth-boundary. Verified input head: b4353f93347e49f40849748bdc99639aa660bf67. Last fully validated checkpoint: 29e8482e176a0c9143f0e9b034218c2a8b2601ea. Both pre-existing dirty local checkouts were left untouched; this independent checkout reconstructs the exact GitHub objects and complete missing history.

## Changes made

- Preserved existing model-pricing backend integration, shared service, form and direct bearer transport. No clinical logic, cost formulas, dependencies or SQL changed.
- Fixed legacy parity test setup by compiling the immutable original handler after synthetic authentication is installed. Original handler versus adapter response, query and database parity now passes.
- Extended SQL coverage for zero/unknown cost, scan/update cancellation and the 100,000-row resource refusal. Existing partial-write, lost-acknowledgement, conditional-update and 1,001-row pagination tests remain intact.
- Added strict browser transport tests for fixed destinations, malformed responses, safe errors, auth invalidation and no replay.
- Added eight real-listener HTTP tests covering permissions, fresh membership, preflight, strict schemas, SQL persistence, uncertainty, deadlines and disconnects. These are present but not execution-validated.
- Added the pricing fingerprint checker and fourteen-path additive manifest; preserved all seventeen historical manifests. Added negative drift tests. Reviewed and refreshed the AST destination inventory, removing the old relative pricing allowance.
- Added detailed migration/operator recovery documentation and additive API, boundary, baseline, acceptance and validation records.

## Verification

| Check | Observed result |
| --- | --- |
| Targeted non-listening tests | 93 passed; 0 failed/skipped/TODO |
| Full offline run 1 | 797 numbered tests + 4 assertion scripts passed; backend failed/timed out |
| Full offline run 2 | 797 numbered tests + 4 assertion scripts passed; backend failed/timed out |
| Migration suite in each full run | 538 passed; 0 failed/skipped/TODO |
| New pricing actual HTTP tests | 8 failed at listener initialization |
| Root and backend TypeScript | Passed |
| Backend build | Passed |
| Isolated frontend production build | Passed |
| Historical Task 4G.1 checker on archived validated checkpoint | 279 paths passed |
| Additive pricing fingerprint checker | 283 paths passed; 17 historical manifests preserved |
| Git object connectivity and diff whitespace | Passed |

## Blocker and remaining work

Even a minimal Node HTTP server cannot bind 127.0.0.1 in this execution sandbox: EPERM. The existing full backend suite consequently fails and reaches its 120-second runner deadline. Terminal Git DNS is also unavailable; the GitHub connector successfully retrieved and verified the source instead. No assertion was weakened and no failing listener test was suppressed.

Resume in an execution environment that permits loopback listeners. Execute/fix the new pricing HTTP tests, finish copied standalone compiled pricing HTTP tests and real React/browser pricing lifecycle tests, then run the complete offline suite twice with zero failures, skipped tests or TODOs. Revalidate root/backend TypeScript, backend/frontend builds, the additive checker, browser AST destinations and git diff --check. Only then create and push a validated completion commit, with a remote-head concurrency check. Do not deploy Azure or merge main.

The changes are retained as a local validation-pending checkpoint. The remote branch remains at its verified input WIP; no remote write is claimed.


## Subsequent local completion — 2026-10-21

The blocked report above is retained as historical evidence. The later local session recovered its exact tree from remote `2ae5210`, resolved execution-sandbox listener access, completed HTTP/Chrome/copied-runtime validation and passed both complete offline runs. See [the completion report](TASK4G2_LOCAL_COMPLETION_REPORT.md) and `test-results.json.task4g2LocalCompletion` for newly executed evidence.
