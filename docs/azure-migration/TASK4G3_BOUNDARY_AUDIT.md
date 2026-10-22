# Task 4G.3 — comprehensive Vercel clinical-data boundary audit

Audit date: 2026-10-21, America/Chicago. Repository: `TNielsonMD/becquerel`, branch `codex/azure-migration-auth-boundary`. Starting local and fetched remote SHA: `00344340863f0fac996dcd2ee23b4203abfd51f8`. This is an audit of source and isolated local execution, not a production deployment assessment.

## A. Executive summary

The nineteen sensitive browser API destinations resolve directly to the independent backend and have no Vercel API fallback. That result does **not** establish the broader clinical-data boundary: actual Learn navigation sends clinical-derived topic keys to Vercel, and developer searches/filter values reach Vercel URLs and HTML/Flight serialization. These are **F001/F002, High**, and block an unqualified source-level isolation claim.

The audit found **0 Critical, 2 High, 5 Medium, 1 Low and 1 Informational** findings. A separate backend shutdown CORS defect was reproduced without changing it. Thirteen legacy sensitive Vercel API handlers remain expected pre-cutover exposure. No production behavior was modified or hidden to make tests green.

The audit deliverables and required local validation are complete. Findings remain open. Proceed with the planned remediation and 4G.4 retirement work; do not authorize clinical cutover on this evidence alone.

## B. Git and execution environment

The clean migration checkout is `Initial Repo/task4g2-resume`; the unrelated dirty top-level main checkout remains untouched. Fresh fetch confirmed the supplied 4G.2 SHA was still remote HEAD. macOS Darwin 25.5.0 arm64, Node 24.21.0, npm 11.19.0, installed Next 16.3.7 and React 19.3.0 match existing locked dependencies. Chrome 156.0.8078.48 and bundled Playwright Core 1.62.1 supply rendered tests. No dependency or lockfile changed.

Loopback listeners and Git work with the established permission outside the execution sandbox. HTTP/browser runs retain the repository's outbound-blocking preloads. Existing credentials/environment files and live vendor deployment settings were not inspected. No infrastructure, domain, active user, live pricing operation, schema or production service changed.

## C. Methodology and evidence levels

E1: independently inspected application entrypoints, helpers, side effects and installed framework behavior. E2: TypeScript AST enumerates 239 production TS/TSX files, 37 Next file entrypoints, 166 DB access sites, 68 environment reference sites, 92 browser-reachable modules and 33 browser transport/navigation/logging surfaces. The existing ten-fetch-site guard is retained, but is not treated as full data-flow analysis.

E3: executed server page/layout functions and legacy adapters with synthetic external I/O; captured only marker-match booleans. E4: actual listening independent-backend CORS/auth checks for nineteen sensitive paths; full existing copied compiled backend tests; an isolated **production Next build** serving twenty authenticated HTML/Flight responses. E5: real Chrome uses production transport helpers for all nineteen backend paths, actual Report/Impression/Profile/Learn/database/citation components, synthetic identity and controlled response fixtures. Next Link/router and image boundaries are substituted in the small Chrome fixture; actual framework Flight behavior is independently tested in the built Next server. E6: **not performed**.

The import graph is conservative dependency reachability, not proof every export executes. Developer authorization imports a catalog module with clinical dependencies; actual SSR execution only reads account/preference projections. Clinical query serialization is nevertheless a demonstrated execution effect.

## D. Complete endpoint inventory

The full field-level [endpoint inventory](audit-4g3/endpoint-inventory.json) covers every source entrypoint, proxy, sign-out action, generated metadata/error entrypoint, and all 21 independent paths. It records methods, auth/permission, input/output, tables/RPCs, provider calls, classification, destination and audit status.

| Next API | Methods | Class / current new-client destination |
| --- | --- | --- |
| `/api/review` | POST | A/B/C; backend; legacy Next remains |
| `/api/impression` | POST | A/C; backend; legacy Next remains |
| `/api/becqi` | POST | A/B/C streaming; backend; legacy Next remains |
| `/api/learn` | POST | B/C; backend; legacy Next remains |
| `/api/feedback` | POST | B/C; backend; legacy Next remains |
| `/api/analytics/events` | POST | B/C; backend; legacy Next remains |
| `/api/radiographics/search` | POST | B; backend; legacy Next remains |
| `/api/saved-topics`, `/api/saved-articles` | GET/POST/DELETE | B/C/mixed prose; backend; legacy Next remains |
| `/api/developer/database` | PATCH | B/C; backend; legacy Next remains |
| `/api/developer/second-look` | GET/POST/PATCH/DELETE | B/C; backend; legacy Next remains |
| `/api/radiopaedia-mappings` | PATCH | B/C; backend; legacy Next remains |
| `/api/developer/model-pricing` | POST | C; backend; legacy Next remains |
| `/api/preferences` | GET/PATCH | D; retained bounded cookie account/UI operation |
| `/api/developer/members` | GET/POST/PATCH | D personal account approval projection; retained developer operation |

Backend-only additions are `/api/library`, `/api/developer/member-analytics`, `/api/developer/console`, `/api/developer/database/catalog`, `/api/developer/database/article`, `/api/developer/database/topic`, `/auth/me`, `/health`. Each sensitive backend group has OPTIONS handling; health/auth have explicit GET routing. Generated Next metadata/error routes do not call clinical services.

Classification: A direct report/question/context/results; B clinical-derived teaching/catalog/saved/feedback; C user-linked clinical operations/IDs/timestamps/cost; D justified account/auth/UI fields; E mixed/unknown. Account data is personal information, even when permitted as nonclinical. Generic aggregates and developer labels do not remove B/C classification.

## E. Browser network boundary

Six production transport families resolve a closed set of nineteen backend paths: primary Review/Impression, Learn, Becqi, saved resources/library, supporting feedback/interaction/search, and privileged catalog/corpus/mapping/analytics/pricing. Each uses the configured independent origin, bearer token, omitted cookies, no-store caching and rejected redirects. Missing/malformed/same-frontend origins fail before fetch; outages and 401/403/503/malformed responses do not replay or fall back. A syntactically valid configured HTTPS origin is trusted build-time configuration, not a browser domain allowlist; staging must verify its value.

Only preferences and member administration retain relative API fetches. Supabase browser SDK performs identity/session/OAuth operations. No production beacon, XHR, WebSocket, EventSource, IndexedDB or service-worker transport was found. Type-only import expressions are not runtime dynamic imports. Explicit article links are separate egress surfaces.

The [destination inventory](audit-4g3/browser-destinations.json) resolves dynamic mappings and distinguishes navigation. Direct reports/questions were absent from primary/Becqi request URLs. Backend detail GETs intentionally use bounded IDs/topic keys/filter parameters, which remain sensitive to backend access logging. New-client Learn and developer navigation are **not clean**: F001/F002 transmit B/C context to Vercel URLs.

## F. SSR/RSC audit

All seventeen page sources, three layouts, loading entry, auth callback and API entries were inspected. Revisions passes identity/preferences; Profile renders a client library/settings shell without saved-row reads; developer pages load catalog/analytics in browser effects. Member administration reads only allowlist account fields. No new-client SSR model invocation, saved prose/corpus read, clinical analytics query or server-side backend relay was observed.

Twenty actual authenticated responses from the isolated production Next server cover Revisions, Profile Library/Settings, developer members/detail, database Learn and Analytics/Costs/System, plus Learn deep links. Ten marked responses contain context: eight developer HTML/Flight results and two Learn-URL HTML/Flight results. **F002**: developer pages forward unfiltered searchParams to client props. **F001**: even a page that ignores the topic value cannot prevent framework URL serialization/access receipt once that value is in the navigation URL.

Unmarked shell responses contain no clinical marker. The server fixture fails any clinical-table fetch; observed reads/writes are confined to `allowed_users`, `profiles`, `user_preferences`. This does not mean arbitrary query values are harmless. [Execution graph](audit-4g3/vercel-execution-graph.json), [production build/response evidence](audit-4g3/build-runtime-evidence.json).

## G. Authentication, middleware and indirect work

`proxy.ts` matches all non-static/image requests, including legacy APIs. `lib/supabase/proxy.ts` refreshes cookie identity via getClaims and returns NextResponse.next; it does not read bodies, perform custom rewrites, forward reports or directly write application tables. Claims here are cookie-session maintenance, not backend clinical authorization. Independent backend verification remains **getUser(token)** plus fresh membership/permissions; no claims-only change occurred.

OAuth callback exchanges the code, verifies getUser, provisions account/profile/preferences, optionally records first sign-in, and uses fixed same-origin redirects. The sole server action is `/access-denied` sign-out. It accepts no application clinical field. Backend member/developer/mapping permissions and user ownership remain independent.

Legacy Review/Impression/Learn/Becqi schedule usage/accounting via Next after(). That is reachable clinical background execution, not inert imports. Backend after-response accounting, shared Learn work, streaming cleanup and rate leases are lifecycle-tracked, with forced process exit still a deployment risk. No application cron, webhook, new queue worker or clinical server action was found. CLI RadioGraphics ingestion/reporting is outside request runtime reachability.

## H. Database, caches and storage

The [database inventory](audit-4g3/database-access-inventory.json) records all 166 static sites, closed dynamic table resolutions, Auth Admin listUsers and SQL RPC definition references. Dynamic selectors are closed by source enum/table lists, not arbitrary browser table names. Lexical SQL identifiers include CTEs and do not constitute independent execution proof.

Service-role operations require trusted runtime authorization because they bypass RLS. New SSR uses account/profile/preferences provisioning; backend services and expected legacy APIs handle B/C tables, pricing, corpus, exposures, feedback and resource prose. Report/transcript bodies are not intentionally stored in request ledgers. **F004**: bounded descriptions/titles/generated canonical prompts and knowledge content can retain sensitive free text; synthetic saved description persistence was demonstrated. No production data was inspected.

Workspace and Becqi text are scoped transient tab memory. The old Becqi sessionStorage key is removed; no current transcript storage writer was found. Actual browser reload/account-switch tests show no report marker in localStorage/sessionStorage and no retained report after reload. Supabase auth cookie persistence is separately permitted identity storage. Canonical Learn memory, shared-generation dedup and resource catalog caches contain B-class knowledge, not proven de-identified content. Sensitive responses use no-store; real CDN/cache behavior requires E6.

## I. Models and external providers

Review, Impression, Learn and Becqi use the existing OpenAI Responses adapters with store:false. Literature search/reading uses OpenAI embeddings. This configuration does not establish vendor retention, contractual privacy or HIPAA eligibility. Legacy Next adapters still import/use these clients; their clinical keys must be removed only after consumers are retired.

NCBI esummary in saved-paper resolution receives a validated numeric public PMID, not a report/question. Resource web search remains effectively disabled even if live is requested. RadioGraphics public metadata ingestion calls NCBI/public literature services only from CLI pipeline code; that pipeline is not a new-client SSR route. Arbitrary external citation/saved-resource URL policy remains **F003**.

## J. Secrets and deployment configuration

The [environment inventory](audit-4g3/environment-inventory.json) records names/consumer locations/runtime ownership only. No secret value was printed or deployment environment read. The public backend origin and Supabase public URL/key are configuration, never service-role credentials.

The local production build includes 36 generated route entries and 62 client JS assets. Scans found zero references to OpenAI/service-role secret variable names in client assets, zero occurrences of the synthetic server credential, and zero client source maps in that build. Two client assets contain generic educational seeds (**F006**). This does not certify deployed source maps, secrets or observability. No repo-defined CSP/connect-src, custom rewrite or deployment version gate was found. Build fonts/config are synthetic; actual branding files are reused where present, matching the isolated build's established limitations.

Vercel still needs account/admin provisioning capability in current source, so deleting its service-role key indiscriminately would break permitted account flows. Remove clinical provider keys after retirement; separately reduce/split account DB privilege if required. Verify all real settings in staging.

## K. Logging and telemetry

**F005**: the legacy default Second Look fail-open path logs the entire exception; a synthetic marker reached that console sink. The backend supplies a sanitized callback and suppressed the sink in the paired test. SDK error/warn callbacks are bound to console; debug is discarded and info becomes coarse retry diagnostics. Selected legacy error.message responses remain risks. No blanket claim about provider SDK future messages or vendor request logging is supported.

The provided backend logger emits fixed event/code diagnostics, not bodies or tokens. Ledger metadata is allowlisted but remains sensitive user-linked class C. Client latency console output is development-only and records timing/IDs, not report text by current callers. CLI ingestion logs/DB failures can retain titles/URLs/error text but have no application trigger. Logging/storage sites and runtime distinctions are in [the inventory](audit-4g3/logging-storage-inventory.json). Real Vercel/Azure/CDN/APM/OAuth-code/token redaction is **NOT VERIFIED**.

## L. URLs, navigation and referrers

F001/F002 cover topic/search/filter/history/Flight/access-log exposure. Member UUID detail paths and workflow filters also reveal account/clinical-navigation correlations. URL encoding and HTTPS do not remove this classification. The framework's same-origin RSC canonicalization redirect was followed in the local test; no cross-origin redirect was allowed.

Most external clinical links use noreferrer, while DeveloperDatabase also restricts its public article hosts. **F003**: Becqi scheme-only links and saved external URLs can retain arbitrary host/query. A crafted citation containing context reached a controlled synthetic external navigation on explicit click. No actual malicious model response or unintended production PHI egress was demonstrated; this is a bounded adversarial finding, not a Critical leakage claim. noreferrer protects the Referer header, not context embedded in the destination itself.

## M. CORS, origin controls and backend audit

Source verifies six distinct allowlists: `BECQUEREL_PRIMARY_ALLOWED_ORIGINS`, `BECQUEREL_LEARN_ALLOWED_ORIGINS`, `BECQUEREL_RESOURCE_ALLOWED_ORIGINS`, `BECQUEREL_SUPPORT_ALLOWED_ORIGINS`, `BECQUEREL_DEVELOPER_ALLOWED_ORIGINS`, `BECQUEREL_BECQI_ALLOWED_ORIGINS`. Origin parsing rejects wildcard, credentials, non-origin paths and non-HTTPS except loopback HTTP; absent configuration leaves browser origins denied. CORS is not authentication: no-Origin server clients still require bearer authorization.

Actual HTTP tested all nineteen sensitive paths for allowed effect-free OPTIONS, disallowed origins, unexpected headers and missing bearer. All returned the expected statuses and no authentication/provider/DB work occurred for preflights. No credentialed CORS policy is enabled. Primary adds trace-ID request/response headers; Learn exposes timing/trace headers; other groups restrict authorization/content-type and their exact method sets.

**F009**: stopping mode returns 503 before Learn/resource CORS handling, making four approved-origin shutdown errors unreadable to browsers. Other sampled groups retain CORS. This is a separate backend reliability defect; no Vercel fallback or unintended DB/model work occurs. Body limits are source-bounded: primary 1 MiB plus 100,000-character report schema, Becqi 600,000 bytes, Learn 16 KiB, resources/privileged mutations 32 KiB, support search 2 KiB and feedback/events 4 KiB. Independent compiled build has no Next runtime/cookie dependency; existing compiled tests verify actual adapters.

## N. Legacy inventory

All thirteen sensitive Next API handlers appear in the built server manifest and [retirement matrix](audit-4g3/legacy-retirement-matrix.json). Their methods/auth/body/provider/DB behavior and required rejection strategy are explicit. An isolated old-client review still authenticates, invokes a synthetic provider and records usage. Current browser APIs do not call these legacy handlers. Actual production/preview reachability is not claimed because deployment settings were not inspected.

## O. Stale clients and rollback

**F007**: no mandatory clinical-capability/client-version handshake or service worker was found. A new deployment cannot revoke already-open JavaScript or bookmarked historical deployments. A rejection-only 410/426 stops handler processing, not the prior submission or Vercel edge receipt. Retirement must also bypass proxy/auth side effects for exact paths, disable historical/preview clinical execution and audit deployment protection/logging.

Transition UI must stop sensitive actions when incompatible, explain update requirements, leave unsaved text copyable and require deliberate reload/re-authentication as needed. Do not persist raw text to localStorage to preserve it. Maintain clinical rollback exclusively on the independent backend; never redirect POST bodies or restore Vercel processing as fallback. Absolute prevention of all malicious/stale edge submissions cannot be established by application source alone.

## P. Synthetic workflow coverage

The new browser trace records method, origin/path, query-key names, body-key names/class, marker booleans, auth category, cookie presence, status and receiver. It never persists bearer values or raw reports/questions/responses. Unexpected application destinations fail fixtures; the one adversarial external destination is explicitly controlled to reproduce F003. OAuth is stubbed at the identity boundary, not a real Google login.

| Requested workflows | Newly executed or retained evidence |
| --- | --- |
| Login/initial load | Actual login button with synthetic OAuth SDK; real built Next cookie-auth shell responses; E6 real OAuth pending |
| Full Review / Impression | Actual production editors in Chrome; all transport contracts; real source/compiled HTTP regressions |
| Second Look feedback / interaction | Production helper requests in Chrome; ownership/RPC/SQL tests retained |
| Learn generation/cache/deep link | Real helper success/failure and actual Learn link; existing resolver/cache parity; actual Flight marker |
| Search / save/remove topics/articles / Library | Browser helper requests for each method; actual Profile Library rendering; existing SQL/owner tests |
| Becqi general/case-aware/stream/Stop/case change | Real browser transport and cancellation, actual workspace clear/account behavior; existing actual SDK streaming/case lifecycle tests; full panel live deployment remains E6 |
| Developer catalog/corpus/member analytics/Costs/System | All fixed helpers in Chrome; actual developer search UI; built Next shells/Flight; retained read/mutation/compiled parity |
| Pricing/backfill | Synthetic direct helper here; eight rendered pricing lifecycle tests and thirteen HTTP/compiled/SQL scenarios from current suite newly rerun |
| Logout/account switch/late response | Production auth event lifecycles in Chrome plus existing scoped-session/case-race regressions |
| Backend failure/expired auth/missing origin | No replay/fallback in six-family deterministic matrix and rendered transport sweep; real CORS/auth HTTP |
| Refresh/navigation | Actual Chrome reload clears transient text; navigation findings explicitly reproduced |
| Old client/stale deployment | Actual legacy handler execution in isolated fixture; source/build show routes and absent version gate; actual historic deployed URLs NOT VERIFIED |

This matrix distinguishes full component interaction, transport-in-browser execution, deterministic services and deployed tests. It does not re-label every helper test as a complete product end-to-end workflow.

## Q. Findings register

The actionable [findings register](audit-4g3/findings.json) includes exact source lines, data/runtime, reproduction, evidence, impact, remediation, follow-up task and blockers.

| ID | Severity | Finding | Follow-up |
| --- | --- | --- | --- |
| F001 | High | Clinical-derived topic navigation reaches Vercel URL/Flight | Boundary remediation before strict cutover |
| F002 | High | Developer q/filter context reaches SSR/RSC props | Boundary remediation before strict cutover |
| F003 | Medium | Arbitrary external citation/query retention | Link-policy security hardening |
| F004 | Medium | Bounded persisted prose is not de-identification | Phase 2/pre-beta privacy gate |
| F005 | Medium | Legacy raw exception/error sinks | Retirement and telemetry controls |
| F006 | Low | Generic clinical seeds shipped as static JS | Explicit static-content policy decision |
| F007 | Medium | No mandatory version gate; stale deployment risk | 4G.4 |
| F008 | Informational | Thirteen expected legacy clinical APIs remain | 4G.4 |
| F009 | Medium | Learn/resource shutdown CORS omitted | Separate narrow backend reliability fix |

No Critical cross-user or unauthorized live external forwarding was demonstrated. Passing tests that reproduce a finding do not mean the finding is resolved.

## R. Validation

See the final execution record below and [machine evidence](audit-4g3/validation.json). The original 4G.2 baseline was independently rerun before adding audit tests: 1,448 tests plus four scripts passed, zero failed/skipped/TODO. New focused tests cover 51 deterministic/static/child-listener cases and eight rendered Chrome cases. Two final full offline runs are required after all audit-source changes. Earlier audit-fixture setup failures are recorded as diagnostics rather than erased or mistaken for production defects.

Commands: `npm run test:backend`, `npm run test:migration`, twice `npm run test:offline`, `npm run typecheck -- --incremental false`, backend tsc, `npm run backend:build`, `node scripts/migration-frontend-build.mjs`, pricing fingerprints, existing destination scanner, new inventory/checkpoint checks, focused tests and `node --import ./tests/migration/backend/loopback-preload.mjs scripts/audit4g3/build-inspect.mjs`, then `git diff --check`. Chrome uses the existing `BECQUEREL_BROWSER_TEST_MODULE` override, not a new dependency.

## S. Source integrity

Production behavior is unchanged from the starting SHA. The existing pricing checker still protects 284 paths and seventeen historical manifests. The new audit checkpoint preserves all eighteen prior fingerprint manifests (including pricing), freezes 344 starting runtime/tooling/data/assets and lists nine exact added audit-only source hashes. It rejects changes to existing production/tooling, unreviewed source additions and historical manifest bytes. Deliberate AST fixtures detect relative/dynamic fetch, server model/read/write, sensitive URL, telemetry, alternate transport and server action introductions. These guards supplement actual execution tests; they are not a static proof of all possible runtime behavior.

## T. Deployment and staging dependencies

Eight [staging gates](audit-4g3/staging-gates.json) cover actual Azure ingress/idle/shutdown/accounting, Supabase OAuth/Auth/RLS/admin roles, Vercel preview/historic environments and secrets, six origin lists/CSP/referrer/cache behavior, multi-connection SQL/capacity, vendor telemetry/retention/BAAs, PHI/reporting-signature requirements and open boundary findings. All require separately authorized work. No E6 evidence was collected and no compliance certification is implied.

## U. Six-gate decision

| Gate | Verdict | Reason |
| --- | --- | --- |
| A — All new frontend sensitive pathways avoid Vercel | **FAIL** | API destinations pass; F001/F002 navigation/context receipt does not |
| B — New-client Vercel server processing avoids clinical/derived data | **FAIL** | Clinical DB/model execution absent in tested shells, but query/Flight processing demonstrated |
| C — Sensitive operations use approved independent pathways | **FAIL for the strict complete boundary** | Analytics/pricing bodies/rows are backend-direct; operational/catalog selection context remains in Next URL/props (F002) |
| D — Legacy retirement readiness | **PASS** | Complete method/path inventory and specific plan; does not mean retirement executed |
| E — Production deployment readiness | **NOT VERIFIED** | No authorized deployed staging audit; open source findings also block cutover |
| F — HIPAA/private-beta readiness | **NOT VERIFIED** | PHI, vendor, security and reporting-signature gates remain |

Generic static education (F006) needs an explicit policy decision; it is not silently treated as an approved exception.

## V. Git checkpoint

Starting SHA is recorded above. A labeled audit WIP is pushed before extended final validation. The final audit commit is the commit containing the completed execution record; its full SHA and independently verified remote SHA are returned in the chat to avoid a self-referential hash. Push is fast-forward only on the migration branch. Main, production services and unrelated working files remain untouched.

## W. Recommended 4G.4 sequence — plan only

1. Resolve boundary policy, including generic static education and identifier/navigation allowances; create explicit remediation acceptance for F001/F002. Remove sensitive query/RSC paths before claiming new-client isolation.
2. Fix F009 separately with exact-origin shutdown tests and complete external-link policy for F003. Keep all current clinical contracts, math and permission protections.
3. Add nonclinical version/capability compatibility signaling. Block sensitive actions on mismatch; preserve copyable transient work, explain reload and re-authentication. Do not rely on a new handshake to control already-shipped code that never implemented it.
4. Prepare exact legacy rejection routes and proxy exclusions. For each method reject before body parsing, cookie auth, provisioning, model/DB effects or after() scheduling. No relay, rewrite, 307/308 forwarding or Vercel fallback. Test parsed-body count, DB/provider calls and logs remain zero; distinguish edge receipt from execution.
5. At controlled cutover, prioritize report/question routes (Review, Impression, Becqi), then Learn/search, feedback/events/saves, developer corpus/mapping/pricing. All thirteen sensitive handlers must retire; new-only backend catalog/analytics/library endpoints must remain direct. Preferences/member administration/OAuth/sign-out remain scoped nonclinical flows.
6. Remove unused clinical model credentials from Vercel after runtime imports/consumers are removed. Deliberately retain or split least-privilege account provisioning rather than breaking authorized auth/admin functions.
7. Restrict/deactivate historical/preview deployment processing and inventory old URLs/domains. Audit rollback artifacts and environment scopes. Never represent a 410 as proof of zero prior edge receipt.
8. Execute E6 staging workflow/network/Flight/CSP/logging/concurrency/ingress/shutdown tests with synthetic cases; close High findings and required security gates before any real clinical traffic.
9. Preserve the 4G.3 audit checkpoint as historical evidence. Add a narrowly reviewed 4G.4 source delta and change finding-reproduction assertions to verify remediation; do not regenerate old manifests or treat historical expected leakage as the future acceptance condition. Keep rollback on a validated independent backend release and compatible frontend. If backend becomes unavailable, fail closed with copyable work and no automatic generation/pricing replay. Never restore Vercel clinical execution as an emergency fallback.
10. Record residual stale/malicious edge-receipt limitations and obtain appropriate operational/privacy approval for controlled production cutover. Continue Phase 2 and required pre-beta gates separately.

## X. Recommendation

Proceed to scoped remediation and 4G.4 implementation planning. Do not claim a complete Vercel clinical-data boundary or deploy clinical cutover until F001/F002 and the required retirement/staging controls are resolved. This audit neither implemented 4G.4 nor changed clinical execution.

## Data-flow diagrams

Solid arrows below are source/local-verified paths; dashed arrows are plans or deployment facts not verified here.

```mermaid
flowchart LR
  Old[Historical browser bundle] -->|report/question| V[Legacy Next API on Vercel]
  V -->|source/local fixture verified| O[OpenAI]
  V --> S[Supabase clinical derived / ledger]
  D[Actual deployed domains/settings] -. not inspected .-> V
```

```mermaid
flowchart LR
  B[New browser] -->|nineteen fixed bearer API paths: verified locally| N[Independent Node]
  N --> O[OpenAI]
  N --> S[Supabase]
  N -. planned deployment .-> A[Azure App Service]
  B -->|F001/F002 unresolved navigation| V[Vercel URL / Flight]
```

```mermaid
flowchart LR
  B[Browser cookie navigation] --> P[Next proxy: session refresh]
  P --> R[SSR auth/account shell]
  R --> D[allowed_users / profiles / preferences]
  R --> H[HTML / client boundary props]
  Q[Clinical query URL: F001/F002] --> H
  H -. required future removal of sensitive query values .-> Safe[Permitted auth-only shell]
```

```mermaid
flowchart LR
  R[Transient report / case] --> T[Primary or Becqi browser transport]
  T -->|bearer, omit cookies, no-store, no replay| N[Independent authenticated endpoint]
  N --> M[Clinical service / model]
  M --> T
  E[Backend error or bad origin] --> F[Safe visible failure]
  F -. prohibited fallback .-> V[Vercel clinical handler]
```

```mermaid
flowchart LR
  D[Authorized developer browser] --> T[Closed privileged operation mapping]
  T --> A[Backend getUser + fresh member/developer permissions]
  A --> C[Catalog / corpus / analytics / pricing]
  C --> S[Supabase service-role operation]
  Q[Search / filter navigation] -->|F002 currently active| V[Next URL / query props]
```

```mermaid
flowchart LR
  Old[Stale tab] -->|may submit bytes before rejection| Edge[Vercel edge]
  Edge -. planned exact rejection before proxy/auth/body .-> Reject[410/426 update required]
  New[Compatible new client] -. planned version handshake .-> Gate[Permit direct backend actions]
  Reject -. planned user-controlled copy and reload .-> New
  Historical[Old deployment URL] -. planned platform restriction .-> Deny[No legacy execution]
  Gate -. rollback remains backend-only .-> Backend[Validated independent backend release]
```


## Final executed validation record

Both final exact-source runs pass **1,507 numbered tests plus four assertion scripts each**, with zero failed/skipped/TODO tests. Stages are 605 migration, 643 backend and 259 other numbered regressions. New audit cases: 51 deterministic/static/child-listener and eight rendered Chrome. Root/backend TypeScript, both production source builds, actual audit Next build and all existing/new guards pass. Existing runtime, tests, runner, prompts, model settings, auth and SQL are unchanged.

Final trace: 76 sanitized requests; 69 observed 200 responses, one each of 401/403/503, and 4 without observed HTTP headers. 7 request failure/cancellation events were deliberately exercised. Received HTTP status is preserved if the body is canceled later. Zero unexpected destinations; no raw report/question/bearer values in evidence. Startup cancellation can vary the number of observed requests between runs. Twenty actual built Next HTML/Flight responses yield ten documented F001/F002 context matches. Client checks find no server-secret reference/value or source map; two assets contain generic educational seeds.

Source protection: 284-path prior pricing guard; 18 historical manifests byte-preserved in the new checkpoint; 344 unchanged starting runtime/tooling/data/assets; nine exact new audit-only sources. Earlier diagnostics and passes remain in machine evidence. Trace corrections were followed by two fresh complete final passes. No E6 evidence, deployment, main merge or 4G.4 implementation occurred. Final remote SHA and clean working tree are independently checked after push and returned in the conversation.
