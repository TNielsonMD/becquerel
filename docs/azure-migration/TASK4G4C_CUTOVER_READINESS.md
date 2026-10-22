# Task 4G.4C — legacy retirement readiness and safe cutover preparation

## 1. Scope, authority and checkpoint

Date: 2026-10-22, America/Chicago. Repository `TNielsonMD/becquerel`; branch `codex/azure-migration-auth-boundary`; local and independently fetched remote starting SHA `aa3b5255479d88ad501b6681b8215dadb3bb8d8e`. Existing migration checkout `task4g2-resume` was clean; the unrelated dirty top-level main checkout is preserved. Starting 4G.4B guard passed. Baseline full offline execution passed 1,572 numbered tests plus four assertion scripts, zero failures/skips/TODOs.

**No retirement is authorized in Phase 1.** This task supersedes the earlier planned 4G.4C activation scope. Every existing legacy handler, proxy, frontend transport, model, schema, SQL/auth/pricing implementation and production setting remains unchanged. No active gate, mandatory request, deployment, domain change, secret removal/rotation or user disruption is introduced. Only tests, validation tools and documentation change. Executable future designs live under `tests/migration/audit4g4c`; production imports none of them.

## 2. Phase 1 completion versus Phase 2 activation

Phase 1 can close when readiness deliverables and local regressions pass while both existing paths remain functional. This does not establish deployed safety or authorize clinical production cutover. Phase 2 is Azure staging and controlled cutover; Phase 3 is the PHI scrubber; Phase 4 is Reporting Signature; Phase 5 is private-beta readiness. Historical reports retain their earlier phase labels; this current roadmap controls future work.

The new client already has nineteen sensitive independent-backend destinations. The old thirteen cookie endpoints remain executable intentionally, including on this branch and through protected staging. Existing users and historical clients are not forcibly blocked now. A protected staging deployment with intact legacy handlers is deliberate until staging acceptance and separate retirement authorization.

## 3. Complete current legacy matrix

The field-level [machine matrix](audit-4g4c/legacy-retirement-matrix.json) records each source hash, exact methods, cookie/active-member auth, additional permission, parsing/schema behavior, provider operations, DB reads/writes, accounting, response contract, new-client destination, stale-client effect and future method response. Current exports are checked against the inventory; all thirteen current handlers execute successfully with synthetic external-I/O fixtures. These are actual source handlers, not simulated future rejections.

| Active legacy route | Methods | Existing processing and side effects |
| --- | --- | --- |
| `/api/review` | POST | Bounded report/options; Review/Second Look service, OpenAI, owned persistence RPC and after-response request/model accounting |
| `/api/impression` | POST | Strict bounded report; independent Impression generation/reconciliation and after-response accounting |
| `/api/becqi` | POST | Bounded question/history/case context; DB-backed lease, resources, progressive NDJSON model stream, cleanup/terminal accounting |
| `/api/learn` | POST | Canonical topic keys; topic cache/generation, readings/mappings, embeddings where needed, after-response accounting |
| `/api/feedback` | POST | Strict exposure/event/rating; ownership-enforcing feedback RPC; no clinical generation |
| `/api/analytics/events` | POST | Allowlisted event/optional topic or owned exposure; sensitive interaction upsert |
| `/api/radiographics/search` | POST | Bounded free-text query; embeddings and catalog retrieval |
| `/api/saved-topics` | GET, POST, DELETE | Owned keys/rows; strict save/delete, canonical Becqi metadata or bounded Learn prose |
| `/api/saved-articles` | GET, POST, DELETE | Owned keys/save/delete; catalog lookup or numeric-PMID resolution; external URL canonicalization retained |
| `/api/developer/database` | PATCH | Cookie member + developer/mapping rights and same-origin mutation policy; strict action/version/confirmation; catalog/taxonomy writes |
| `/api/developer/second-look` | GET, POST, PATCH, DELETE | Developer corpus/taxonomy read/edit, purge preview and confirmed purge; existing safe error/uncertainty contract |
| `/api/radiopaedia-mappings` | PATCH | Separate mapping permission; strict verify/reject/edit; normalization before DB update |
| `/api/developer/model-pricing` | POST | Developer permission; strict pricing/version payload; shared conditional backfill and existing uncertainty semantics |

All use cookie `getUser` and fresh active membership before clinical processing, with the additional permissions shown. Existing validation, errors, SQL/RPC arguments and accounting order are preserved; the table is not a replacement schema. GETs do not parse a body. Nonprimary operations do not acquire new after-response clinical work except where their shared service already does so; pricing updates historical usage synchronously.

Current relative APIs outside this retirement list remain `/api/preferences` GET/PATCH and `/api/developer/members` GET/POST/PATCH, plus auth/OAuth/account provisioning and sign-out. They are personal account administration, not permission to process clinical data on Vercel. Backend-only replacements also include GET `/api/library`, `/api/developer/database/catalog`, `/api/developer/database/article`, `/api/developer/database/topic`, `/api/developer/member-analytics`, `/api/developer/console`, `/auth/me`, and `/health`. The first six complete the nineteen sensitive operations; auth and health are separate. Health is shallow liveness, not proof of provider/database readiness.

## 4. Future rejection-only contract

**Phase 2 specification and isolated simulation only:** replace the thirteen adapters with modules importing only the fixed response helper. Explicitly export all seven supported Next method functions to avoid unintended framework-generated GET/HEAD/OPTIONS behavior.

| Method/category | Proposed response | Reason |
| --- | --- | --- |
| Each formerly exported clinical method | 410 JSON `clinical_endpoint_retired`, fixed copy/update guidance | This route is permanently retired; old writes must not be retried or relayed |
| Existing GET reads/polling | Same fixed 410, never a successful empty collection | Aware UI retains existing work and shows update guidance rather than interpreting empty data as deletion |
| HEAD | 410 with no body | Explicit inert probing, even for previously POST-only paths |
| OPTIONS | 204, no body, `Allow` original methods plus HEAD/OPTIONS | Effect-free method discovery; no credentialed/wildcard CORS or automatic relay |
| Other supported method | 405 fixed JSON and `Allow` | Preserve meaningful distinction from a formerly supported operation |

Every response has `Cache-Control: no-store, max-age=0`. No Location, Set-Cookie or Retry-After is returned. Do not parse JSON/text/form/stream, inspect session cookies, authenticate, instantiate provider/DB clients, schedule `after`, emit sensitive telemetry, redirect, proxy or automatically retry. Fixed messages never interpolate submitted data or raw exceptions. A new rejected request says nothing about a previously accepted operation: prior completion may remain uncertain.

410 is the simulated legacy contract. 426 is reserved for a future **Azure capability gate**, if authorized: fixed `client_upgrade_required`, `Upgrade: Becquerel-Clinical/<required capability>` and no-store, after effect-free CORS but before body/model/DB work. It is not a redirect and is not installed or claimed tested on Azure here. The metadata endpoint itself should return 200 with a bounded policy, so a client can discover requirements before clinical submission. Phase 2 must test the real 426 adapter and exact CORS header additions if adopting it.

## 5. Exact future proxy and normalization exclusions

Current `proxy.ts` matches legacy APIs; `lib/supabase/proxy.ts` invokes session-refresh `getClaims`. Neither changes here. The future matcher excludes exactly the thirteen canonical paths, with an optional trailing slash; arbitrary query values are irrelevant to path matching. `/api/review-extra`, `/api/review/child`, account APIs and authenticated frontend pages remain matched. Do not use a blanket `/api` exclusion.

`futureProxyMatcher` in the isolated retirement fixture is the executable proposed pattern. In Phase 2 emit its **literal string** into `proxy.ts` config (Next requires statically analyzable matcher values). Keep general `updateSession` authentication for legitimate pages. The installed experimental test utility still exports `unstable_doesMiddlewareMatch` even though its bundled guide uses the newer proxy name; tests use the actual installed export.

The disposable retirement build also tests `skipTrailingSlashRedirect: true` in its copied Next configuration. This prevents body-preserving framework slash redirects for retired requests. Any future activation must review that config change and rerun frontend/auth navigation; it is not applied to this branch. Probe canonical/trailing paths, queries, encoded/noncanonical forms, aliases and platform redirects on the actual deployment before sign-off. Unit path matching is not a claim about every platform normalization rule.

## 6. Compatibility identity and protocol

The executable policy is intentionally isolated; integrating an unprovisioned endpoint would add an unsafe dependency now. Phase 2 should publish a fixed public, nonclinical GET `/clinical-compatibility` from the validated API origin. Proposed body: exact fields `schema`, monotonic `epoch`, numeric `minimumCapability`, `mode` (`observe`/`enforce`) and `expiresAt`. Fixture schema is 1, capability is numeric 1–1000, response is capped at 1 KiB and freshness at 120 seconds. These are proposed protocol bounds, not new clinical timeouts.

Use a pinned build SHA for local diagnostic display and a fixed clinical capability number in the aware release. Do not send the SHA, user ID, report, topic, usage, session/turn or result with a compatibility check. Requests omit cookies, Authorization, request bodies and referrers; reject redirects; use no-store, a bounded deadline and an exact HTTPS API origin. IP/platform request metadata still exists and requires logging review; “nonclinical” does not mean anonymous.

Inactive policy performs **zero requests** and never blocks. In the future, arm only after endpoint provisioning, protected-browser tests and authorization. Observe mode can notify without blocking. Enforced incompatible, unavailable, stale, malformed or rolled-back policy blocks **new** sensitive actions while preserving the page. Same-session epoch checks reject an older policy; metadata state needs no clinical persistence. Phase 2 must verify clock/freshness behavior and keep unavailable checks distinct from a membership denial.

Frontend gating is advisory against arbitrary clients. Future server enforcement requires a fixed capability header on every sensitive Azure operation, an exact CORS-header update across all six families and source/transport regression tests. Do not trust a version header as authentication. Bearer identity, membership, ownership and permissions remain authoritative after compatibility admission. Existing unsignaled clients cannot acquire this logic retroactively.

## 7. Unsaved work and operation transitions

Notify clearly when an update is required. Keep report editor text, completed Review/Impression outputs, Becqi conversation and unsaved educational work available in current transient memory. Let users copy each before deliberate reload. No automatic refresh, forced navigation, transcript clearing, localStorage/sessionStorage export or new DB storage is permitted to preserve work. Reload/new tabs can discard transient state and the message must say so.

Block incompatible new Review/Impression/Becqi/Learn/search/save/developer mutations consistently; retain copy/read controls and existing safe account actions. Do not make a blocked action appear submitted. Ordinary compatibility updates do not cancel already accepted work: allow valid owned completion to remain copyable, or expose an uncertain/interrupted outcome if the user stops or transport fails. Reuse existing request-owner/generation guards when integrating; an old completion must never attach to a new case/user. No automatic retry/replay on policy change, outage, reload or rollback, and no assertion that cancellation rolled back provider/DB effects.

The isolated reducer/browser tests cover inactive → pending → update-required → valid completion, unavailable policy, explicit stop/uncertainty, duplicate submit fencing, copy controls and deliberate reload confirmation. They model the proposed UX, not an integrated or enforced production gate. The actual app's existing ownership/cancellation tests remain unchanged and active.

## 8. Historical/preview deployment procedure

[Deployment controls](audit-4g4c/deployment-controls.json) supplies an operator inventory schema. No live Vercel project, alias, protection mode, plan or bypass configuration was inspected or changed.

1. In authorized Phase 2, identify project/team and export **all pages** of production, retained production, preview and branch deployments. Record deployment IDs, commit/digest, date, generated URL, project/custom/branch/hash aliases, protection scope and bypass/share/automation access. Correlate each artifact with clinical handler availability; unknown artifacts remain unsafe until inspected.
2. Establish the current production mapping. Keep it working until Azure acceptance. A new alias does not modify an immutable historical artifact or already-loaded JavaScript. Inventory bookmarked/generated URLs and cached assets separately.
3. After authorized retirement, restrict reachable historical/preview deployments using controls actually available to that account, or remove obsolete deployments after preserving approved audit/rollback metadata. Verify default domains, generated URLs, custom aliases, share links and bypass credentials individually. Do not assume production-alias reassignment protects old URLs.
4. Probe safe synthetic anonymous/cookie requests against every reachable clinical path. Correlate with provider, DB and accounting observations to prove clinical execution stops. Inspect edge/function/APM logging and retention without persisting bodies, bearer/session/OAuth values or case query strings. Verify account/auth pages still work.
5. Record operator, timestamp, tested artifact/domain, observed denial/retirement response and side-effect counters. Recheck after alias/protection changes and after cutover; leave every unverified deployment as a release blocker.

Vercel documents selectable deployment-protection scopes and methods; account availability and the actual protected URL set must be verified during Phase 2. [Deployment Protection](https://vercel.com/docs/deployment-protection), [Managing Deployments](https://vercel.com/docs/deployments/managing-deployments).

Residual risk: arbitrary stale or malicious clients can still submit to a public Vercel URL before application rejection. Retirement prevents clinical application processing; platform restrictions can reduce receipt but do not establish absolute zero edge receipt. Loaded old clients without signaling may show only their existing generic error. Never promise remote replacement of their JS or preservation behavior that was not tested for that release.

## 9. Environment and credential separation

The [38-name inventory](audit-4g4c/environment-inventory.json) lists source consumers and Azure/Vercel responsibilities, without values. No environment file or deployed secret was read. Public backend origin and Supabase publishable/anon keys are not clinical server credentials.

Keep all currently required secrets until accepted cutover. Azure needs the clinical OpenAI key, matching Supabase project/public verifier configuration, privileged server DB capability and existing model/operational settings. Protected frontend integration changes only its build-time API origin. After retirement and historical consumer restrictions, remove clinical OpenAI credentials from Vercel under explicit authorization and verify provider access is no longer possible there. Missing OpenAI credentials can trigger existing mock behavior; key removal alone neither retires handlers nor prevents DB processing.

Vercel still needs privileged account capability for authorized account/profile/preferences/member administration and OAuth provisioning. Do not indiscriminately delete or rotate `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` or public identity configuration. Map account consumers and separately review privilege splitting; shared credential rotation affects Azure and legitimate account flows. CLI ingestion/enrichment settings and optional NCBI credentials have separate consumers and must not be removed based on an assumption that all provider configuration is clinical runtime.

## 10. Controlled cutover stages A–F

The prioritized [Phase 2 handoff](PHASE2_AZURE_STAGING_HANDOFF.md) is the execution checklist. No stage is performed here.

| Stage | Required action and exit evidence |
| --- | --- |
| A — Azure staging | Provision approved isolated Linux App Service/runtime/artifact/secrets; validate health, real getUser/membership/permissions, DB/OpenAI synthetic integrations, limits, streaming, accounting, concurrency, logging, cancellation/drain |
| B — protected frontend | Deploy a protected validated frontend with direct staged origin; test every feature. Keep all thirteen legacy handlers intact and leave production unchanged |
| C — staging acceptance | Sign off identity/origins/CSP, clinical synthetic response quality, latency/capacity, timeouts/idle/shutdown, ownership/RLS, PostgreSQL races, pricing, failure semantics, no fallback and rollback rehearsal. An HTTP 200 is insufficient |
| D — transition preparation | Prepare aware release, metadata endpoint, disabled/observe policy and measured adoption interval; test unsaved-work UX and unsignaled-client limitations. Obtain activation approval; do not silently force old users off |
| E — authorized production cutover | Deploy accepted Azure artifact/config and compatible direct frontend; verify all nineteen paths and account flows. Allow approved adoption interval; then activate approved enforcement, inert legacy handlers, exact proxy/normalization exclusions and historical restrictions. Remove only mapped clinical credentials after draining/verifying consumers |
| F — verification/monitoring | Test new clients and stale tabs, explicit rejections, no clinical effects/fallback/replay, copyable work, accounting/usage/cost, account flows, old domains, error/latency/capacity and rollback readiness |

The existing Review/Impression post-auth budget is **32 minutes**, preserving SDK timeout/retries. App Service ingress may not sustain an idle synchronous JSON operation that long. Microsoft documents an approximately 240-second Linux response/idle limit. This is a **release-blocking measured mismatch**, not a presumed compatible configuration. [Microsoft timeout guidance](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/web-request-times-out-app-service).

Measure actual long silent reasoning, first-byte and inter-chunk stalls through the exact TLS/custom-domain/ingress path. Application socket extensions do not extend platform limits. Source authentication budget is 10s; Learn/pricing 180s, Becqi up to 240s and shutdown grace 15s also require actual ingress/drain validation. If incompatible, stop at C and separately authorize a hosting/protocol solution; do not silently shorten clinical SDK timeouts/retries or claim a heartbeat solves nonstreaming JSON semantics.

## 11. Azure-only rollback

Before E, retain digested **validated** Azure artifact(s), matching direct-only frontend artifact(s), source SHA/lockfile, environment-name/value references in the secret manager, public origin/CORS/CSP settings, capability/epoch compatibility and a documented operator. SQL is unchanged here; do not assume future schema rollback is safe.

On regression freeze new clinical admissions via a separately staged/approved safe-maintenance mode while leaving copyable workspace/account access. Restore the prior validated Azure slot/artifact and compatible direct frontend. Verify health plus real auth, all sensitive feature families, stream/cancel, ownership/accounting, no duplicate generation and no Vercel fallback before reopening. Keep epoch/version requirements compatible with the rolled-back release; do not reduce them blindly to admit unknown old clients. If Azure cannot recover, keep clinical operations unavailable and preserve copy guidance. Do not automatically retry uncertain requests.

After retirement, **never** restore an old Vercel clinical build, re-enable a handler, relay/redirect report POSTs through Vercel or restore an old relative-API frontend as rollback. Pre-cutover existing production continuity is the deliberate state until E, not a permitted post-retirement rollback. Deployed slot/front-end rollback and maintenance admission remain **NOT VERIFIED** until Phase 2 rehearsal; there is no current production maintenance/version mechanism added by this task.

## 12. Isolated retirement execution evidence

The pure fixture accepts only a method and never inspects a body, headers or cookies. Request-access tripwires, a >1 MiB unread in-memory body and the exact method matrix cover all thirteen paths. Actual loopback HTTP covers anonymous/session-cookie, synthetic content, malformed JSON, oversized declared/partial bodies, unsupported methods, HEAD/OPTIONS and disconnected clients. A complete oversized body can receive an early connection reset at the transport boundary; the simulation separately proves the full in-memory body is untouched and an oversized declared body is rejected without completion. It does not certify Vercel ingress buffering or edge logs.

A separate disposable **production Next build** emits the future inert handlers, literal proxy matcher and no-slash-redirect config, then executes 208 HTTP checks across all thirteen paths with/without cookies and with partial oversized bodies. It asserts no auth/database effects, no unexpected dependency calls, no redirect or session-cookie issuance. Its normal browser suite still passes. All replacements/config changes are confined to automatically removed temporary source/build copies. Current-source Next evidence and future simulation evidence have distinct filenames and labels.

No simulation counter or 410 result means that the real branch is retired. `future-next-retirement.json` is explicitly simulation-only; current handler success is separately recorded in `legacy-compatibility.json`.

## 13. Current legacy compatibility and regression evidence

Thirteen new integration cases invoke the actual current adapters with existing cookie-auth/provider/Supabase boundary doubles, not new rejection modules. They verify anonymous denial before parsing, successful current operations, Review/Impression provider execution, Becqi delta/done, Learn, feedback/search, all saved-resource methods, developer mutation, corpus read/preview/edit/purge, mapping and pricing. Existing full suites independently retain schemas, permissions, SQL, failure/cancellation/accounting and direct transport coverage.

The historical Learn fixture race was reproduced in a disposable copy by allowing the already-scheduled effect to settle between clearing and refilling. Clearing private topic memory makes the existing Learn effect select Learn; the old immediate second fill then targets a hidden editor. The new wrapper waits for that visible transition and explicitly reselects Review before entering Case B. It still clears the report, cancels the pending topic and asserts no late topic result. No production change, timeout inflation, skipped test or historical fixture edit was used. Both current and future Next/Chrome runs pass 35 scenario groups after this synchronization.

The separate backend command also exposed a compiled Becqi fixture race under concurrent validation load: its cancellation and timeout requests shared a 100ms backend deadline. A disposable reproduction delayed cancellation by 150ms and observed `timeout` where `interrupted` was expected. The correction separates normal, cancellation and timeout child scenarios; cancellation uses the normal production-sized fixture budget while the deadline child retains the original 100ms assertion. The same injected delay now passes. All stream/lease/accounting assertions remain, with an additional timeout-ledger check. Only two existing test files change; no production timeout/retry changes or excluded tests. Both full offline runs are repeated after this correction.

## 14. F006 public educational asset decision

**Approved narrowly for the reviewed current developer-authored generic education bytes.** Nine static Learn topics, generic association/checklist rules, canonical key aliases, public reference registry and authored mock examples contain generic medical teaching/code, with no patient, user-linked or case-derived dataset embedded. Reviewed source paths and SHA-256 hashes are in `education-policy.json`; current build still has the two previously detected education-identifier chunks. The older heuristic counted chunks containing an identifier, not two independently proven patient-data leaks.

Public generic educational material may be in static frontend assets when it has no case-derived, PHI, user-sensitive or confidential content. Keep it there; no requirement to move these seeds to Azure was found. This approval does **not** make runtime report matching, a selected topic, generated/mock result, saved prose, catalog-derived private content, request URL or RSC payload public. Future changes require the same content review. Source review is bounded to current frozen bytes and does not certify deployed content or de-identification.

## 15. Findings and roadmap ownership

| Finding | Current decision |
| --- | --- |
| F001/F002 | Prior corrected new-client navigation PASS preserved; old URL receipt/deployed behavior still requires Phase 2 controls |
| F003/F005/F009 | Prior narrowly tested local PASS preserved; deployed egress/logging/ingress behavior NOT VERIFIED |
| F004 | OPEN — Phase 3 PHI scrubber/privacy validation; bounded free text is not PHI-free |
| F006 | Approved current public generic-education policy/source scope; deployed assets remain to be checked |
| F007 | OPEN — compatibility/deployment strategy and isolated UX prepared; actual activation/old-client controls deferred to Phase 2 |
| F008 | OPEN — thirteen executable handlers intentionally remain; retirement prepared/simulated, actual closure requires Phase 2 |

Original finding records, severity counts, historic verdict and prior remediation entries remain intact. A new `task4g4cReadiness` property records the policy/readiness decisions; plans do not close F007/F008. Passing synthetic staging does not authorize patient PHI processing or private beta. Appropriate privacy/compliance controls, clinical evaluation and later Reporting Signature/private-beta gates remain explicit.

## 16. Handoff, integrity and final execution record

The practical staging plan includes infrastructure inputs, exact artifact/startup, all environment names, test matrix, acceptance owners, activation dependencies and rollback evidence. Unknown resource IDs, domains, tenant/plan settings, secrets and deployment protection state are **not invented**.

The additive checkpoint is needed because the prior exact guard correctly rejects new tests/tooling. It freezes all **524** baseline non-documentation paths and permits only **15 exact test/tool paths**, with **zero production deltas**. All eighteen historical fingerprint manifests and 55 prior audit evidence/manifests remain byte-identical. Historical checkers run unchanged at `aa3b525` and their original archives. New negative assertions reject production/proxy drift and widened exceptions. This preserves the complete active implementation rather than creating another clinical exception layer.

Final command results, source commit, diagnostic corrections and both expanded offline runs are in `audit-4g4c/validation.json`. The final completion commit and independently verified remote SHA are returned in the development chat so this document does not contain a self-referential hash.


## 17. Final local execution and Phase 1 decision

Validated implementation commit: `7881688310cad727eee9862f9ec4ba96fd009a37`. Initial pushed WIP: `f3c2646b44d5d5f11bcaff5d0e6e2200b1c1a48a`; the subsequent test-only correction checkpoint is the validated implementation above. All final required suites follow that correction; no production source change occurred anywhere in this task. Final commit is documentation/evidence only.

| Executed command/check | Result |
| --- | --- |
| `npm run test:backend -- --results /tmp/4g4c-backend-final.json` | PASS — 643, including copied compiled standalone modes |
| `npm run test:migration -- --results /tmp/4g4c-migration-final.json` | PASS — 1,351 (708 migration + 643 backend) |
| `npm run test:offline -- --results /tmp/4g4c-offline-final-1.json` | PASS — 1,610 numbered tests + four assertion scripts |
| `npm run test:offline -- --results /tmp/4g4c-offline-final-2.json` | PASS — 1,610 numbered tests + four assertion scripts |
| New focused readiness/legacy/compatibility tests | PASS — 38; all retained in final migration stage |
| `npm run typecheck -- --incremental false` | PASS |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json` | PASS |
| `npm run backend:build` | PASS |
| `node scripts/migration-frontend-build.mjs` | PASS — existing isolated production frontend build |
| `node --import tsx scripts/migration-destinations.ts` | PASS — ten known sites, zero new/changed, nineteen sensitive direct paths |
| `node scripts/audit4g4c/checkpoint.mjs` | PASS — 524 baseline paths, fifteen exact tests/tools, zero production deltas, 55 preserved historical artifacts |
| `node scripts/audit4g4c/historical.mjs` | PASS — original 4G.4B/4G.4A/audit/pricing archives |
| `node scripts/audit4g4c/navigation.mjs` | PASS — actual current production Next + Chrome |
| `node scripts/audit4g4c/navigation.mjs --retirement-build` | PASS — isolated future Next + 208 retirement HTTP checks + Chrome |
| `git diff --check` | PASS |

Both final complete runs have **zero failures/skips/TODOs**, with 708 migration + 643 backend + 259 other numbered tests and four scripts. The existing browser module override and installed Chrome were used; missing tooling fails rather than skips. Outbound preloads remain unchanged. No live OpenAI/Supabase, patient data or cloud resource was used.

Current and future production-Next runs each built 36 routes/62 client assets and inspected 30 HTML/Flight responses: twenty new-safe responses marker-free, ten explicitly legacy-query echoes retained as an acknowledged Phase 2 gate. Each Chrome run passed 35 scenario groups; their sanitized trace sizes were 920 and 916 (timing/prefetch can vary). Both had zero unexpected destinations, page errors or sensitive storage writes; the current trace has zero new-client URL/body/header/response markers. Current hardening and direct-transport evidence is copied under new 4G.4C filenames, preserving original artifacts.

Diagnostic attempts are retained as bounded descriptions/booleans in `fixture-reproductions.json`, including the initial fixture setup corrections and the separate 642/643 backend run that exposed the compiled cancellation race. After separating that fixture, the same injected delay passes and the complete required runs all pass. No test was removed or production timing relaxed.

**Phase 1 decision: PASS for local code migration and retirement readiness.** Thirteen existing Vercel handlers remain functional. F007/F008 require actual Phase 2 activation/validation, not a plan-based closure. No deployment, main merge, active gate, secret/configuration change or Phase 2 action occurred. This is not deployed cutover, PHI/compliance or private-beta approval.


## 18. Complete changed-file inventory

All paths are relative to the migration checkout. No production file changes.

Test/tool paths:

- `scripts/audit4g4c/checkpoint.mjs`
- `scripts/audit4g4c/historical.mjs`
- `scripts/audit4g4c/navigation.mjs`
- `tests/migration/audit4g4c/compatibility-entry.tsx`
- `tests/migration/audit4g4c/compatibility.ts`
- `tests/migration/audit4g4c/http.ts`
- `tests/migration/audit4g4c/retirement.ts`
- `tests/migration/backend/compiled-becqi-fixture.cjs`
- `tests/migration/becqi-backend.test.ts`
- `tests/migration/boundary-audit.test.ts`
- `tests/migration/boundary-guard.test.ts`
- `tests/migration/cutover-compatibility-browser.test.ts`
- `tests/migration/cutover-readiness.test.ts`
- `tests/migration/legacy-compatibility.test.ts`
- `tests/migration/security-hardening.test.ts`

Documentation/evidence paths:

- `docs/azure-migration/CLINICAL_DATA_BOUNDARY.md`
- `docs/azure-migration/MIGRATION_ACCEPTANCE.md`
- `docs/azure-migration/PHASE2_AZURE_STAGING_HANDOFF.md`
- `docs/azure-migration/TASK4G4C_CUTOVER_READINESS.md`
- `docs/azure-migration/TEST_RESULTS.md`
- `docs/azure-migration/audit-4g3/findings.json`
- `docs/azure-migration/audit-4g4c/baseline-validation.json`
- `docs/azure-migration/audit-4g4c/compatibility-browser.json`
- `docs/azure-migration/audit-4g4c/current-hardening-browser.json`
- `docs/azure-migration/audit-4g4c/current-hardening-http.json`
- `docs/azure-migration/audit-4g4c/current-hardening-logging.json`
- `docs/azure-migration/audit-4g4c/current-transport-evidence.json`
- `docs/azure-migration/audit-4g4c/deployment-controls.json`
- `docs/azure-migration/audit-4g4c/education-policy.json`
- `docs/azure-migration/audit-4g4c/environment-inventory.json`
- `docs/azure-migration/audit-4g4c/evidence-index.json`
- `docs/azure-migration/audit-4g4c/fixture-reproductions.json`
- `docs/azure-migration/audit-4g4c/future-navigation-browser-evidence.json`
- `docs/azure-migration/audit-4g4c/future-navigation-runtime-evidence.json`
- `docs/azure-migration/audit-4g4c/future-next-retirement.json`
- `docs/azure-migration/audit-4g4c/legacy-compatibility.json`
- `docs/azure-migration/audit-4g4c/legacy-retirement-matrix.json`
- `docs/azure-migration/audit-4g4c/navigation-browser-evidence.json`
- `docs/azure-migration/audit-4g4c/navigation-runtime-evidence.json`
- `docs/azure-migration/audit-4g4c/retirement-http.json`
- `docs/azure-migration/audit-4g4c/route-integrity.json`
- `docs/azure-migration/audit-4g4c/source-checkpoint.json`
- `docs/azure-migration/audit-4g4c/validation.json`
