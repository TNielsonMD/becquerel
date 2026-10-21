# Task 4E.6 — Developer analytics boundary

## Starting source and evidence

Repository TNielsonMD/becquerel; migration branch `codex/azure-migration-auth-boundary`; remote/starting commit `c9a758d2bd9b195def9492736844b8db9263074f`, tree `f1599a309b5c7c21587fbcd30ea86eb896930c54`; Node24.21.0. Remote ref and recursive tree inspected. Every available source blob materialized into a new isolated checkout was verified against the freshly retrieved remote Git blob SHA. Cached immutable blobs avoided redundant downloads; no uncommitted source was reused. Forty unavailable binary/historical-output entries remain unchanged in the index. Original checkout untouched. A normal local clone failed because archived large blobs are absent in the earlier partial repository; exact remote-tree materialization and SHA verification was used instead. Historical commit objects needed by parity tests were retained. No dependencies installed.

Initial fingerprint:265 paths,13 preserved manifests,22 Task4E5 deltas. Baseline offline rerun:1052 tests plus4 scripts, no failures/skips/TODOs. First baseline attempt lacked the historical fba presentation tree; supplying unchanged historical objects restored those tests without changing their assertions.

## A. Original architecture

`app/developer/members/page.tsx` loaded the administrative allowlist AND `loadMemberAnalytics`; `[memberId]/page.tsx` loaded the whole same dataset and selected a member. Analytics, Costs and System called `loadConsole`, which independently cookie-authorized the operator, normalized filters and called `developer_console_snapshot`. Mixed datasets entered RSC props/rendered HTML. The original loaders/presenters/metric sources are reproducibly available at the starting commit for executable parity comparison.

## B. Field-level classification

| Source/projection | Fields or field families | Decision |
|---|---|---|
| Developer shell and existing cookie policy | Verified profile display/email, UI preferences, developer check; navigation, fixed headings | A: permitted Vercel shell; no clinical analytics reads |
| Member administration allowed_users select | id,email,first_name,last_name,is_active,created_at,can_manage_second_look_catalog | A: approved-access administration, retained verbatim on Vercel |
| Member administration mutations | Names/email for approval, created_by verified actor; memberId/isActive and self-deactivation protection | A: retained existing GET/POST/PATCH; no analytics joins |
| System deployment props | VERCEL_ENV or NODE_ENV and VERCEL_GIT_COMMIT_SHA only | A: frontend deployment labels; these are NOT backend deployment identity |
| Member analytics allowed_users/profiles/preferences | Membership identity/access/developer/createdAt; user_id,email,display_name,first_signed_in_at; theme,review_mode,second_look_enabled,major_edits_only,learn_enabled,font_family,font_size | B within combined analytics dataset; backend only. Standalone administrative projection above remains permitted |
| Auth admin account projection | Verified account id, email match, created_at,last_sign_in_at; output userId/accountCreatedAt/lastSignIn/firstSignIn | B within analytics; raw Auth admin response is not returned |
| member_api_requests | id,user_id,feature,started_at,finished_at,outcome,duration_ms,is_mock,sdk_retries,model_calls,has_case_context,conversation_turn_number,conversation_session_id,web_search_used | B user-linked clinical/workflow chronology |
| member_model_usage | id,request_id,model,input_tokens,cached_input_tokens,output_tokens,reasoning_tokens,estimated_cost_usd | B joined user-linked usage/cost history |
| member_interactions | id,user_id,action,topic_key,exposure_id,created_at | B clinical-derived keys/activity |
| second_look_exposures | id,user_id,review_event_id,second_look_concept_id,canonical_study_type,modality,body_region,context_tags,shown_at | B clinical-derived context and ownership |
| second_look_feedback_events | id,user_id,exposure_id,second_look_concept_id,feedback_type,created_at | B user-linked feedback |
| saved_topics/articles and concepts | topic id,user_id,topic_key,title,saved_at; article id,user_id,created_at; concept id,display_name | B possible sensitive text and teaching/activity links |
| member_analytics_config | id,tracking_started_at | C: individually operational, moved with dataset to preserve warnings/coverage |
| ConsoleData.meta | now,tracking,since,grain,scope,members,signed_up,member_pages,highest_cost_member{id,name,cost,unknown} | B/C mixed; entire response backend only |
| ConsoleData activity | kpis DAU/WAU/MAU/reviews/mode/user totals; series bucket/mode counts/users/requests/reviews/cost/unknown/latencies; leaders id/name/value; members id/name/user_id/developer/reviews/recent/days/product_days/mode counts/cost/unknown/exposures/interactions/engagement | B/C mixed user-linked activity |
| ConsoleData clinical/engagement | study reviews/mix dimension,label,count; second_look exposures/interactions/useful/negative and concept id/name/counts/rate; adoption; growth approval/first-login/cumulative counts; distribution quantiles/concentration | B/C mixed clinical-derived projections |
| ConsoleData costs/system | cost windows; workflow request/outcome/cost/latency fields; models tokens/incompleteness/cost/usage; snapshot cohort/cost/observed-day fields; health counts/percentiles; failures time,feature,http_status,category,duration_ms,model; unattributed_cost | C individually; moved wholesale because RPC is mixed and user-linked |
| ConsoleData.becqi | Request/user/session/turn/context/search/outcome/token/cost/unknown/latency totals and time series | B/C; existing projection preserved; no Becqi streaming migration |
| model-pricing POST | Price insertion; optional scans usage id/token counts + joined request started_at; update pricing_id/estimated_cost_usd | C review resolves to sensitive operational linkage for backfill: unchanged but requires a dedicated future migration/cutover. NOT approved as a completed Vercel boundary |

All selected columns in `lib/member-analytics/data.ts` remain unchanged. Complete console field definitions remain in `lib/developer-console/types.ts`; no RPC field is silently removed. No raw report column is added. Names/topic/context metadata cannot be certified PHI-free.

## C. Independent endpoint contracts

Both use existing developer exact-origin CORS, explicit bearer `getUser`, fresh active allowlist and fresh `canManageSecondLookCatalog`. Mapping permission alone never suffices. Authorization happens before retrieval/query-specific existence decisions.

| Route | Strict query | Response |
|---|---|---|
| GET /api/developer/member-analytics | optional UUID memberId; no duplicates/extras | `{data: AnalyticsData, memberId: UUID or null}`; optional member lookup404 after authorization; missing allowed-user source503 rather than false404 |
| GET /api/developer/console | required kind analytics/costs/system; optional scope,range,grain,page,sort,workflow strings <=120; no duplicates/extras | `{filters,data:ConsoleData}`; existing RPC-null/error becomes503 `{filters,data:null}`, never fabricated totals |

GET body rejected before auth; unsupported methods405; invalid query400; missing/invalid credentials401; membership/permission403; safe dependency/retrieval503; existing phase deadline504. JSON no-store. Only fixed routes/queries: no arbitrary table/RPC/owner/role selectors.

`readConsole` is server-only and Next-independent. The existing `loadConsole` cookie entrypoint retains its public contract and policy, delegating to this shared service. Member loader was already Next-independent; optional signal/all-sibling observation/resource guards were added without copying metric logic. Shared service functions themselves are privileged internal functions; external dispatcher is the authorization boundary.

## D. Metric and filter parity

No metrics, cost/pricing functions, presenter components or SQL changed. Successful non-demo Review/Impression counting, qualifying activity, Chicago day boundaries, streaks, tied percentiles, active nondeveloper cohort, pending/failed/retried unknown-cost handling, token denominators, latest feedback, study review deduplication, Becqi definitions and incomplete-history notices remain exact.

`filtersFrom` is unchanged: analytics beta/all; Costs/System all; kind-specific period defaults; all-history monthly; page clamped1..100000; original grain/sort/workflow defaults and invalid-value normalization. New transport rejects ambiguous arrays/duplicates, unknown keys and oversized strings rather than interpreting arbitrary inputs. Valid existing links and default normalization remain compatible. The RPC's p_scope,p_range,p_grain,p_page,p_sort,p_workflow are identical.

Member detail retains the full analytics dataset because existing client percentile/comparison functions read cohort requests, costs and interaction/exposure rates. This is developer-authorized but not minimal; a later narrowly proven summary projection could reduce it. No unrelated event history is exposed to an ordinary member. Existing member lookup is the allowlist row UUID, not caller identity. Malformed UUID still Next notFound after policy; a valid absent UUID yields backend404 and an explicit client missing-member/back-link state (the shell's HTTP status is200, unlike the former SSR existence404).

## E. Browser transport and lifecycle

Extends the existing fixed privileged operation map with two GET operations and strict domain query schemas. Existing token/origin/owner checks, omit credentials, no-store, redirect rejection,45s bounded browser wait, AbortSignal, sanitized errors and no retry/fallback are reused. No new session system, key verification, token storage or cross-user singleton.

DeveloperAnalyticsWorkspace reuses layout PrivilegedSessionProvider. Its result key includes owner/kind/memberId/query/administrative refresh signature/retry. A late result cannot render under another key. Effect cleanup aborts obsolete requests; active guard handles noncooperative transports. Encountered401/403 invalidates the existing scope and hides data. Signout/account switch clears the scope. Each load is fresh server authorization; no analytics cross-request cache was added. StrictMode setup/cleanup can start then abort the initial request; no mutation or unconditional replay occurs. Manual retry/refresh is explicit and current.

MemberManagement and its requests remain byte-identical. Its existing router.refresh produces new safe allowlist props; the analytics refresh signature changes only when administrative data changes, not on unrelated input typing. Analytics can also refresh independently. Server refresh does not retrieve analytics. Console GET forms/links retain existing query navigation, native form behavior, pagination and back/forward; rehydration fetches from backend.

## F. UI compatibility

Existing MemberAnalytics, MemberAnalyticsList, DeveloperAnalytics, DeveloperCosts, DeveloperSystem, DeveloperConsoleShared, charts, Becqi panels, StudyMix and RevenueSimulator are unchanged. Loading/unavailable/explicit retry and missing-member states surround them. No data is replaced by zero. Presentational widgets retain their exact starting HTML under deterministic fixtures. System metadata passed by the frontend page represents frontend Vercel environment/commit only; backend environment is not inferred from it.

## G. CORS

Reuses BECQUEREL_DEVELOPER_ALLOWED_ORIGINS, GET-only method entries, approved exact HTTPS origins/loopback development, authorization/content-type allowlist and Vary. No wildcard, cookies or credentials allowance. Preflight no auth/database effects. Approved-origin errors keep CORS. Missing Origin never bypasses developer authorization. No new environment variables.

## H. Performance and resource boundaries

Member loading preserves12 parallel paginated sources,500 records/page, followed by Auth admin500/page. Every sibling settles before request work releases. Cancellation checked before each page, after returns and before Auth admin calls. The existing admin factory forwards signal to request-local supported Auth/PostgREST fetches. No calculation or source is discarded to save time.

Previously unbounded table/Auth loops now fail safely at200 full pages (100000 rows/source) with503 rather than return truncated metrics. A short final page below that bound completes normally. A source exactly100000 requiring another page is conservatively refused. Auth account page count has the same bound. Both responses have32MiB serialized-byte cap; no partial response on overflow. Existing developer deadline30s, configurable1..60000ms, auth10s, browser45s and existing shutdown grace15s retained. These are conservative integration safety limits, not a proven production capacity envelope. JSON assembly and multiple large concurrent loads still require memory/CPU staging measurements. Existing RPC pagination/aggregation remains unchanged (25 members/page,50 models,30 failures where specified by SQL).

Local synthetic SQL/wire/HTTP timings in test records establish behavior, NOT real Supabase/Azure latency. No production row cardinalities, remote round-trip timings or query plans measured. Backend test execution includes deterministic capacity and abort gates; no per-item RPC loop was added. No cache/queue/service/dependency introduced.

## I. Security and privacy

No token/claims/dataset/SQL/error-body logging added. Provider errors sanitized. The existing generic diagnostics are retained; no response-body telemetry. User IDs/filters remain in supported URLs; no clinical prose/title/context query parameter added. Tokens only in Authorization. Fresh getUser and allowlist permissions unchanged; no getClaims. Browser caches are not realtime permission revocation feeds; previously downloaded data cannot be retroactively withdrawn, but encountered denials and auth changes hide it. No PHI scrubber or HIPAA compliance claim.

## J. Legacy operations and cutover

Member administration GET/POST/PATCH remains Vercel: reviewed exact allowlist projection/mutations above, unchanged normalization, duplicate handling and self-deactivation restriction. Model-pricing POST remains unchanged deliberately: price-version insertion is operational, but optional backfill scans user-linked usage IDs/tokens and request timestamps, then updates unknown usage costs. It is NOT automatically approved nonclinical. A separate explicit migration/cutover must move that sensitive backfill path (without changing effective dates, estimateCost or partial-failure semantics). Current operation can partially persist price/update rows before error; no rollback claim. No automatic pricing replay or engine rewrite added. This residual blocks declaring the entire Vercel clinical-derived boundary complete; it does not block developing Becqi next.

Production cutover prerequisites: deploy backend with configured origin/CORS and existing services, validate synthetic staging accounts and dashboards, then enable public API origin for the frontend. Never route analytics through a Vercel fallback. After a final clinical-boundary cutover, rollback must remain backend-only or fail closed. No deployment executed here.

## K. Validation

Final executed counts/commands are recorded additively in TEST_RESULTS.md and test-results.json.task4e6. New tests execute all five SSR pages with real access checks; only safe client-boundary/presentation modules are doubled. Test retrieval against the original immutable loader, compare exact RPC arguments/response, retain original metric/SQL tests and compare real React HTML. Copied-distribution HTTP tests execute actual SDK getUser/PostgREST behind synthetic transports outside Next, including revocation, query validation, CORS and pending shutdown. Offline runner retains all strict-network and loopback restrictions.

Initial failures were test/workspace issues, not suppressed: historical parity objects missing from the fresh shallow tree; a fixture omitted feedback table; comparison made before auth provisioned profile/preferences; disconnect helper was initially used without its response/socket wrapper; old source assertions expected inline auth/RPC rather than extracted helpers; manual fixture missed DB creation defaults and passed a consumed Request stream. Corrected fixture/setup/assertions retain actual policy checks. No skips, guard weakening, permissive network access or production fixes concealed failures.

## L. Staging gates

Real Supabase getUser/Auth admin pagination/permissions and partial source errors; exact production CORS/origin; deployed five-page browser deep links/filter/back-forward/refresh; larger cohorts/long history and response memory; concurrency/pool limits; Azure ingress; cancellation/noncooperative SDK retries and forced shutdown. Auth Admin listUsers may not stop immediately if already in noncooperative SDK work. All accepted work remains observed; forced shutdown does not imply remote cancellation or rollback. Full browser adversarial delay matrix remains a staging gate in addition to deterministic offline guards.

## M. Remaining clinical boundaries

This task removes analytics reads from the five named SSR page renderers. It does not finish the entire Vercel boundary. Remaining routes/callers include model-pricing backfill, Becqi frontend/streaming path, Review/Impression frontend cutover and unretired legacy clinical/privileged handlers, plus final telemetry/error-reporting review. Existing Learn/saved-resource/supporting/privileged migrations and their acceptance gates remain. No Task4F code or live resources modified.

## Final validation and inventory

Newly executed:64 targeted backend +34 targeted browser/SSR/parity tests;554 complete backend;898 migration;1157 offline+4 assertion scripts in each of two runs. Zero failures/skips/TODOs. Root/backend TypeScript, backend build/copied distribution and isolated frontend build passed.269 protected paths,14 historical manifests,15 explicit deltas.

### Local synthetic measurements

Ten requests per route, injected identity verifier, SDK wire fakes, tiny synthetic rows and loopback HTTP; no external latency. Counts exclude existing auth checks. Member path13 retrievals=12 paginated table sources+1 Auth admin page; console1 RPC. No analytics writes.

| Kind | P50 ms | P90 ms | P95 ms | JSON bytes | Source calls |
|---|---:|---:|---:|---:|---:|
|members|1.341|2.610|2.616|1570|13|
|analytics|0.675|0.815|1.120|2134|1|
|costs|0.881|0.979|1.073|2132|1|
|system|1.277|2.898|4.179|2131|1|

No inference about production capacity or real Azure/Supabase improvement follows from these timings. Existing full-data requirements and source bounds above remain staging gates.

### Reviewed production files

- `app/developer/analytics/page.tsx`
- `app/developer/costs/page.tsx`
- `app/developer/members/[memberId]/page.tsx`
- `app/developer/members/page.tsx`
- `app/developer/system/page.tsx`
- `backend/src/routes/privileged.ts`
- `components/DeveloperAnalyticsWorkspace.tsx`
- `lib/developer-console/contracts.ts`
- `lib/developer-console/data.ts`
- `lib/developer-console/service.ts`
- `lib/developer-database/browser-transport.ts`
- `lib/developer-database/privileged-contracts.ts`
- `lib/member-analytics/data.ts`

### Tests/tooling/documentation inventory

- `docs/azure-migration/API_CONTRACTS.md`
- `docs/azure-migration/BASELINE.md`
- `docs/azure-migration/CLINICAL_DATA_BOUNDARY.md`
- `docs/azure-migration/DEVELOPER_ANALYTICS_BOUNDARY.md`
- `docs/azure-migration/MIGRATION_ACCEPTANCE.md`
- `docs/azure-migration/TEST_RESULTS.md`
- `docs/azure-migration/task4e6-analytics-fingerprints.json`
- `docs/azure-migration/test-results.json`
- `scripts/migration-analytics-fingerprints.mjs`
- `scripts/migration-offline.mjs`
- `tests/developer-console/system.test.ts`
- `tests/member-analytics/metrics.test.ts`
- `tests/migration/backend/compiled-analytics-fixture.cjs`
- `tests/migration/boundary-guard.test.ts`
- `tests/migration/developer-analytics-backend.test.ts`
- `tests/migration/developer-analytics-browser.test.ts`
- `tests/migration/developer-analytics-parity.test.ts`
- `tests/migration/developer-analytics-ssr.test.ts`
- `tests/migration/frontend/developer-analytics-browser-entry.tsx`
- `tests/migration/frontend/developer-analytics-browser-fixture.ts`
- `tests/migration/frontend/developer-analytics-render.tsx`
- `tests/migration/helpers/developer-analytics-harness.ts`
- `tests/migration/privileged-browser.test.ts`

### Boundary topology

```mermaid
flowchart TD
 B["Developer browser"] --> V["Vercel developer shell"]
 V --> A["Permitted allowlist administration"]
 B --> N["Independent analytics endpoints"]
 N --> P["Bearer and fresh developer policy"]
 P --> M["Existing member sources"]
 P --> C["Existing console snapshot RPC"]
```

Vercel does not fetch either new endpoint. It supplies only reviewed safe administrative fields, route filters/member UUID and frontend deployment labels.
