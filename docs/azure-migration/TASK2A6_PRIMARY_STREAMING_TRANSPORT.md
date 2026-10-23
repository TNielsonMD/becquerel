# Task 2A.6 — Primary clinical streaming transport

## Status and authorization

Starting local/fetched migration branch: `622d468df6bac6c936e56bb7589aa06acf37b61a`, clean, Node 24.21.0. The user explicitly approved the 8 MiB serialized clinical-result limit after synthetic counterexamples demonstrated that the previous validators accepted larger values. Implementation is local; final regression/checkpoint status is recorded below. No deployment, credentials, live model/database calls, SQL changes, or production cutover are authorized.

## Transport and admission

The previous independent Review/Impression routes sent complete JSON after processing. Task 2A.4 measured silent ingress failure near 240 seconds while progressive five-minute streams succeeded. This implementation adds a shared writer and browser parser; it does not convert generation to token streaming.

New clients send exactly `Accept: application/vnd.becquerel.clinical.v1+ndjson` to the existing fixed direct backend paths. The selected response uses that exact Content-Type. Missing Accept, `*/*`, and `application/json` retain legacy JSON. Other negotiation returns 406 before authorization/model work. There is no protocol retry/downgrade or Vercel fallback.

Existing CORS, method, overload, bearer getUser, fresh membership, operation identity and input validation remain. A route-local optional admission hook runs after input validation and its cancellation check, before the existing clinical service. Review continues stripping unknown request fields; Impression remains strict. Authentication/provisioning and the pending usage ledger can legitimately write before clinical processing.

## Frames and completion

Each frame is UTF-8 JSON followed by one LF. Exact allowed keys:

- `{"v":1,"type":"keepalive"}`
- `{"v":1,"type":"result","data":<original clinical object>}`
- `{"v":1,"type":"error","code":<fixed code>}`

Error codes: `generation_failed`, `operation_timeout`, `server_shutdown`, `result_too_large`, `invalid_result`, `interrupted`. Unknown versions/types/fields/codes are invalid. One terminal outcome is required. Blank lines, extra bytes/frames, duplicate terminal frames, malformed JSON/UTF-8, missing terminal LF/EOF, wrong media type, oversized frames or result data are rejected. Supported clinical extension fields remain intact; existing clinical validation is extracted without changing its schema behavior.

A result is retained privately until clean EOF, then returned through the existing transport after another session check. Existing component ownership/generation/report/mode/options checks still govern attachment. Keepalives never reach UI progress or imply generation success.

## Writer, cadence and deadlines

After admission, flush headers and immediately write a fixed keepalive; subsequent target cadence is 15 seconds using monotonic timing and a single rescheduled timer. There is one writer and at most one blocked heartbeat, no accumulating interval queue. Writes respect drain/close/error/abort. Completion clears the timer, waits for any observed heartbeat write, writes one terminal frame and ends. Abort terminal delivery is tracked separately from potentially noncooperative clinical work.

Headers preserve exact-origin CORS and add `Vary: Accept`, `Cache-Control: no-store, max-age=0, no-transform`, `X-Content-Type-Options: nosniff`, and `X-Accel-Buffering: no`. No global compression change occurs. These headers do not prove deployed proxy behavior.

Authentication remains 10 seconds; Review/Impression remain 32 minutes after authentication; SDK timeout/retries, upload/socket limits and shutdown grace remain unchanged. A fake-clock test exercises initial plus 128 recurring heartbeats across 32 minutes. This is not an Azure duration measurement. Final Server-Timing cannot be placed into already-sent headers; streaming currently omits final route timing headers rather than inventing values. Header arrival measures liveness, not clinical latency.

## Approved resource policy

These new response limits apply to negotiated streaming; the existing legacy JSON path retains its prior behavior.

- Maximum canonical serialized clinical `data`: 8,388,608 UTF-8 bytes.
- Maximum frame excluding LF: 8,388,864 bytes (result plus 256 bytes envelope headroom).
- Maximum total received stream: 8,421,632 bytes (frame allowance plus 32 KiB).
- Maximum keepalive count: 256, allowing the full 32-minute budget with margin.
- Parser retained line buffer: never above frame limit, contiguous geometrically grown byte storage; no unbounded list of tiny network fragments.

The prior schemas bound some arrays but not all strings/Review edit counts. The user's explicit approval therefore authorizes a new transport resource constraint, not a claim that every schema-valid value fits. The historical JSON scan found 267 model-schema-valid Review output objects, largest 8,754 bytes; it was not an exhaustive count of inline TypeScript fixtures. Existing parity/boundary suites and exact 8 MiB/one-byte-over tests are required evidence. The limit supplies approximately 958 times that sampled maximum, without establishing a clinical maximum.

Before aggregate serialization, the adapter validates and counts JSON bytes; over-limit results produce safe terminal failure and logical HTTP 502 for existing accounting. It never truncates strings or removes clinical fields. The browser independently bounds frame/stream bytes and canonical result size. Provider SDK parsing and pre-existing clinical allocations still precede this check; this is not a global process-memory guarantee. B1 concurrency/peak memory require staging measurement.

## Accounting, cancellation and uncertainty

The routes retain their single existing trackRequest invocation and usage context. Initial HTTP 200 never sets the logical outcome: the route still returns its completed internal clinical Response. The existing finish/close scheduler runs final accounting after delivery ends (or once already closed), without cancelling accounting with the clinical signal. Stream completion does not wait for accounting, avoiding a cycle.

A too-large/invalid final result becomes a failed logical Response while preserving already-captured usage. The existing provider/DB cancellation signal and checkpoints remain. Late noncooperative usage remains observed; a disconnect never triggers another model call. Domain operation identity does not deduplicate provider billing.

Second Look event/exposure/utility atomic RPC, independent catalog proposals, owned IDs and fail-open policy remain unchanged. A committed RPC can survive lost acknowledgement; cancellation is not rollback. Server finish is not browser acceptance. Errors after initial 200 use terminal frames; pre-admission errors retain HTTP statuses. Browser interruption/timeout/invalid delivery remains uncertain and is never replayed automatically.

Shutdown retains existing drain and forced cancellation. A restart can interrupt a stream; no durable recovery, refresh recovery, guaranteed billing cancellation or durable accounting is introduced. The five-second platform termination observations versus fifteen-second application grace remain an Azure acceptance issue.

## Compatibility, privacy and rollback

Existing UI markup, copy/apply/undo and ownership are preserved; no keepalive stages/percentages/storage are added. Bearer values and clinical text stay out of URLs/logs/navigation. Legacy handlers and Becqi are unchanged. Old JSON callers remain vulnerable to the measured silence limit until a later approved adoption/cutover policy. Rollback must use compatible direct frontend/backend artifacts; never restore Vercel clinical processing.

Historical fingerprints/evidence remain byte-identical. A new exact-path additive checker verifies the complete starting non-documentation tree and every historical document against 622d468, plus SHA-256 hashes for reviewed paths. Negative tests cover frozen clinical/auth/SQL/cost/Becqi/legacy files and widened exceptions. Unchanged historical checkers run at the immutable baseline in disposable copies.

Dependency advisories for Next.js/source-map-js remain a separate reviewed gate before credential-bearing frontend staging. No remediation is combined here.

## Validation status and remaining gate

Focused parser/writer, HTTP, browser, compiled-runtime, TypeScript, historical guard and production frontend evidence is kept in `/tmp/2a6-*` during execution. Full final offline validation must run twice after the last source changes, with zero failures/skips/TODOs, before any validated commit/push.

Automatic approval review initially rejected four checkpoint-reference updates. The user subsequently explicitly approved the five-test integration patch, a precise additive allowance, separate executable historical verification and stronger negative mutation checks. The approved patch is now applied; no historical tool, manifest, archived checkpoint, source snapshot or original expected hash was rewritten. Final successful regression results are recorded below.

Later separately authorized staging must exercise exact TLS/ingress streaming over the full budget, long inference gaps, buffering, provider/DB cancellation, owned partial persistence, usage reconciliation, restart/drain, concurrency/memory and compatible rollback. Local success does not establish production/PHI readiness.

## Executed intermediate validation (not a release checkpoint)

- Complete offline run: 1,673 numbered tests, 1,667 passed, six failed, zero skipped/TODOs; four assertion scripts passed. The six failures are the five unchanged historical-checkpoint invocation assertions plus the byte-frozen route-adapter assertion. No assertion was removed or weakened.
- Backend child of that run: 667/667 passed, including copied compiled distributions.
- New focused protocol/writer suite: 37/37 passed, including full-budget fake-clock cadence and exact-size boundary.
- New focused HTTP suite: 24/24 passed, including copied compiled streaming, owned persistence, late usage and forced shutdown.
- New real Chrome workflow: passed, including both modes, loading, copy/apply/undo, account/case changes, truncated/terminal/network failures and no replay.
- Root TypeScript, backend TypeScript/build and diff whitespace checks passed.
- Unchanged historical guards passed in an immutable baseline copy. Current additive checker passed after sealing reviewed paths.
- At this intermediate checkpoint, the two final successful offline runs and validated commit/push had not yet occurred. See the final validation record below.

The isolated production Next build/navigation run subsequently passed: 36 routes, 62 client assets, 30 SSR responses, zero unexpected destinations. Synthetic primary replies were adapted only inside disposable fixture copies. Existing historical evidence files were not overwritten.

## Resolution of the six original integrity failures

The original intermediate offline run had 1,673 tests, 1,667 passing and these six failures. These were not suppressed or reclassified as passes; the approved integration corrects their current-checkpoint expectations and adds executable historical verification.

| Original failing assertion | Location | Exact resolution |
| --- | --- | --- |
| Audit historical source guards and current reviewed navigation delta | tests/migration/boundary-audit.test.ts | Keep its existing historical-chain call unchanged; point only its live current-source invocation to the Task 2A.6 checker. |
| production/configuration fingerprints match preserved historical baselines plus reviewed cancellation delta | tests/migration/boundary-guard.test.ts | Replace only the live checkpoint command/output expectation with the exact additive current checker. |
| Task 4A source comparison retains backend protection with an explicit cancellation delta | tests/migration/boundary-guard.test.ts | Same live-command adjustment; retain every original compareBackendSources negative assertion. |
| Current source guard freezes all production bytes and preserves historical findings | tests/migration/cutover-readiness.test.ts | Use the additive current checkpoint; preserve all original readiness negative tests, historical evidence and legacy source assertions. |
| Primary Review UI markup/CSS and clinical services/SQL remain immutable | tests/migration/primary-source.test.ts | Recover original route bytes by removing ONLY the exact import, optional hook parameter, admission/checkpoint pair and finalization hook. Compare recovered bytes to the original c2613dae checkpoint. All other clinical, SQL, legacy and UI byte checks remain. |
| Current security guard and unchanged historical checkpoints pass | tests/migration/security-hardening.test.ts | Update only the live checkpoint command/output expectation; preserve all original security assertions and negative checks. |

Four files contain the five checkpoint invocations; the fifth file contains the route freeze assertion. No tests were skipped, removed, relaxed or converted to TODOs. Original historical tools continue to reject current-source deltas if run directly on the changed tree; their intended historical snapshots are verified by the separate executable baseline assertion.

The added historical test invokes `scripts/task2a6-validation.mjs --historical` on an isolated `git archive` of immutable 622d468 with a separate Git index. It executes the original 4G.4C checkpoint plus its nested historical chain with original hashes, asserting the original 524-path readiness and 344-unchanged-path audit evidence. This executes during both full offline runs.

The current additive guard freezes 534 baseline non-documentation paths and all 136 historical documents, including 18 historical fingerprint manifests. Exactly 27 reviewed production/test/tool paths are SHA-256 pinned. The only extra allowance introduced by this approval is `tests/migration/primary-source.test.ts`; no clinical prompt/model/schema/auth/SQL/accounting-formula/legacy/Becqi file is added to exceptions.

Actual negative tests copy the repository files into a disposable directory, confirm the unmodified copy passes, mutate and restore 17 protected files individually, and require checker rejection each time. They also require rejection of a new unrelated source file and an attempted model-file exception added to the manifest. The real working tree is never mutated by these tests. Existing negative assertions remain in place, supplemented by these stronger end-to-end checks.

## Final validation record

All final production/test/tool changes preceded both complete offline passes. Documentation records the completed results afterward; no historical evidence was overwritten.

| Executed check | Result |
| --- | --- |
| Affected integrity/security/readiness/source tests | 145 passed, zero failures/skips/TODOs |
| npm run test:backend | 667 passed, zero failures/skips/TODOs |
| npm run test:migration | 1,416 passed (749 migration + 667 backend), zero failures/skips/TODOs |
| npm run test:offline — final run 1 | 1,675 numbered tests + four assertion scripts passed, zero failures/skips/TODOs |
| npm run test:offline — final run 2 | 1,675 numbered tests + four assertion scripts passed, zero failures/skips/TODOs |
| npm run typecheck -- --incremental false | Passed |
| node node_modules/typescript/bin/tsc -p backend/tsconfig.json | Passed |
| npm run backend:build | Passed; copied compiled streaming and existing independence/SDK cancellation tests passed |
| node scripts/task2a6-validation.mjs | Production Next build passed: 36 routes, 62 client assets, 30 SSR observations; 35 real Chrome navigation scenarios, zero unexpected destinations/page errors/sensitive storage writes |
| node scripts/migration-primary-stream-fingerprints.mjs | Passed: 534 baseline paths, 27 exact reviewed paths, all 136 historical documents and 18 historical manifests preserved |
| git diff --check | Passed |

The new suites contribute 65 tests: 37 protocol/writer, 24 HTTP/compiled, one real Chrome workflow and three integrity tests. Historical 1,610 tests and four scripts remain protected. Full runs use canonical offline guards and synthetic provider/database transports; no live OpenAI/Supabase or Azure/Vercel deployment occurred.

Exactly 29 changed files: nine production transport files, fifteen test/fixture files, three tooling files and two focused documentation/manifest files. Clinical prompts/models/schemas/services, auth policy, SQL, pricing/accounting formulas, UI components, dependencies/lockfiles, Becqi and thirteen legacy handlers remain unchanged. AST inventory stays at ten known browser fetch sites; only the existing primary call's Accept-bearing fingerprint/line changed.

Final raw command results and negative-mutation evidence are retained outside the repository in the local Task-2A6 evidence directory. The final commit SHA and independently verified remote SHA are returned in the engineering report rather than embedded in their own commit.
