# Task 2A.7 — Dependency security remediation

## Scope and starting checkpoint

Repository TNielsonMD/becquerel, branch `codex/azure-migration-auth-boundary`, initial local/fetched remote `6c6368fc820bf906dc22e28295fc2ad5e542f10d`; clean established `task2a2` checkout. Node 24.21.0, npm 11.19.0. No resets, rebases, application-source edits, cloud deployments, main merge, or subsequent staging work. Initial package/audit/registry evidence and execution logs are outside this repository in the local `Task-2A7` evidence directory.

## Audit and minimal remediation

Initial full and production-only npm audits each reported two vulnerable package entries: Next.js 16.3.7 (critical) and source-map-js 1.2.1 (high). Next was a direct dependency requested as `^16.0.0`. The transitive path was Next → PostCSS 8.5.23 → source-map-js `^1.2.1`. Sharp 0.35.5 already met the image advisory mitigation.

| Advisory | Relevant affected range | Severity | Selected fix |
| --- | --- | --- | --- |
| [GHSA-673q-mjm6-r5xr](https://github.com/advisories/GHSA-673q-mjm6-r5xr) | Next >=16.0.0 <=16.4.0 | Critical | 16.4.1 |
| [GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw) | Next >=16.0.0 <=16.4.0 | Critical | 16.4.1; Sharp >=0.35.5 retained |
| [GHSA-p3m5-59mp-jv5r](https://github.com/advisories/GHSA-p3m5-59mp-jv5r) | Next >=16.0.0 <=16.4.0 | High | 16.4.1 |
| [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | source-map-js >=1.0.0 <1.2.2 | High | 1.2.2 |

The initial audit also contained Next advisories GHSA-3w37-wq28-93x7, GHSA-4jqv-mc3x-m676, GHSA-39w2-rjm5-chcv, GHSA-f87g-xv8r-7p7x, GHSA-mcj8-r9mp-w47p, GHSA-cjq9-62q9-8jv4 and GHSA-h694-7cp9-m8p3, all fixed by 16.3.8 and covered by 16.4.1. These cover cache isolation/poisoning, dev disclosure, metadata routing and image SSRF. Full machine-readable ranges/severities are in the preserved initial audit.

Next 16.4.1 is the smallest reviewed release covering all identified Next findings. The manifest now pins exactly `16.4.1`; npm generated its normal lockfile metadata. A targeted transitive npm update selected source-map-js 1.2.2 without a direct dependency or override. Clean `npm ci` succeeded and verified tarball integrity. Full and `--omit=dev` audits then both exited zero with zero findings at every severity. Installed versions match the lockfile. No audit suppression, force flag, registry/global configuration change or manual checksum editing was used.

## Exact dependency changes

| Package | Before | After |
| --- | --- | --- |
| `@next/env` | 16.3.7 | 16.4.1 |
| `@next/swc-darwin-arm64` | 16.3.7 | 16.4.1 |
| `@next/swc-darwin-x64` | 16.3.7 | 16.4.1 |
| `@next/swc-linux-arm64-gnu` | 16.3.7 | 16.4.1 |
| `@next/swc-linux-arm64-musl` | 16.3.7 | 16.4.1 |
| `@next/swc-linux-x64-gnu` | 16.3.7 | 16.4.1 |
| `@next/swc-linux-x64-musl` | 16.3.7 | 16.4.1 |
| `@next/swc-win32-arm64-msvc` | 16.3.7 | 16.4.1 |
| `@next/swc-win32-x64-msvc` | 16.3.7 | 16.4.1 |
| `next` | 16.3.7 | 16.4.1 |
| `source-map-js` | 1.2.1 | 1.2.2 |

These eleven version changes comprise Next, @next/env, eight platform-specific SWC packages and source-map-js. The Next lock entry also changes its matching compiler/env requirements and Sharp minimum from `^0.35.4` to `^0.35.5`; installed Sharp remains 0.35.5. Root lock metadata mirrors the exact Next pin. No dependency path was added/deleted. React/React DOM, OpenAI, Supabase SDKs, TypeScript, backend packages and browser tooling retain their previous versions and metadata.

## Reachability and compatibility review

The package audit classifies installed versions independently of reachability. This app has no enabled Cache Components or `use cache` directive; that reduces the specific typed-array cache exposure but does not justify leaving Next vulnerable. Its sole Server Action makes the action advisory directly relevant. Image components use local brand assets/static imports; no new remote image configuration or untrusted transformation support was introduced. Source-map processing primarily concerns build tooling in this dependency path, although its packages are classified as production dependencies. A tiny bounded generated map round-trip passed; no exploit maps or RCE/DoS payloads were used.

Reviewed upstream [16.3.8](https://github.com/vercel/next.js/releases/tag/v16.3.8), [16.4.0](https://github.com/vercel/next.js/releases/tag/v16.4.0), [16.4 announcement](https://nextjs.org/blog/next-16-4), [16.4.1](https://github.com/vercel/next.js/releases/tag/v16.4.1) and installed Next guides. Relevant changes include App Router render/route pipelines, Flight/navigation/prefetch behavior, cache revalidation, Server Action errors/redirects, image-cache validation, SWC and production chunks. Cache Components adoption remains opt-in for this existing app; no flags were enabled. The app's declared React versions remain installed unchanged despite framework-internal React updates. Proxy, OAuth callbacks, cookies, redirects, route handlers, fetch/cache settings, CSP/headers and static/dynamic configuration remain untouched. Compatibility is supported by executed behavioral checks rather than generated chunk hash equality. This validates the existing isolated webpack production build path; no Turbopack migration was attempted.

## Server Action review and measured checks

Inventory of production app/lib/components found one action: inline `signOut` in `app/access-denied/page.tsx`. It accepts no clinical input, derives the current session through the existing server client, signs that session out and redirects home. It has no privileged member/database mutation. Anonymous logout is intentionally a harmless operation; this report does not claim an authentication gate that the action does not implement.

Seven synthetic checks ran against actual compiled production Next 16.4.1:

| Submission | Measured result | Effects |
| --- | --- | --- |
| Cross-origin action | 500 | No Auth/database mutation; sanitized response |
| Syntactically valid unknown action | 409 | No mutation; sanitized response |
| Malformed action ID | 400 | No mutation; sanitized response |
| Invalid JSON action body | 500 | No mutation; sanitized response |
| Valid session fetch action | 200 + x-action-redirect `/` | One current-session Auth logout; cookie cleared; no DB mutation |
| Anonymous fetch action | 200 + x-action-redirect `/` | Zero remote Auth calls; zero DB mutation |
| Native multipart logout form | 303 Location `/` | One session Auth logout; zero DB mutation |

Denied synthetic content was absent from responses and captured framework diagnostics. The synthetic dependency fixture permits only the exact internal GET `/` Flight redirect needed by the framework; unexpected destinations remain fatal. All services are synthetic/local, not live Supabase or model providers.

## Clinical, authentication and privacy preservation

No app, component, lib, backend, proxy, SQL or clinical source changed. Hash protection and regression tests preserve Review/Impression prompts/models/reasoning/schemas, Second Look, Learn, Becqi, Library, pricing/accounting, SDK settings, 32-minute deadlines, startup, cancellation, ownership and no-retry semantics. Streaming checks cover NDJSON negotiation/version/admission, authentication before streaming, initial/15-second recurring keepalives, strict terminal frames, 8 MiB limit, no partial-result acceptance, bounded buffering/backpressure, cancellation and legacy JSON compatibility.

Synthetic authentication/security suites cover valid/missing/expired/revoked credentials, refresh, logout/account switching, fresh membership, developer permissions, protected-route denial, OAuth/cookies/redirect behavior and permitted account/profile/preferences/admin handlers. Direct clinical destinations remain the independent backend with no relay, relative fallback or replay. Chrome checks cover the Revisions workspace, Full Review/Impression loading/results/copy/apply/undo, Second Look, Learn, Becqi, Library, profile/settings and developer interfaces.

The production build produced 36 routes and 62 client JS assets. Thirty authenticated HTML/Flight observations and 35 Chrome scenarios passed: zero unexpected dependency attempts, page errors or sensitive storage writes; no server-secret references/values in client assets. Ten **pre-existing deliberately entered legacy query** observations still serialize the synthetic URL marker. This remains a documented legacy boundary limitation, not a new disclosure dismissed as framework output. Existing static authored education findings remain preserved as well. No live identity-provider or deployed ingress claims are made by these local tests.

## Independent backend

Root TypeScript, backend TypeScript and `npm run backend:build` pass. Compiled-copy independence/startup tests pass. The generated backend has 413 build inputs and zero Next/PostCSS/source-map-js/Sharp inputs. Its Node 24 `--conditions=react-server` startup contract is unchanged. Final artifact hashes are in external machine evidence; generated artifacts are not committed. The frontend framework security update does not add a Next runtime dependency to Azure.

## Additive integrity protection

`migration-dependency-fingerprints.mjs` uses immutable 2A.6 commit `6c6368fc820bf906dc22e28295fc2ad5e542f10d`: 545 baseline non-documentation paths, 11 exact approved dependency/test/tool paths, SHA-256 pins including package and lock files. It freezes all 138 historical documents, including 19 fingerprint manifests. No historical checker, source snapshot, manifest or expected hash was rewritten. A strict dependency-delta policy additionally rejects unrelated manifest/lock graph/metadata changes even while sealing.

Four existing test files' current-source invocations now call the additive checker. The existing real-mutation test now targets the current checker and adds dependency/streaming mutations; its original pure comparisons and original historical chain remain. `task2a7-validation.mjs --historical` separately archives immutable 2A.6 with a private Git index, runs the original 2A.6 checker and all three original integrity tests unchanged, including their older historical chain and real negative mutations. The original 2A.6 validation script is itself unchanged and protected.

Disposable-copy mutations reject protected Review/Impression prompts, models, schemas, bearer auth, SQL, usage/cost, legacy endpoints, Becqi, Learn, backend app, streaming protocol/parser/transport and historical evidence. Additional assertions reject unrelated React/OpenAI/Supabase versions, arbitrary locked package versions/new dependency paths, unexpected sources and attempts to widen either historical or current manifest exceptions. Repository source is never mutated for negative testing.

## Validation results

- Final offline run 1: 1,679 numbered tests + four assertion scripts; zero failures, skips, TODOs or subprocess diagnostics. Results `/tmp/2a7-offline-accepted-1.json`.
- Final offline run 2: 1,679 numbered tests + four assertion scripts; zero failures, skips, TODOs or subprocess diagnostics. Results `/tmp/2a7-offline-accepted-2.json`.

Commands executed: `npm ci`; `npm run test:backend` (667/667); `npm run test:migration` (753 migration + 667 backend); `npm run test:offline -- --results /tmp/2a7-offline-accepted-1.json` and separate run 2; `npm run typecheck -- --incremental false`; `node node_modules/typescript/bin/tsc -p backend/tsconfig.json`; `npm run backend:build`; `node scripts/task2a7-validation.mjs` (isolated production webpack build + Chrome + seven actions); `node scripts/task2a7-validation.mjs --historical` (original checker + 3/3 original tests); `node scripts/migration-dependency-fingerprints.mjs`; `git diff --check`. Browser commands use the installed Playwright-core module override and Chrome; no browser/test package changed.

Current overlay SHA-256: `9d436f945481d631fa0d697ff2e54736ccb6e5a9f1737cc8cc6b518261c9c5d6`.

## Failures and corrections

No clinical/application regression required a source change. Early new-test failures were fixture/API assumptions: Sharp does not export its package.json subpath, so installed versions are read from package files; malformed versus valid-but-unknown action IDs require distinct 400/409 expectations; fetch redirects use successful 200 Flight + x-action-redirect whereas native forms use 303; React native actions use multipart encoding, not urlencoded submissions. Each correction was checked against installed framework implementation and retained sanitized-response/zero-mutation assertions. The synthetic server gained only exact logout and internal redirect stubs; its unexpected-call guard remains active. A local evidence-copy path typo was corrected outside the repository. Final validations use the corrected fixtures. No assertions were suppressed or skipped.

## Exact changed-file inventory

- `package.json`
- `package-lock.json`
- `scripts/migration-dependency-fingerprints.mjs`
- `scripts/task2a7-validation.mjs`
- `tests/migration/dependency-security.test.ts`
- `tests/migration/dependency/next-actions.mjs`
- `tests/migration/boundary-audit.test.ts`
- `tests/migration/boundary-guard.test.ts`
- `tests/migration/cutover-readiness.test.ts`
- `tests/migration/primary-stream-integrity.test.ts`
- `tests/migration/security-hardening.test.ts`
- `docs/azure-migration/task2a7-dependency-fingerprints.json`
- `docs/azure-migration/TASK2A7_DEPENDENCY_SECURITY_REMEDIATION.md`

## Deployment gate and next milestone

This checkpoint patches validated source/lock dependencies, not a deployed service. Existing deployments retain their installed versions until a separately approved rebuild/deployment. No Azure/Vercel deployment, main merge, production configuration change, Supabase staging setup or Task 2B was performed. Known legacy direct-query serialization and broader historical cutover gates remain documented. Recommend isolated Supabase staging preparation next, subject to separate authorization; do not begin it here. The final commit and independently fetched remote SHA are reported in the conversation to avoid a self-referential commit hash in this file.
