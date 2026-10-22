# Phase 2 — Azure staging and controlled cutover handoff

Prepared 2026-10-22 from the completed Phase 1 migration branch. **Execution has not begun.** Use synthetic studies and approved test accounts only. Preserve all thirteen Vercel clinical handlers through Azure staging and protected frontend testing. Production changes require a separate explicit authorization after staging acceptance.

## Priority 0 — establish ownership and resolve release blockers

Assign a release operator, Azure/Vercel administrator, security/privacy reviewer, database owner and radiologist/clinical reviewer. Record who approves measured latency/load and clinical criteria; local tests do not invent those thresholds.

| Required input | Source-verified starting point | Must be supplied/discovered in Phase 2 |
| --- | --- | --- |
| Subscription, tenant, resource group, region, plan | No identifiers configured by this task | Approved account, budget, region/data policy, capacity, App Service Linux resource/slot names |
| Node/runtime | Bundle targets Node 24; artifact engine `>=24 <25` | List supported Linux runtimes and confirm actual instance Node 24; no unreviewed downgrade |
| API identity/TLS | Standalone Node HTTP app; browser requires an independent origin | Actual staged hostname, certificate/TLS/ingress chain and final approved API origin |
| DB/provider | Existing Supabase/OpenAI server adapters | Isolated/approved Supabase project, roles/RPCs, provider project/model access and secret references |
| Frontend | Current migration branch routes nineteen sensitive paths directly | Protected staging URL, Vercel project/deployment scope, OAuth redirects and exact CSP/origins |
| Rollback | Standalone artifact + direct frontend can be versioned | Prior validated artifact(s), slot/config references, compatible capability policy and rehearsal evidence |

**P0 blocker: synchronous operation/ingress compatibility.** Review and Impression retain a 32-minute post-auth operation budget and existing SDK timeout/retries. This is not evidence a hosting ingress allows that duration. Test long silent reasoning/response intervals through the exact deployed route, including custom TLS/proxies. Microsoft documents an approximately 240-second Linux App Service response/idle limit. If the configured workload cannot complete with accurate accounting/cancellation semantics, stop: independently scope an approved hosting/protocol change. Do not silently shorten model retries/timeouts or treat a fast successful case as resolution. [Microsoft timeout guidance](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/web-request-times-out-app-service).

Source also has a default 60s idle socket timeout, extended per route to its request budget plus a margin; these Node extensions do not extend external ingress. Auth is bounded to 10s; Learn and pricing 180s, Becqi up to 240s, shutdown grace 15s. Measure first byte/text, silent gaps, complete JSON, provider cancellation and forced termination/accounting, not only average response time. Numeric operational acceptance thresholds and workload sample size need approval.

## Priority 1 — build and deploy the independent staging artifact

1. Pin the accepted repository commit and lockfile. In a clean Node 24 build environment, install locked dependencies including build dependencies, run root/backend TypeScript and `npm run backend:build`, then preserve the produced artifact digest and provenance.
2. Package the **contents of `backend/dist`**, including `server.cjs`, `backend.cjs`, its generated package metadata and the real conditional `node_modules/server-only` marker. No Next app, tests, `.env`, `.git`, local credentials or frontend build is required in that runtime. Record build metadata privately. The existing compiled-copy tests verify independence from Next.
3. Use startup `node --conditions=react-server server.cjs` from the deployed artifact directory (or its generated `npm start`). Configure `HOST=0.0.0.0` and the actual platform-supplied numeric `PORT`; the source defaults `127.0.0.1:3001` are local defaults. Verify the listen event and real instance runtime.
4. Deploy to an isolated protected staging slot/service only after authorization for Phase 2. Preserve slot identity, release SHA/digest and configuration references. Use supported platform secret storage/references; keep secrets out of public build variables, source and logs.
5. Verify HTTPS `/health` for liveness, then real bearer `/auth/me` and synthetic feature probes for dependency readiness. `/health` alone does not test secrets, provider availability or DB policy. A missing OpenAI key can select mock behavior: require the intended key to be present and `MOCK_AI=false`, then verify actual synthetic provider usage without printing the key.
6. Configure exact frontend origins in all six CORS lists; verify approved/disallowed/missing Origin, every method/header, no wildcard/credentials, no new preflight work, no-store errors and shutdown. Verify CSP `connect-src` includes only required API/Auth destinations for the staged frontend; the repository has no deployed CSP policy to assume.
7. Set safe structured logs/metrics and restricted access/retention. Exclude bodies, Authorization/cookies/OAuth values, sensitive query values and raw SDK errors from ingress/APM/function logging. Include operational errors, durations, capacity, cancellation, drain/forced exit, accounting gaps and cost anomalies using appropriate access controls.

Microsoft documents listing supported Linux Node runtimes with `az webapp list-runtimes --os linux` and selecting/verifying runtime configuration. Inspect available runtime/plan/slot controls in the authorized subscription; none is assumed provisioned here. [Node.js App Service configuration](https://learn.microsoft.com/en-us/azure/app-service/configure-language-nodejs).

## Environment names and secret separation

Use [the exact 38-name inventory](audit-4g4c/environment-inventory.json) for consumer locations, runtime ownership and removal dependencies. Values were not read. There is no new compatibility/version environment variable in current production source.

| Group | Names / action |
| --- | --- |
| Azure clinical secret | `OPENAI_API_KEY`; preserve Vercel copy while legacy handlers work. Remove Vercel access only after accepted retirement/historical restriction and explicit authorization |
| Privileged DB/account secret | `SUPABASE_SERVICE_ROLE_KEY`; Azure clinical DB and Vercel permitted account/admin flows still require capability. Do not indiscriminately delete/rotate it; separately review least-privilege split |
| Project/verifier/browser identity | `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, fallback `NEXT_PUBLIC_SUPABASE_ANON_KEY`; match projects, retain public Auth configuration on frontend and required verifier settings on backend |
| Frontend API origin | `NEXT_PUBLIC_BECQUEREL_API_ORIGIN`; protected staging build only until authorized production cutover; never point to a Vercel clinical relay |
| Six exact CORS lists | `BECQUEREL_PRIMARY_ALLOWED_ORIGINS`, `BECQUEREL_LEARN_ALLOWED_ORIGINS`, `BECQUEREL_RESOURCE_ALLOWED_ORIGINS`, `BECQUEREL_SUPPORT_ALLOWED_ORIGINS`, `BECQUEREL_DEVELOPER_ALLOWED_ORIGINS`, `BECQUEREL_BECQI_ALLOWED_ORIGINS` |
| Clinical model settings | `OPENAI_REVIEW_MODEL`, `OPENAI_IMPRESSION_MODEL`, `OPENAI_IMPRESSION_REASONING`, `OPENAI_LEARN_MODEL`, `OPENAI_BECQI_MODEL`, `OPENAI_BECQI_REASONING`; retain approved settings/default behavior; Review/Learn need configured model names for real generation |
| Operational settings | `NODE_ENV`, `MOCK_AI`, `HOST`, `PORT`, `SECOND_LOOK_PHASE1_COVERAGE_TARGET`, `BECQI_RATE_LIMIT_PER_MINUTE`, `BECQI_RATE_LIMIT_PER_HOUR`, `BECQI_RATE_LIMIT_PER_DAY`, `BECQI_WEB_SEARCH_MODE`, `BECQUEREL_LATENCY_DIAGNOSTICS`, legacy `RAID_LATENCY_DIAGNOSTICS` |
| Literature/CLI configuration | `RADIOGRAPHICS_EMBEDDING_MODEL`, `RADIOGRAPHICS_ENRICHMENT_MODEL`, `RADIOGRAPHICS_INGEST_CONCURRENCY`, `RADIOGRAPHICS_REQUEST_DELAY_MS`, optional `NCBI_API_KEY`, `NCBI_EMAIL`; separate app metadata resolution from CLI ingestion consumers |
| Vercel display metadata | `VERCEL_ENV`, `VERCEL_GIT_COMMIT_SHA`; nonclinical System labels, not credentials |

Do not print environment values while collecting evidence; record names, presence, secret references and approved configuration/digests. Preserve legitimate Vercel OAuth/account/profile/preferences/member administration. Removing OpenAI keys alone does not prevent clinical mock/DB execution in an old artifact. Restrict all reachable old deployments and retire handlers before claiming the boundary.

## Priority 2 — protected frontend and real staging test matrix

Build a protected preview from the accepted migration commit, configured to the staged independent HTTPS API. Keep production unchanged and all thirteen legacy adapters intact. Test from a real browser and record frontend/backend artifact IDs, origin, region, runtime, approved test identity, cache state, concurrency, timestamps, response class and safe accounting evidence. Do not store raw synthetic reports/tokens in the operational evidence bundle.

| Area | Required deployed evidence / go-no-go condition |
| --- | --- |
| Auth/membership | Real Supabase getUser token validation; missing/expired/wrong-project/invalid/revoked token, refresh, inactive/unapproved user, verifier outage. Fresh membership/permissions observed on next request; no trust in decoded claims alone |
| Account flows | OAuth callback/redirect/cookie behavior, logout/account changes, preferences, profile and permitted member administration continue working |
| Full Review | Synthetic normal/omission/contradiction cases with reviewed expectations; options, result fields, copy/apply/undo, long reasoning, 32-minute configured budget versus measured ingress, no duplicate submission/fallback |
| Impression Only | Separate generation/reconciliation, timeout/disconnect/uncertainty, output copy and mode changes; no accidental Review generation |
| Second Look | Existing ranking, owned operation identity/RPC atomicity, exposure/utility records, feedback ownership; original clinical behavior preserved |
| Learn | Cache hit/miss and concurrent generation; 1–4 keys, explicit topic selection, lazy tabs, case/user/reset invalidation, no private key in new Next navigation/Flight |
| Becqi | Real progressive delta/resources/done/error through ingress; first text and silent gaps, Stop/tab/account disconnect, bounded framing/backpressure, lease cleanup, terminal accounting and no replay |
| Resources/Library | Topic/article save/read/delete, catalog and PMID identity, valid external canonical references, unsafe citation text, ownership, read-only Library projection and user switch |
| Feedback/interactions/search | Existing schemas and ownership; valid/invalid event behavior, free-text embedding path, no frontend clinical relay |
| Developer database | All catalog sections/details/search/filter/pagination, allowed updates/version conflicts, mapping-only versus developer permissions; private search remains browser-owned |
| Corpus/mappings | Read/preview/edit/confirmed purge/taxonomy operations, stale version, partial mutation and lost acknowledgement; fixed safe errors, no automatic destructive retry |
| Analytics/Costs/System | Member clinical analytics, filters/sort/pagination/refresh, scoped permissions, unchanged aggregation/cost formulas and safe System release metadata |
| Model pricing/backfill | Duplicate/effective-date ordering, conditional null-cost updates, partial/lost acknowledgement, large scans/capacity refusal, cancellation, real PostgreSQL races and accurate statement-count reporting |
| SQL/RLS/ownership | Real service-role/RPC privileges and owner checks; separately verify user-role RLS, cross-user denials, multi-connection dedup/atomicity and deployment schema parity |
| Rate/capacity | Multiple backend instances, real lease/rate-limit RPC serialization, 429/overload, resource bounds and recovery; single-connection PGlite/local tests do not prove this |
| Refresh/new tabs | Empty transient state after reload, deliberate copy warning, safe tab/history behavior, no transcript/report local/session storage or cross-user restoration |
| CORS/CSP/cache | All nineteen paths plus auth/health; six exact lists, request/response trace headers, denied/duplicate/private-network preflights, no-store errors, CSP and actual browser-readable shutdown responses |
| Outages/partial completion | Auth/DB/provider/network failure and accepted-but-unacknowledged writes; no raw errors, false rollback claim, replay or Vercel fallback |
| Lifecycle/observability | Actual SIGTERM/drain/15s forced deadline, request cancellation propagation, model billing/usage accounting, restricted logs/metrics and no body/token/query leakage |
| Compatibility/stale clients | Isolated design integrated only after provisioning; observe/adoption/enforce transitions, unverified policy, copyable work, pending completion, unsignaled old tabs, fixed 410/optional 426 contracts |
| Historical deployments | Full deployment/alias inventory, actual protection/bypass scope, safe clinical probes with zero provider/DB/accounting effects after retirement, no secret reuse assumptions |
| Rollback | Restore previously validated Azure artifact/slot and compatible direct frontend; safe clinical disablement and copy guidance if unavailable; no Vercel clinical rollback |

Local source evidence already protects all nineteen direct destinations, thirteen unchanged legacy handlers and F001/F002/F003/F005/F009 fixes. Deployed acceptance must still inspect actual backend identity/configuration and clinical results; a static origin string or HTTP 200 alone is insufficient.

## Stage C signed go/no-go record

Use one release record containing artifacts/commits/digests, nonsecret configuration references, synthetic test matrix outcomes, clinical reviewer decisions, latency/capacity distributions and failures, ingress/idle limits, real SQL race evidence, ownership/permission results, accounting reconciliation, log/privacy checks and rollback rehearsal.

**NO-GO** for any unresolved material clinical regression, unproven long-operation/streaming compatibility, incorrect identity/origin/permission, missed ownership/atomicity/uncertainty semantics, duplicate billable work, fallback, unprotected reachable clinical deployment, unavailable safe rollback or unexplained accounting/log exposure. Document the blocker and obtain an approved fix/retest. Do not shorten SDK behavior, waive privacy requirements or call patient-data processing approved because synthetic staging passes.

PHI controls are Phase 3; Reporting Signature is Phase 4; HIPAA/private-beta readiness is Phase 5. Those remain separate explicit patient-use gates. F006 permits only the currently reviewed public generic education bytes, not case selections, generated content or user-linked data.

## Priority 3 — prepare compatibility adoption and authorize coordinated cutover

1. Stage/provision the nonclinical bounded policy endpoint and capability-aware client. Start inactive/observe. It must not send reports, topic/usage/user IDs, bearer/cookies or referrers and must not depend on a clinical request. Record current build locally; use fixed numeric capability, monotonic epoch and bounded freshness.
2. Reuse request-owner fences and test disabled new submissions with copyable report/Impression/chat, pending success, explicit Stop/unknown outcome, manual check/reload and no persistence/replay. Prepare notices and an operator-approved adoption interval for existing users. Old unsignaled bundles cannot be patched retroactively.
3. If adopting server 426 enforcement, stage the fixed capability header, exact CORS changes and before-body admission check for all sensitive Azure operations. Version signaling never replaces bearer membership/permissions. Retest protocol unavailable/old policy and release rollback compatibility. No such integration exists in Phase 1.
4. Obtain explicit production authorization identifying artifacts, environment/configuration, timing, adoption window, operator, rollback and stopping criteria. No production settings are changed by this handoff.
5. Deploy the accepted Azure artifact and compatible direct frontend, reverify all feature families/account flows, and allow the approved adoption interval. Then, with explicit retirement authorization, activate approved compatibility enforcement, install the thirteen rejection-only adapters, emit the exact static proxy exclusions and reviewed normalization config, and restrict historical/preview deployments. Future-source simulation is in `scripts/audit4g4c/navigation.mjs --retirement-build`; copy its design into production only through a reviewed Phase 2 change.
6. Drain/verify accepted work, inspect every mapped consumer, and remove only approved clinical provider credentials from Vercel. Preserve permitted account/admin capability. Recheck direct old URLs, aliases, bypass links, stale tabs, provider/DB/ledger counters and no fallback. Arbitrary public edge receipt remains a residual risk; do not claim application retirement alone eliminates it.

Vercel protection features have different deployment scopes and account-dependent availability. Enumerate real deployment IDs/generated URLs/aliases, then verify the protection and bypass scope actually applied; changing the current production alias is insufficient. [Deployment Protection](https://vercel.com/docs/deployment-protection), [Managing Deployments](https://vercel.com/docs/deployments/managing-deployments).

## Stage F — post-cutover and Azure-only rollback

Monitor errors/timeouts/stream gaps, membership denials, duplicate attempts, provider/usage/cost divergence and active user sessions through the agreed observation window. Verify new clients use Azure, known stale clients are handled safely, retired requests produce no auth/model/DB/after work, and old domains are restricted. Verify current work remains copyable and no interrupted operation is automatically replayed.

Rollback only to a **previously validated** Azure artifact/slot and a capability-compatible direct frontend, preserving exact origin/CORS/CSP and secret-manager configuration references. Verify real auth, each operation family, ownership, streaming/cancel, accounting and no fallback before reopening admissions. If restoration fails, keep clinical actions safely unavailable with explicit copy/update guidance. A maintenance admission mechanism must be staged/tested before relying on it; one was not added in Phase 1.

After retirement, never re-enable Vercel clinical handlers, relay or redirect report bodies through Vercel, restore an old relative-API frontend, or automatically retry unknown generation/mutations. Keep retired adapters and historical restrictions in place. Real deployment rollback is **NOT VERIFIED** until Phase 2 exercises it.

The Phase 1 [readiness report](TASK4G4C_CUTOVER_READINESS.md), [route matrix](audit-4g4c/legacy-retirement-matrix.json), [environment inventory](audit-4g4c/environment-inventory.json), [deployment-control inventory](audit-4g4c/deployment-controls.json) and validation evidence form the handoff. They authorize no infrastructure or cutover action by themselves.
