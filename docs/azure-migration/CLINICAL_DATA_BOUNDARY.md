# Clinical data boundary and destination inventory

The current deployment still sends clinical data to Vercel. Passing the static
guard means no unreviewed fetch-site changes, **not** that migration is complete.

## Browser inventory

Machine inventory: `tests/migration/fixtures/known-browser-calls.json` includes file,
line, calling function, URL expression, candidate literal URLs, method expression,
classification, future destination and call fingerprint. There are 26 fetch sites:
21 clinical/dynamic sites and 5 permitted nonclinical sites. All currently rely on
same-origin authentication cookies; future clinical requests require verified
Supabase access-token headers to Azure.

| Caller/source | Current destination/method | Payload classification; report/context? | Response / DB effects | Future |
|---|---|---|---|---|
| BecquerelApp.reviewReport | /api/review or /api/impression POST | Full report + options; **yes** | JSON; usage and Review Second Look writes | Direct Azure |
| BecquerelApp.loadLearn | /api/learn POST | Case-derived generic keys; no raw report intended | JSON; cache/model/mapping/usage writes | Direct Azure |
| BecquerelApp.sendSecondLookFeedback | /api/feedback POST | Case-linked exposure UUID and rating | JSON; feedback/state writes | Direct Azure |
| BecquerelApp.toggleSaveTopic | /api/saved-topics POST/DELETE | Generic teaching prose intended; free text accepted | JSON; saved rows | Direct Azure |
| BecquerelApp.toggleSaveArticle | /api/saved-articles POST/DELETE | Article metadata/IDs; free-text branches | JSON; saved rows | Direct Azure |
| BecquerelApp.persistPreferences; ProfileSettings.save | /api/preferences PATCH (2 sites) | Preferences; no clinical prose | JSON; preferences writes | Vercel permitted |
| BecqiPanel submit | /api/becqi POST | Question/history/full active case; **yes** | NDJSON; rate lease and usage | Direct Azure |
| BecqiPanel resource state refresh | /api/saved-topics and /api/saved-articles GET (2 sites) | No body; user scoped | JSON; reads only apart from auth initialization | Direct Azure |
| BecqiPanel.saveReference | dynamic endpoint POST | Callers supply saved-topic/article keys; enumerate both at cutover | JSON; saves | Direct Azure; no unresolved destination |
| LearnPane search | /api/radiographics/search POST | Free-text query can contain clinical prose; **possible** | JSON; embedding and catalog reads | Direct Azure |
| LearnPane mapping management | /api/radiopaedia-mappings PATCH | Mapping ID/action/URL | JSON; mapping writes | Direct Azure |
| ProfileLibrary removeTopic/removeArticle | /api/saved-topics and /api/saved-articles DELETE (2 sites) | Resource IDs; no report | JSON; own row deletes | Direct Azure |
| DatabaseEditForm | /api/developer/database PATCH | Privileged clinical catalog fields | JSON; catalog writes | Direct Azure |
| SecondLookCorpusReview (6 sites) | /api/developer/second-look GET/PATCH/POST/DELETE | Clinical catalog/context IDs, prose and purge confirmation | JSON; reads/curation/purge | Direct Azure |
| member-analytics/client.trackInteraction | /api/analytics/events POST | User-linked actions, exposure/topic keys | JSON; interaction writes; keepalive | Direct Azure |
| MemberManagement (2 sites) | /api/developer/members POST/PATCH | Account/access metadata | JSON; allowlist writes | Vercel permitted |
| ModelPricingForm | /api/developer/model-pricing POST | Model prices and date | JSON; prices/cost backfill | Vercel permitted |

Auth/profile initialization can write for any authorized call. The table distinguishes
the operation's additional reads/writes from those common side effects.

## Non-browser-fetch paths

| Path | Current processing and future requirement |
|---|---|
| app/revisions/page.tsx | Learn deep-link calls resolver/suggested reading during SSR; can call model and persist canonical/mapping data. Move generation/retrieval to Azure; preserve requested tab/topic |
| app/profile/layout.tsx | Reads saved descriptions, summaries and article metadata into server props. Use shell + authorized direct Azure library retrieval |
| app/developer/database/[section]/page.tsx and DeveloperDatabase | Reads Second Look corpus and model-derived names; topicDetail/articleDetail read content/abstracts. Move sensitive retrieval off Vercel |
| app/developer/members pages; lib/member-analytics/data.ts | Detailed user-linked exposures, feedback, saved titles/concept names. Move retrieval off Vercel unless explicitly approved safe aggregates |
| app/developer analytics/costs/system | Operational aggregate RPC; approve exact projection or fetch from Azure |
| proxy.ts / lib/supabase/proxy.ts | Broad session refresh matcher includes clinical URLs. Retired handlers must not process bodies or relay to Azure |
| auth callback / authorization | Nonclinical OAuth/session and profile provisioning; allowed only with bounded payloads and explicit secret plan |
| External links/clipboard | Browser opens references and copies report; not an Azure proxy path. HTTP(S) link validation does not guarantee PHI-free URLs |

No current application server actions or clinical rewrites were identified. Check
again at cutover; existing absence is not a future guarantee. Hosting dashboard
telemetry and old deployed artifacts were not inspected.

## Static guard

`scripts/migration-destinations.ts` uses the TypeScript AST, follows local runtime
imports from use-client roots, skips type-only imports and scans fetch/globalThis.fetch/
window.fetch calls. Comments, documentation and test fixtures are not source roots.
Relative literals, conditional destinations and unresolved dynamic expressions are
inventoried. Full call fingerprints form a **multiset**, so copying an identical
fetch into another site is still detected. Line changes alone do not change hashes.
Method/body changes require review. Known nonclinical endpoints are classified
separately; dynamic destinations remain review-required, never silently assumed safe.

```sh
node --import tsx scripts/migration-destinations.ts        # compare only
node --import tsx scripts/migration-destinations.ts --write # explicit reviewed update
```

Existing calls are allowed solely to establish baseline. New/changed calls fail
until reviewed; deleted calls are permitted as migration progresses. Do not blindly
rebaseline after adding a clinical request. Final acceptance must remove clinical
allowances and check actual URLs/payloads through the browser.

Limitations: this is a fetch-site guard, not whole-program dataflow analysis.
Aliased/injected fetch, external-library transports, dynamic imports, sendBeacon,
WebSocket, server actions, forms, RSC payloads, URL leakage, telemetry and hosting
configuration require other review/network tests. It does not verify Supabase
browser requests or guarantee that generic fields contain no PHI.

## Future boundary acceptance

1. Use synthetic markers in report, question/history/current case, generated saved
   metadata and search input. Inspect browser request URLs/bodies, not just UI state.
2. All clinical operations go directly to an explicit Azure origin with bearer auth;
   no relative fallback, Vercel relay, rewrite, server action or server-side proxy.
3. Vercel SSR/RSC/page props must not retrieve reports, answers or potentially
   clinical-derived free text, including saved/developer views and Learn deep links.
4. Capture diagnostics safely; never collect tokens or real content. Confirm browser,
   Vercel, Azure and third-party telemetry do not record synthetic clinical markers.
5. Remove clinical model credentials from all reachable Vercel deployments. Decide
   separately how nonclinical profile provisioning/admin service-role access works.
6. Azure outages/auth errors never trigger Vercel clinical processing. Reject safely.
7. Test profile/developer navigation, new tab/reference opening, mode switch,
   refresh, logout and case transitions with the same boundary checks.

## Stale clients, cutover and rollback

An old bundle can still POST a report to Vercel's edge before a disabled handler
returns 410/other rejection. Handler retirement cannot retroactively prevent receipt.
Neither redirects nor a Vercel proxy satisfy the intended direct-Azure design.

Before cutover: introduce a nonclinical version gate in a prior release, require
reload/re-authentication, allow users to finish/copy transient cases, enumerate and
retire/protect historical deployment URLs. Old bundles lacking the gate cannot be
remotely patched. Obtain approval for the residual receipt limitation; an absolute
claim covering arbitrary/stale requests is not established by this migration.

After cutover: retired endpoints perform no body parsing/model/database clinical
work; no model secrets remain there. Validate fresh and intentionally stale tabs.
Rollback stays on Azure (previous backend/frontend artifact with direct routing),
or disables clinical operation. Never restore an old Vercel clinical implementation.


## Task 4E.2 boundary progress and residual exposure

Revisions SSR no longer resolves Learn, generates topics, retrieves readings or
serializes educational content. Both new browser Learn paths call the standalone
backend directly using bearer auth and topicKeys only. This is source-level local
progress, not a deployed cutover or complete boundary. `topic` remains in the URL
and still reaches Vercel/CDN/edge/history/referrer/possible telemetry pathways.
Legacy Vercel Learn still accepts old clients; other clinical and saved/search/
feedback paths remain separate migration work. No PHI scrubber or HIPAA compliance
claim is made. See LEARN_SSR_BOUNDARY.md for exact configuration and staging gates.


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


## Task 4G.2 resumption boundary (2026-10-21; validation pending)

Model-pricing/backfill is sensitive operational processing. The new form sends a fixed-operation bearer request directly to the configured backend; the relative pricing destination is removed from the browser inventory. Vercel receives no pricing/backfill request from this client. The legacy cookie endpoint remains for deployed clients, pending the later endpoint-retirement task. No new relay/fallback, browser service-role key, SQL selector or browser persistence is added. Historical usage and pricing calculations stay in the shared server-only service. Full HTTP/browser validation is still required; see MODEL_PRICING_BACKFILL_MIGRATION.md.


## Task 4G.2 local completion — 2026-10-21

The new model-pricing client is verified backend-direct through the fixed privileged transport. Rendered Chrome observed zero frontend pricing requests and zero unexpected app destinations; actual Node listeners separately verify bearer authorization and CORS. Pricing is sensitive operational metadata, not a permitted Vercel destination. Legacy handlers remain for existing releases; this is not a global boundary audit, stale-client retirement or deployed PHI/CSP validation. Those gates remain separately scoped.


## Task 4G.3 boundary audit — 2026-10-21

Two High active new-client findings remain: Learn topic navigation URLs (F001) and developer query/Flight serialization (F002). All nineteen sensitive API paths are backend-direct without fallback, but the broader Vercel clinical-derived boundary fails until navigation/serialization is remediated. Thirteen legacy sensitive Next handlers remain expected exposure. F009 separately records four unreadable Learn/resource shutdown CORS errors. No production behavior changed. See TASK4G3_BOUNDARY_AUDIT.md and audit-4g3/findings.json.

## Task 4G.4A navigation addendum

The historical 4G.3 URL/Flight failures remain recorded. New Learn/Becqi/Library topic links now carry only `/revisions?tab=learn`; selected keys live in transient user/tab workspace memory. Developer search, filter, detail and pagination state likewise remains browser-owned; Database/Analytics/Costs/System server shells no longer forward searchParams. Existing nineteen sensitive API destinations remain backend-direct. See [the navigation contract and execution evidence](TASK4G4A_NAVIGATION_BOUNDARY.md).

Local source/browser/production-Next closure is restricted to the corrected new-client pathway. An old sensitive URL has already been submitted before hydration and may still be echoed by Next; its legacy/stale-client handling belongs to 4G.4C. Existing account-member UUID routes are a narrow, authenticated account-administration exception, justified field by field in the new contract. F003–F009, deployment verification, de-identification and private-beta gates remain open. No platform or auth policy changed.


## Task 4G.4B security hardening addendum

F003 now uses source-specific canonical HTTPS resource buttons in Learn, Becqi, Library and developer references; arbitrary model Markdown remains citation text. Only the necessary numeric ACR topic identifier survives a query. This is outbound navigation protection, not de-identification or a guarantee that a publication exists. F005 emits fixed diagnostics in the shared Second Look fallback and SDK sinks, and fixed legacy client errors with explicit mutation uncertainty. F009 applies the existing Learn/resource CORS helpers before stopping; all four approved-origin 503 responses are readable without admitting new work.

Local HTTP/Chrome and regression evidence is recorded in [Task 4G.4B](TASK4G4B_SECURITY_HARDENING.md) and `audit-4g4b/validation.json`. Earlier findings and their historical verdict are retained. F001/F002 new-client closure remains protected; all nineteen sensitive API paths remain direct to the independent backend. F004, F006, F007/F008, thirteen legacy Vercel handlers, old sensitive URL receipt and deployed E6 remain open. No deployment, main merge or endpoint retirement occurred.


## Task 4G.4C readiness and revised activation policy — 2026-10-22

Phase 1 prepares retirement and closes code-readiness work while intentionally keeping all thirteen existing Vercel clinical adapters functional. No production handler, proxy, transport, secret, schema, model or setting changes. The new client retains nineteen sensitive independent-backend destinations with no Vercel fallback. Future rejection, exact proxy exclusions and compatibility UX/protocol are exercised only in test fixtures/disposable builds. Actual current cookie handlers separately pass. See [readiness evidence](TASK4G4C_CUTOVER_READINESS.md) and [Phase 2 staging handoff](PHASE2_AZURE_STAGING_HANDOFF.md).

F006 is approved narrowly for the reviewed current public generic educational bytes, without making case-derived/runtime content public. F007/F008 remain OPEN pending actual Phase 2 compatibility/retirement/deployment controls. Arbitrary stale public requests can still reach an edge; no zero-receipt claim. F004 now belongs to Phase 3 PHI safeguards under the revised roadmap. Existing F001/F002/F003/F005/F009 local closure remains protected; deployed verification and patient-use/privacy/private-beta gates remain outstanding. Azure staging, production cutover and Azure-only rollback require separate execution/approval. No Phase 2 action occurred.
