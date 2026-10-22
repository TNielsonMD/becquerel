# Task 4G.4A — Learn and developer navigation boundary

Local macOS remediation of F001/F002. Repository `TNielsonMD/becquerel`; branch `codex/azure-migration-auth-boundary`; independently fetched starting SHA `c5e2e844da79dc32b4e75dd0f443c1c9ce90c8da`. No deployment, main merge, endpoint retirement or 4G.4B work is authorized by this document.

## A. Executive summary

The new client keeps case-derived Learn topic selections and developer clinical view selections in transient owner-scoped workspace memory. Only fixed page/section routes and the nonclinical `tab=learn` name enter Next navigation. Four developer server pages no longer accept or forward arbitrary query props. F001/F002 closure is limited to this corrected client pathway and local execution; legacy URLs and deployment controls remain separate gates. Final execution counts and source commit are recorded below and in `audit-4g4a/validation.json`.

## B. Previous architecture

LearnPane, both Becqi topic surfaces and ProfileLibrary embedded topic keys in `/revisions?tab=learn&topic=...`. DeveloperDatabase encoded search, filter, detail, concept, dimension and page in Next links; native console/cost GET forms did the same. Database/Analytics/Costs/System pages forwarded arbitrary searchParams across the client boundary. URL encoding did not de-identify these values. Original Chrome and actual built Next reproduction were rerun **before edits**: 1,507 tests plus four scripts passed while reproducing the defects; twenty HTML/Flight responses contained ten marked echoes. Original artifacts and verdict remain historical.

## C. New architecture

`WorkspaceMemory` owns one `createPrivateNavigation()` instance per mounted root/tab. There is no module singleton, server resolver or persistence adapter. TopicLink captures canonical topic keys with an owner and monotonically increasing operation, then lets Next Link navigate to `/revisions?tab=learn`. Its href/prefetch target contains no topic. The existing Learn coordinator consumes the memory selection as its existing explicit/deep source; its request engine, backend transport, cache, exact-match validation and ownership rules remain in place.

Developer view targets are typed `{path,query}` objects, never encoded URLs. ViewLink exposes only an approved path in href, captures the target in memory before Next navigation, and disables its automatic prefetch. Fixed DeveloperNavigation links may still prefetch nonclinical shells. ViewForm prevents native submission and updates memory. Workspaces load clinical details/analytics directly through the unchanged privileged transport. No server action, proxy, rewrite or server-to-backend relay was added.

## D. File inventory

Production: four developer page shells; LearnPane, BecqiPanel, ProfileLibrary; WorkspaceMemory and new PrivateNavigation; DeveloperDatabase, DeveloperClinicalWorkspace, DeveloperAnalyticsWorkspace, DeveloperConsoleShared, DeveloperCosts; transient-memory, new private-navigation, and use-browser-learn.

Tests/tooling: `scripts/audit4g4a/{checkpoint,historical,build-inspect}.mjs`, `tests/migration/navigation-boundary.test.ts`, and `tests/migration/audit4g4a/next-browser.ts`. Existing boundary audit, guard, Becqi parity, analytics parity/render, developer presentation render, privileged SSR/browser entry, and saved-resource SSR assertions have narrow navigation-specific adaptations. The exact approved path/hash list is `audit-4g4a/source-checkpoint.json`. Documentation/evidence additions are under this directory and additive updates to the boundary, acceptance, test-results and findings register.

## E. Learn navigation contract

All four production Open Topic sources use TopicLink: Learn panel, Becqi resource cards, Becqi recommendations and saved Library. Canonical normalization remains `learnTopicIdentity`; malformed markup/URL characters, nonstrings and oversized inputs fail before navigation/generation. No input is reclassified public merely because it is canonical or opaque. Plain clicks transfer intent within the same tab. Opening/copying a link into another tab carries only the empty Learn shell; private selection is deliberately not portable.

The coordinator still distinguishes explicit selection from case-linked topics, cancels superseded work, rejects old user/context/mode/tab/topic responses, coalesces equivalent loads, requires explicit retries, preserves case-linked cache and respects feature/review-mode gates. No generation service or model logic changed. New report/reset/mode/feature/context changes clear the private selection. Case A's pending explicit topic cannot attach to Case B. Library route unmount preserves workspace/report and Becqi conversation in the existing owner-scoped memory.

## F. Developer navigation

Approved route identity is the fixed database section enum or Analytics/Costs/System path. Private state includes q, filter, detail, dimension, concept, page, range, grain, scope, sort and workflow. Unknown fields, arrays/ambiguous values, control characters and overlong inputs are rejected. Existing backend normalization/contracts remain authoritative; frontend state is not authorization.

Search, catalog filters, pagination, related concept/mapping/article/topic/classification navigation and details all use the same catalog and backend requests. “Show all articles” explicitly clears the private article selection. Editing retains the original mutation/confirmation/error/refresh code. The Catalog cache still coalesces initial reads; filtering does not require a new catalog download. Dashboard forms retain their labels/options and reset page on filter/sort changes. Cost sorting merges existing private filters. Refresh analytics and pricing-driven member analytics refresh use the original request/owner guards and formulas.

## G. Browser state lifecycle

Private memory activates for an authenticated workspace owner, clears on owner transition, and invalidates on SIGNED_OUT. Repeated invalidation cannot reopen the old owner. Old callbacks cannot write another owner's topic/query. Session providers still abort requests and suppress revoked/old-user results. The root SDK subscription clears private navigation even on Library/developer pages. Strict Mode setup/cleanup does not consume/delete an intent or dispose a live coordinator.

Each approved developer path has up to fifty local view snapshots, with Back in view/Forward in view controls. New edits after Back discard future local snapshots. Browser back/forward retains safe route history and the last private view for that route. It does **not** encode every filter change into browser history, history.state, a fragment or a query. Reload/new tab/root destruction loses selections; switching user clears them. Topic operation numbers are tab-local and never sent over the network. Intent remains the selected explicit topic until replaced/reset, allowing tab changes without duplicate generation.

## H. Legacy URL policy

Old `?topic=` Learn links temporarily retain the original bounded client interpretation. They are a legacy exception, not newly approved public links. No new client topic source emits them. Developer arbitrary URL queries are ignored for view initialization and never forwarded by page code.

**An entered/bookmarked/stale sensitive URL has already reached Next/Vercel before client code runs.** Next itself may serialize that URL into HTML/Flight, redirects, request headers, referrers or prefetch context. Removing page query props cannot erase that receipt. Real legacy tests explicitly retain ten marker echoes in thirty built responses. The legacy browser trace remains labeled separately, including follow-on framework work while an old URL is active. No claim of retroactive scrubbing is made. 4G.4C must address stale clients, old URLs/deployments and platform logging/reachability. No fragment-based or independently shareable public-topic mechanism was introduced.

## I. Security/privacy

No clinical state writer to localStorage, sessionStorage, cookies, Supabase, a server session or third-party telemetry was added. Existing auth cookie persistence and deletion of the old Becqi storage key are unchanged. Storage interception records only marker booleans. Network evidence records origin, path, query-key names, marker presence, type/runtime and observed response status; no raw bodies/tokens are saved. Missing backend origin, refused connection and 401/403/503 fail safely without Vercel API fallback or automatic generation replay. All nineteen sensitive destinations remain direct.

Member detail UUIDs remain an explicit narrow account-administration exception: `/developer/members/[memberId]` identifies the allowlist/member account row for an authorized developer to administer/view that member. The UUID is personal account correlation data, not anonymous. Its purpose, validation and fresh developer authorization justify the existing route; it is not a case/report/topic/concept identifier, and clinical activity rows still load directly from the independent backend. This exception permits only that existing UUID field/path, not arbitrary queries or clinical activity selections. No auth policy was changed.

## J. Regression evidence

- `baseline-browser.json` and `baseline-next.json`: rerun pre-fix evidence from the exact fetched checkpoint.
- `build-runtime-evidence.json`: actual isolated production Next, synthetic cookie authorization, account-only DB effects, HTML and Flight, route/client-secret scan; safe generated shells versus explicitly legacy URL entries.
- `browser-network-evidence.json`: installed Chrome against the real production Next server, actual client routing, Flight and framework prefetch; controlled direct backend fixtures. New-client Next requests/responses must be marker-free; unexpected hosts fail.
- `transport-regression-evidence.json`: retained current eight Chrome audit cases, all nineteen direct API paths, safe failures, report/Impression/Becqi/Profile flows. The deliberate F003 external-link reproduction remains an open separate finding.
- `validation.json`: exact command results and both final full offline runs. Existing real backend HTTP/CORS and copied compiled backend tests remain active.
- New negative guards cover malformed/oversized intents, ownership, repeated invalidation, local history, unknown/ambiguous query input, unsafe paths, server props and reintroduced URL/persistence/transport surfaces. The exact source guard rejects drift to prompts/auth/backend/SQL or widened exceptions.

The original audit/pricing checkers intentionally reject corrected current production bytes. They are executed unchanged against a Git archive of the original checkpoint, with an isolated index; the new exact delta guard governs current source. Historical manifests are never regenerated. Prior marker-positive browser/SSR assertions now require absence on current paths; original reproduction artifacts/bytes remain available.

### Requested scenario coverage

| Group | Actual rendered/local evidence |
| --- | --- |
| Learn 1–5: Learn, both Becqi surfaces, Library and cross-page | Actual production Next/Chrome, correct direct Learn response and preserved conversation/report |
| Learn 6–10: pending topic, Case A/B/new report, minimize/reopen, tabs | Actual Chrome pending Learn cancellation, new case, Becqi display and Review/Learn controls; coordinator duplicate/cancellation/cache tests retained |
| Learn 11–14: signout, account change, reload, malformed intent | Real SDK synthetic cross-tab notifications; actual reload and invalid saved-topic clicks; pure owner/Strict Mode guards and existing lifecycle suites |
| Learn 15–16: missing origin, public/legacy links | Current Chrome transport checks missing Learn origin without fetch; no public-link exception; actual legacy URL behavior separately labeled |
| Developer 1–11: database/search/filter/page/detail/related sections/history/refresh | Real Next/Chrome concept/edit/catalog-refresh, mappings/articles/topics, classification dimensions, corpus, overview/references; 21 presenter comparisons with only navigation markup normalized |
| Developer 12–21: dashboards/period/grain/workflow/scope/cost sorting/page/System/refresh | Real Next/Chrome controls use unchanged direct console requests and backend normalization |
| Developer 22: pricing update and analytics refresh | Existing eight actual Chrome pricing cases, including preserved member search/sort and exactly one mutation/direct refresh |
| Developer 23–28: signout/user change/cancel/outage/query reload/prefetch/back-forward | Real Next/Chrome SDK notifications, obsolete request cancellation, refused/401/403/503, adversarial legacy URLs, fixed-route browser history and actual prefetch |

Browser backend responses are synthetic fixtures; real auth/provider/DB deployment behavior is not inferred from them. Existing backend tests independently execute actual adapters/services/SQL fixtures.

## K. Visual/UI parity

No CSS, chart, metric, pricing, model or clinical rendering code changed. Twenty-one database presenter comparisons normalize only removed internal href query strings, POST-vs-GET form method and the exact added history-control markup; all remaining HTML must match the immutable original. Five dashboard/member presentations compare HTML with the reviewed form-method normalization. Becqi outgoing case/history serialization and JSX remain exact after substituting only the two reviewed TopicLink elements. Cost arithmetic is byte-exact after reversing its import/form substitution. Navigation-only behavior differences are private local history, no shareable sensitive URL, and reload/new-tab reset.

## L. Findings closure

F001 and F002 are corrected for newly generated navigation in the tested source. Original severity/impact records and audit verdict are preserved; additive register entries identify the validated source commit and new evidence. Legacy URL echoes and E6 limitations are explicitly excluded from the closure claim. Final PASS requires completed execution evidence, exact approved hashes and verified push.

## M. Remaining findings

F003 external URL policy and F005 logging hardening belong to 4G.4B; F009 shutdown CORS needs its narrow backend reliability fix. F004 de-identification/persisted prose belongs to later PHI controls and remains a cutover gate. F006 generic static education needs an explicit boundary-policy decision. F007 stale clients and F008 legacy handlers belong to 4G.4C. None was silently fixed, downgraded or approved here. Reporting Signature and private-beta/security gates remain separate.

## N. Staging gates

Verify deployed Vercel HTML/Flight/prefetch/referrer/cache/log behavior, historical/preview URL restrictions and credential scopes; Azure backend origin/ingress/CORS/shutdown; actual Supabase session/OAuth/RLS/developer permissions; CSP/connect-src and observability/token redaction; deployed-browser account changes/concurrency and compatible rollback. Local success is not E6 deployment evidence or a HIPAA/private-beta readiness certification. No deployment or production data was used.


## Final executed validation and Git source checkpoint

Validated source commit: `b62c1210493393c657dc095198d73a38ce717556`; pushed WIP: `37ac76fa7b79ca6cc8d458d3f22a9b336465b819`. The final documentation/evidence commit is reported with its independently verified remote SHA in the conversation. No production source changes followed these final runs.

Both complete offline runs pass **1,528 numbered tests plus four assertion scripts each**, with zero failures/skips/TODOs: 626 migration + 643 backend + 259 other tests. Separately executed backend: 643; migration: 1,269 including backend; focused boundary/navigation: 79 (51 deterministic audit + eight Chrome + twenty new navigation cases). Both TypeScript checks, both builds, actual production Next/Chrome and destination/source guards pass.

Actual Next: 36 routes, 62 client assets, 30 authenticated HTML/Flight responses: twenty new safe-route responses have zero markers; ten explicitly legacy query responses retain markers. Real Chrome: 35 rendered scenario groups, 912 sanitized requests, 621 new-client Next requests, 299 framework prefetch requests; zero new-path URL/body/header/response markers, unexpected destinations, page errors or sensitive storage writes. Trace counts can vary with canceled prefetches. The companion current transport trace exercises all nineteen direct sensitive API paths. No secret references/values/source maps were found; the two pre-existing generic education assets remain F006.

Exact protection: 508 baseline non-documentation paths, 33 approved exact source paths (17 production, three tooling, thirteen tests), and 35 byte-preserved historical evidence/manifests including all eighteen fingerprint manifests. Original finding fields remain unchanged; the new register entries cite this source commit. Historical pricing/audit checkers pass against the original archived checkpoint and intentionally reject the corrected current bytes. Current source passes the additive navigation checker. F001 **PASS**, F002 **PASS** for the corrected local new-client pathway; legacy URL and E6 gates remain.
