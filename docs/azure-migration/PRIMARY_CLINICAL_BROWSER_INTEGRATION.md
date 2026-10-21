# Task 4G.1 — Full Review and Impression Only direct browser integration

## A. Scope, baseline and architecture

Starting authoritative migration branch `TNielsonMD/becquerel:codex/azure-migration-auth-boundary`, remote commit `c2613dae001a86e42de0a159aff0ab752fc1e3f6` (completed4F), tree `cc3748bbae898f92611ec0b28daccdbd1675be85`. Remote reference/commit were freshly read. A new writable checkout was materialized from those immutable Git objects with503 available blobs individually SHA-verified;40 unavailable historical result/binary blobs retain their remote Git identities/index entries. No uncommitted older source was used. Dependencies were reused without installation. Original checkout and main were untouched. Baseline was newly rerun:1239 tests+4 scripts, no failures/skips/TODOs; actual4F275-path check passed before changes.

WIP preservation `cbff6f48ab27c1cb67adb7bc316791997c880f29` was pushed and verified before lengthy validation, explicitly validation pending. Final results below are newly executed, not historical counts.

Before: `components/BecquerelApp.tsx:reviewReport()` sent report/options to relative Vercel `/api/review` or `/api/impression` using cookies. After: same UI creates one immutable submission and invokes a fixed direct browser transport, using the existing access token, into the already-implemented independent endpoints. No clinical service was rewritten.

```mermaid
flowchart TD
  U["Existing Review UI"] --> T["Fixed direct bearer transport"]
  T --> A["Node getUser and fresh membership"]
  A --> R["Existing Full Review"]
  A --> I["Existing Impression Only"]
  R --> S["Existing atomic Second Look persistence"]
  R --> J["Validated JSON and current-case guard"]
  I --> J
  J --> U
  R --> L["Existing tracked accounting"]
  I --> L
```

Legacy Vercel routes remain byte-identical for currently deployed clients. New browser code never falls back to them. This is development integration, not an Azure deployment, endpoint retirement or completed global Vercel data boundary.

## B. Transport contracts and response preservation

`lib/clinical/browser-transport.ts` exports `requestPrimaryClinical`, typed two-operation input, sanitized error categories and response validation. Paths are a closed mapping: review→`/api/review`, impression→`/api/impression`. Caller cannot choose an arbitrary route or host. Existing `learnApiOrigin` validates `NEXT_PUBLIC_BECQUEREL_API_ORIGIN`: absolute HTTPS (loopback HTTP only for local development), no credentials/path/query/fragment/wildcards and no current frontend origin. Missing/unsafe configuration fails before session access/fetch. No origin is inferred from the website.

Both requests: POST, mode:cors, credentials:omit, cache:no-store, redirect:error, caller AbortSignal, JSON Content-Type, existing bearer access token and `X-Becquerel-Trace-ID` containing a generated bounded identifier. Report text/token never enters URLs or extra diagnostics. Full Review body is exactly `{report,options:{secondLook,majorEditsOnly}}` with selected booleans. Impression body is exactly `{report}`. Body is serialized before the first await; later edits to state/options cannot mutate it.

Runtime checks reuse existing model schemas and add existing service-generated IDs/studyTags/optional utility/context fields. Error envelopes and invalid JSON/content types/required structures are rejected. Validation returns the original JSON object, not Zod's stripped parse output: server `feedbackId`,feedbackKey,findingKey,associationKey,contextScope,utilityState and unknown compatible extension fields survive exactly. No client exposure ID is generated. Existing4-item Second Look/4 Learn descriptors/8 impression items/2 reconciliation maximums remain; no stricter new clinical constraints or changed backend schema.

## C. Authentication and safe failure

Existing Supabase browser `getSession()` supplies the access token. Before sending and after JSON parsing, the helper checks session retrieval errors, presence, expiration and expected user identity. No refresh token, new persistence, JWT decoding or role claim trust. Session retrieval/fetch/JSON waits respond to cancellation while late noncooperative settlements remain observed. No automatic replay after401, token refresh, network failure, timeout, malformed success or provider error.

Backend authorization remains the authority: unchanged `getUser(token)`, active membership, provisioning and permission policy, and verified user ID for accounting/persistence. No getClaims activation. Browser matching only prevents stale/cross-account display. Account transition additionally aborts/clears the workspace; keyed workspace remount prevents even a prior-owner render when props change. Missing/invalid auth401, membership403, recognized unavailability503, timeout504 and existing backend clinical400 behavior remain unchanged. Browser renders fixed messages, never raw provider/SQL/Supabase bodies or the legacy backend's potentially misleading 'report was not stored' wording. Failure alone does not erase the report or replay generation.

## D. Primary-only CORS

New nonsecret server configuration `BECQUEREL_PRIMARY_ALLOWED_ORIGINS`: exact comma-separated frontend origins, existing strict origin validator, max16; empty default denies browser cross-origin access. One shared allowlist covers Review and Impression only. Other endpoint allowlists are unchanged. CORS is checked before method/admission/auth/body/model/accounting, including shutdown failures.

OPTIONS: validate exact approved Origin, POST, required authorization/content-type, optional x-becquerel-trace-id; reject duplicates/unknown headers/private-network requests. Trace is allowed but not required for compatibility with existing nonbrowser callers/server-generated IDs. No token or dependency work on preflight. Response204/no-store with fixed allowed headers/method and Vary:Origin,Access-Control-Request-Method,Access-Control-Request-Headers. Unapproved/missing origin preflight403; malformed approved preflight400. Actual requests from approved origins include ACAO, Vary:Origin and Expose-Headers:Server-Timing,X-Becquerel-Trace-ID on successes and400/401/403/413/415/503/504/405/busy/shutdown failures. No wildcard, cookie credentials, or reflected arbitrary Origin. Requests without Origin retain existing nonbrowser bearer behavior.

Before releasing the frontend, deploy an independent staging backend and set the public API origin plus exact primary origins there. No deployed config or environment file was changed here. Cold/configuration failure remains explicit, with no Vercel relay.

## E. Review operation identity and retry limits

One explicit submission generates one existing `crypto.randomUUID()` trace tied to the report/options snapshot. Full Review sends it as operation identity, using unchanged accepted format and `(verified user_id,operation_id)` resolver/atomic persistence. Impression still generates its own backend trace instead of adopting caller correlation; unchanged by this task. Exposed timing/correlation headers remain accessible when existing diagnostics enable them.

An explicit new Review click is a new submission/new UUID, even with unchanged text. Never silently reuse an ID for changed report/options. Client duplicate guard prevents accidental parallel submissions but is not distributed idempotency. Persistence deduplication does not deduplicate model execution or request accounting. Network loss, cancel, timeout or parse failure may follow a successful invocation/commit; there is no automatic retry. Manual resubmission can be billed again. Task4C.1/.2 identity/resolver/SQL and feedback relationships are untouched; existing isolated SQL/concurrency suites remain regression requirements and real multi-connection contention remains a staging gate.

## F. Impression Only

The fixed impression operation sends no Review options and uses the existing dedicated service. Impression/reconciliation arrays are validated and retained. The UI selects the submitted mode's response, never reinterprets Impression as Full Review. No Second Look persistence is added. Existing apply/reconcile/Undo behavior remains.

## G. Frontend lifecycle, ownership and UI

New tiny `createClinicalRequestOwner` is local to one mounted workspace. `begin()` synchronously refuses duplicate clicks before React loading updates. Cancellation releases only the obsolete local owner and aborts its signal; old finally cannot release a newer controller. Every submission increments existing requestGeneration. Request acceptance requires mounted/current owner, un-aborted signal, same generation, same user, exact report snapshot, same Review mode and same selected Review options. A latest-state ref additionally guards asynchronous preference rollback or other state changes. Component teardown cancels work; StrictMode does not submit automatically or retain a disposed global owner.

Existing generation invalidations now also abort on report edits/clear/new report/mode reset. Changing relevant Review options during a request cancels it. Normal Learn/Review tab changes preserve the mounted workspace and Becqi conversation. Theme/typography/preference storage remains unchanged. Auth sign-out/change clears old clinical state and memory and prevents pending results from rendering. Existing restored navigation-interruption message remains; a failed request cannot clear a newer loading state or populate an unrelated case. No new Stop control or layout change.

The main JSX and CSS are byte-compared to baseline; only network/lifecycle logic and the workspace user key differ. Existing report editor, skeletons, errors, Second Look feedback cards, Edits, Apply impression/All, resolution dialog, Undo, copying, Learn descriptors and active Becqi context remain.43 historical function fingerprints are preserved:6 primary request/lifecycle function deltas have explicit previous/current hashes;2 older approved Learn UI deltas remain;35 other function hashes remain frozen. Historical fixture files were not rewritten.

## H. Clinical parity and downstream compatibility

Existing legacy-vs-independent endpoint parity tests run alongside new browser-contract checks. Actual listening backend JSON is passed through the real browser transport with exact equality, not clinical wording normalization. Synthetic response tests verify all Second Look identifiers/extensions and nested structures. Existing tests protect actual atomic SQL, operation collisions/retries, ownership, failure fallback and usage. New compiled test runs copied bundle outside Next with real installed SDK request/structured-response processing and controlled wire responses; both routes persist/account successfully.

Interactive tests use the actual StrictMode BecquerelApp, real React DOM and a separate real Node listener; only session/provider/database/framework navigation/image I/O is synthetic. Verified Full Review/loading, double click→one provider call, Second Look+edits+impression, apply/Undo, feedback, Learn (no new unnecessary teaching model call), Becqi current case/chat retention, Impression reconciliation, report editing/clear/mode/options/unmount races, safe model failure/manual retry, delayed token/account switch, and sign-out. Old response finishing while newer B remained pending did not clear loading; only B appeared after its gate was released. The final-source rebuilt fixture repeated duplicate/old-new race, Impression and delayed-account checks. Network evidence in both fixtures:0 frontend clinical API calls,0 unexpected dependency requests. Browser session/tokens/report text are not persisted by the new code. Full deployed Google OAuth/branding/ingress testing is not claimed.

## I. Latency tracing and synthetic evidence

Existing client UUID trace and click/preprocessing/request/firstResponse/fullResponse/renderBegin/renderComplete/firstUsefulContent markers remain. Response headers populate existing serverTiming. Obsolete requestAnimationFrame callbacks cannot publish/clear a newer trace, and RAF cleanup occurs on result change/unmount. Existing development-only trace metadata contains timings/UUID/kind, not report content. No new telemetry service, request-body logging or model/pricing formula.

Controlled timing test uses5 Review+5 Impression requests, synthetic instant Auth/provider/database, actual loopback HTTP; exact samples/environment are in test-results.json.task4g1. Header/full-response markers are asserted in order. The raw HTTP test transport buffers complete HTTP before constructing Response, so these firstResponse samples are NOT actual network TTFB. No real Azure/Supabase/OpenAI latency or end-to-end improvement is claimed; interactive browser gates test ordering rather than production speed.

## J. Deadline and ingress limitation — production gate

Budgets are intentionally unchanged: auth10,000ms; Review and Impression1,920,000ms (32min) after auth. Existing installed OpenAI client defaults600,000ms/attempt and2 retries; no task change to those settings. Initial Node headers10s/body request30s, base socket idle60s, keepalive5s; primary processing temporarily sets socket idle to request budget+1000ms and restores it on finish/close. Shutdown grace15s remains. Browser introduces no independent shorter model deadline; caller aborts obsolete work and browser/ingress may fail earlier.

Complete JSON generally sends nothing during model generation. A32-minute theoretical SDK budget does not establish ingress delivery. Microsoft documents approximately240s Linux App Service idle response behavior: https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/web-request-times-out-app-service . Before production cutover, measure real cold/warm Review/Impression P50/P90/P95/worst case, first response and proxy behavior; verify timing gaps, cancellation/billing and late persistence. Ingress/deadline calibration is an explicit staging blocker until demonstrated or separately hardened; this task deliberately does not lower budgets or change model retries. Browser/network timeout does not prove rollback, no billable work or no late owned Second Look records. Noncooperative provider/SDK retry sleep/database work can outlive HTTP cancellation and must remain tracked under existing bounded shutdown. Forced process kill may lose in-memory accounting. No invented usage or automatic clinical replay.

## K. Privacy and remaining boundary

New request body travels browser→configured backend; no Vercel proxy/rewrite/action/fallback. No added report persistence, browser storage, raw prompt/response/error logging, clinical telemetry headers or URLs. Existing global provider logger/APM/ingress behavior still requires deployment review; unchanged code is not a certification of PHI-safe production configuration. No secrets or patient data were accessed. Phase2 PHI scrubber/server enforcement, agreements/retention/logging controls remain outstanding. Avoiding Vercel alone is not HIPAA compliance.

Legacy `app/api/review/route.ts` and `app/api/impression/route.ts` remain byte-identical for old releases. Stale clients still reach Vercel until Task4G.4 retirement/version handling. Model-pricing backfill is Task4G.2, not implemented. Existing preference/member/pricing administration fetch sites remain explicitly inventoried. Do not claim the overall Vercel boundary complete. Roll back an un-deployed migration build normally; after clinical cutover, roll back only to an approved independent-backend frontend/backend pair, never by restoring a Vercel clinical fallback.

## L. Files and source integrity

Production (5): modified components/BecquerelApp.tsx and backend/src/app.ts; new lib/clinical/browser-transport.ts, lib/clinical/request-owner.ts, backend/src/primary-cors.ts.

Tests/fixtures (10): new tests/migration/primary-browser.test.ts, primary-backend.test.ts, primary-source.test.ts, frontend/primary-browser-entry.tsx, frontend/primary-browser-fixture.ts, frontend/primary-session.ts; modified boundary-guard.test.ts, supporting-source.test.ts, impression-backend.test.ts, learn-boundary-backend.test.ts. Existing method/CORS tests now explicitly assert primary preflight403 for missing/unapproved primary origins; unrelated policies remain unchanged. Function guard accepts only6 explicitly reviewed lifecycle deltas and retains all other hashes.

Tooling/inventory (3): scripts/migration-offline.mjs registers a new loopback test without changing network blocking; new scripts/migration-primary-fingerprints.mjs; tests/migration/fixtures/known-browser-calls.json replaces one relative Review/Impression call with one fixed two-operation direct call. Inventory stays11; no other new destination accepted.

Documentation (8): this document, new task4g1-primary-fingerprints.json, and additive API_CONTRACTS.md, CLINICAL_DATA_BOUNDARY.md, MIGRATION_ACCEPTANCE.md, BASELINE.md, TEST_RESULTS.md, test-results.json. No historical record removed.

Current checker: `node scripts/migration-primary-fingerprints.mjs`,279 protected paths,16 byte-preserved historical manifests,8 reviewed source/tooling/inventory paths. Historical4F checker intentionally reports exactly7 approved differences; the new checker itself is the eighth new protected path. Historical manifests/fixtures are unchanged. Frozen services/prompts/model/schema/SQL/pricing/Becqi/Learn/auth sources have no delta. No dependencies, migrations, generated artifacts or environment files included.

## M. Validation

Exact newly executed commands, counts, failures resolved, samples and browser evidence are additive in TEST_RESULTS.md and test-results.json.task4g1. Initial baseline was1239+4. Final two offline runs1351+4 each, no failures/skips/TODOs;628 backend;1092 migration (464 strict migration+628 loopback backend). Targeted transport70, source4 and listening/compiled39 pass. Root/backend TypeScript, independent build, copied compiled HTTP and existing isolated frontend build pass. Tests preserve network guards; no unexpected external request, unhandled rejection or dangling fixture work was reported. No secrets/live model/database traffic.

Isolated Next build uses synthetic config/fonts and existing pixel substitutes for unavailable binary branding; committed blob identities remain unchanged. This verifies source build, not production branding pixels. UI markup/styles are unchanged; original-asset and deployed-browser verification remain staging gates.

## N. Readiness

Ready for Task4G.2 development (model-pricing backfill migration); it was not begun. Production cutover is not approved by these offline results. Required gates: independent backend deployment/configuration, real Azure idle/deadline/latency validation, OAuth/browser session and CORS checks, live isolated dependency behavior, multi-connection operation identity/atomic persistence validation, forced-shutdown/accounting observation, endpoint retirement/stale-client policy, broader boundary review and Phase2 PHI controls.
