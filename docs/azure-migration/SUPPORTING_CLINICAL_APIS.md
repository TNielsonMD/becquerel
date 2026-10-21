# Task 4E.4 — Supporting clinical APIs

## Pre-implementation reference inventory

Starting remote checkpoint: `6dde012f918a8aa80f29eb33ca3e4333aa8f6d24`, branch `codex/azure-migration-auth-boundary`. Fresh GitHub source was downloaded and Git-blob verified. Initial accepted fingerprint check: 249 paths, eleven preserved historical manifests. Newly executed baseline: 716 passing offline tests plus four standalone assertion scripts, zero failures/skips/TODOs.

| Existing producer | Request / timing | Legacy handler and effects | Error / lifecycle |
|---|---|---|---|
| `components/BecquerelApp.tsx:319–343`, `voteSecondLook` / `sendSecondLookFeedback` | POST `/api/feedback`, `{exposureId,clientEventId,feedback}`; optimistic rating before fire-and-forget async request | `app/api/feedback/route.ts`, cookie member auth; strict UUID/rating schema; RPC `record_second_look_feedback(p_user_id,p_exposure_id,p_client_event_id,p_feedback_type)` | No keepalive, cancellation or explicit request deadline. Operational 400 `{ok:false,error:'Feedback was not recorded.'}`; success `{ok:true,persisted:true}`. Missing-config legacy branch returns persisted:false, but normal production auth already requires configuration. No model/accounting wrapper. |
| `lib/member-analytics/client.ts:2–3`, `trackInteraction` | POST `/api/analytics/events`; UUID once per invocation; optional exposure/topic; `keepalive:true`; return void | `app/api/analytics/events/route.ts`: cookie member auth; strict nine-action allowlist; owned-exposure SELECT; canonical-topic lookup for learn_open; `member_interactions` upsert on id, ignoreDuplicates | Best effort, caught network rejection; no retry queue or cancellation/deadline. Invalid exposure/topic 400 with existing error string; general failure 400 `{ok:false}`; success `{ok:true}`. No model usage ledger. |
| `components/LearnPane.tsx:30–48`, `submitSearch` | POST `/api/radiographics/search`, `{query}`; merge remote then local by URL; local topic matches | `app/api/radiographics/search/route.ts`: cookie member auth; strict trimmed 2–180 character query; `searchRadiographicsReading(query)` | Complete JSON `{results}`. Invalid input 400 `{results:[]}`; retrieval failures normally 200 empty fallback. Generation counter guards stale results, but old requests are not aborted. Local matches and retry guidance remain on network failure. |

All existing interaction producers (no new actions are authorized):

- `BecquerelApp`: edit_apply after accepted individual/all/confirmed edits; impression_apply after accepted/confirmed impression.
- `LearnPane.CaseLinkedTopics`: learn_open when expanding a topic, with topicKey.
- `SecondLookCard`: second_look_rating_edit with exposure ID when opening rating editing.
- `ReviewModeControl` (inside ReportEditor): mode_full/mode_impression only when changing modes.
- `lib/member-analytics/view.ts`: IntersectionObserver threshold 0.25, once per result object; `EditsCard` produces edits_view and `ImpressionCard` produces impression_view.
- impression_copy is accepted by the existing schema/helper but has no current producer found. Do not add instrumentation to fill that gap.

The feedback SQL (`20261003120000_second_look_phase1.sql:200–278`) checks exposure ownership before inserting a globally unique client_event_id. A duplicate event returns without updating utility/feedback. A new event atomically updates event history, user utility, and feedback compatibility row. Execute privilege is service_role only. `member_interactions.id` is a global UUID primary key (`20261004120000_member_analytics.sql:44–64`); conflict-ignore can suppress another owner's coincident UUID, but cannot transfer ownership. Neither contract is changed here.

Search reference: `lib/learn/suggestedReading.ts:60–71` checks enriched+embedded catalog count, then existing embedding/search, abstract SELECT and mapping into existing resource order. Empty catalog avoids embedding. `lib/radiographics/embedding.ts` uses configured text-embedding-3-small default, 1536 dimensions and SDK defaults (no custom request timeout/retries); `search.ts` uses search_radiographics_articles with normalized query concepts, unchanged limit and filters. Abstract retrieval errors yield null excerpts. The public search helper currently swallows retrieval exceptions; signal-aware lower-level embedding/RPC/abstract code already exists from Learn integration. No search trackRequest wrapper/ledger exists. Existing SDK retry sleeps may be non-cooperative after abort.

Other Vercel pathways remain: legacy handlers, Review/Impression frontend requests, Becqi generation/streaming, mapping mutations, developer APIs/dashboards/SSR and preferences/account endpoints. This task must not certify a complete data boundary or PHI scrubbing.

## Selected implementation boundaries

The independent dispatcher adds only feedback, interaction ingestion and literature search. Each uses bearer getUser and unchanged fresh membership policy. POST-only CORS reuses the existing POST implementation with a separate `BECQUEREL_SUPPORT_ALLOWED_ORIGINS` exact-origin allowlist; Learn and resource lists are not expanded.

Default post-auth deadlines: feedback 10 s, interaction ingestion 10 s, search 60 s. Safe integer configuration ranges are 1–60,000 ms for feedback/interaction and 1–180,000 ms for search. Authentication retains its separate 10 s budget. Search includes one embedding and catalog/abstract queries; no repository Learn-search latency distribution exists. Sixty seconds is a bounded interactive staging policy, not a measured optimum; SDK theoretical retries are not used as HTTP budgets. Socket idle time for these requests is set beyond their operation deadline and restored on completion. Bodies: 4 KiB feedback/interaction and 2 KiB search, using the existing bounded reader.

Search receives an optional third AbortSignal parameter without changing legacy call signatures/defaults, model, dimensions, query construction, ranking or output. Ordinary internal retrieval errors still return an empty set; aborted operations propagate rather than masquerading as no matches. Actual embedding usage remains outside the model-usage ledger, matching the legacy search path; no charges or tracking category are invented.

Feedback uses only the existing RPC. The Node adapter fails closed (503) when required persistence configuration is missing. The legacy isolated missing-config `{ok:true,persisted:false}` branch is tested as a deliberate difference, not enabled in a deployed backend. Other operational failures retain legacy 400 contracts; bounded body/encoding/deadline failures use backend transport statuses.

Browser code uses one fixed-operation supporting transport and the existing origin validator/browser Supabase client. Each operation binds to the current server-resolved workspace owner, checks session identity before/after, uses bearer/cookie omission/no-store/redirect rejection and observes cancellation. Analytics remains void, best effort and keepalive once fetch starts; async session lookup and cross-origin preflight cannot guarantee page-unload delivery. No beacon/token URL/storage/queue fallback is introduced. Existing producers are bound via a small React owner context, not a credential cache or new account state system.

Feedback stays optimistic/nonblocking and never writes response state into Review. A transient per-case sender serializes explicit rating changes per exposure, coalesces pending same-vote clicks and reuses the UUID after a failed/uncertain attempt. New explicit ratings have new IDs. Context disposal aborts obsolete waiting; already accepted database work may still commit and remains backend-tracked. Search preserves remote/local URL merge and local failure matches with abort/generation guards and clears results on account invalidation.

### Feedback ordering limitation after uncertain completion

The browser serializes normal rating requests and never lets an older response replace newer optimistic UI state. An HTTP failure/deadline cannot establish that an already accepted transaction has settled. If a prior RPC commits after a later distinct rating, the unchanged database RPC may make durable utility state follow commit/update order rather than the user's click order. No new timestamp/version schema or reconciliation API is introduced here. Same-event retries are deduplicated; immediate session/intent ordering under uncertain multi-transaction outcomes remains a staging/reconciliation limitation, not a claimed guarantee. Global UUID collisions can also suppress a distinct owner's feedback or interaction event without transferring ownership or disclosing another owner's records; historical SQL is deliberately preserved.

## Previous and new request topology

```mermaid
flowchart TD
  B["Browser: feedback, events, search"] --> V["Vercel supporting APIs"]
  V --> A["Supabase cookie authentication"]
  V --> D["Supabase RPCs and tables"]
  V --> E["Existing embedding provider"]
  E --> C["Existing RadioGraphics retrieval"]
```

```mermaid
flowchart TD
  B["Browser fixed-operation transport"] --> N["Independent Node supporting APIs"]
  N --> A["Supabase getUser and fresh membership"]
  N --> D["Owned feedback RPC and event table"]
  N --> S["Existing RadioGraphics search service"]
  S --> E["Unchanged embedding and catalog retrieval"]
```

No browser request to these three operations passes through Vercel. Their legacy Next handlers remain available for older releases and are not deleted/modified. No new SSR query, proxy, rewrite, fallback, server action or dual write exists.

## Exact production deltas

| File | Authorized change |
|---|---|
| `backend/src/app.ts` | Classify three supporting operations; separate exact-origin allowlist; POST policy; per-operation deadlines; existing auth/work/cancellation/shutdown composition |
| `backend/src/routes/supporting.ts` (new) | Bounded parse, existing RPC/interaction checks and unchanged search service; safe legacy/transport responses |
| `lib/supporting/contracts.ts` (new) | Strict copies of existing HTTP schemas, exact nine actions and fixed supporting path mapping |
| `lib/supporting/browser-transport.ts` (new) | Shared bearer-only direct POST, session/owner guards, cancellation, safe errors and validated JSON |
| `lib/supporting/feedback-state.ts` (new) | Per-case stable event IDs, coalescing/serialization, observed failures and cleanup; no clinical state changes |
| `lib/supporting/search-state.ts` (new) | Abort/stale-generation protection, unchanged remote/local URL merge and failure-local fallback |
| `lib/supporting/browser-hooks.tsx` (new) | Existing workspace-owner binding and small React lifecycle adapters; no credential/session cache |
| `components/BecquerelApp.tsx` | Supporting owner provider, bound existing interaction calls, optimistic feedback sender; clinical functions unchanged |
| `components/LearnPane.tsx` | Direct search state/transport, query bounds/abort/owner cleanup and bound learn_open calls; reading UI/saves unchanged |
| `components/ReviewModeControl.tsx` | Bind existing mode events to the workspace owner; markup and timing unchanged |
| `components/SecondLookCard.tsx` | Bind existing rating-edit event to workspace owner; clinical suggestions and markup unchanged |
| `lib/member-analytics/client.ts` | Same void action helper with optional expected owner, UUID once, best-effort direct bearer POST and keepalive |
| `lib/member-analytics/view.ts` | Bind existing viewport events to owner, preserving threshold/content timing; owner changes reset observer correctly |
| `lib/learn/suggestedReading.ts` | Optional third search AbortSignal and checkpoints only; normal retrieval fallback and all other functions unchanged |

All current interaction producers obtain their existing owner through the workspace context. A direct helper call without an expected owner fails closed rather than attributing a past action to whatever account an asynchronous session lookup later returns. No new producer/action was added; impression_copy remains allowed but unused as before.

The new source checker is `scripts/migration-supporting-fingerprints.mjs`, with `task4e4-supporting-fingerprints.json`: **255 protected paths**, **twelve historical manifests** unchanged, **sixteen explicit deltas** (fourteen production paths plus runner/inventory). No old manifest was regenerated. The browser inventory is now 18 sites: three relative supporting calls removed and one fixed direct transport added. All unrelated request expressions/fingerprints remain unchanged.

`tests/migration/fixtures/supporting-frozen-functions.json` records hashes from the starting GitHub commit for 43 unchanged functions, including clinical Review/application/reset/save helpers, Learn generation/readings and article renderers. Only the two existing UI event-owner binding lines are removed for their comparison. The intentionally migrated submitSearch/feedback functions are protected by executable transport/state/parity tests instead. Whole-file guards continue protecting auth, prompts/models/schemas, SQL, saved resources and clinical backend routes.

## Request lifecycle and uncertainty

The default feedback/interaction browser budgets are 25 s, covering the existing 10 s auth plus 10 s operation phase with margin; search is 75 s, covering auth plus 60 s search with margin. These client waiting limits do not change provider SDK retry/timeout settings. Timer/listener cleanup runs on success and failure. The transport observes non-cooperative session/fetch completions while releasing the cancelled caller. Ordinary fetch abortion and SDK signals stop supported work; checkpoints stop subsequent database/embedding stages.

The backend keeps accepted work in its existing tracked set until actual settlement. Tests cover cancellation before any effect, during ownership/catalog lookup, embedding and abstract retrieval, disconnect, HTTP timeout, late mutation and forced shutdown. No global shutdown grace was extended. At grace expiry the existing server can force termination; a database transaction accepted before termination may have committed and must not be described as rolled back. OpenAI retry sleeps/non-cooperative external work may not end immediately when the request ends. Embedding calls can still be billable after abort; their existing absence from the member model-usage ledger is preserved, not presented as zero provider cost.

Feedback normal requests are ordered by the transient sender; HTTP uncertainty still prevents a strict durable click-order guarantee without database/protocol changes. Feedback/interaction UUID collisions retain the historical global-conflict suppression behavior. These are documented limitations, not hidden ownership transfers or a new schema redesign.

## Privacy and remaining pathways

Only exposure/event/rating, allowlisted action/resource identifiers, or a bounded POST search query are sent. Owner IDs, roles, report bodies, case context, narratives and arbitrary event metadata are rejected rather than added to ingestion. The server uses only verified identity with privileged clients; RLS bypass capability never establishes authorization.

Search is free text and can contain PHI. Neither length limits nor educational intent prove it is de-identified. This work introduces no query/body/provider/token logging, client analytics query field, URL query parameter, browser token storage or new persistence. Phase 2 PHI detection/removal/server enforcement remains outstanding.

Other clinical requests still reach Vercel, including Review/Impression frontend calls, Becqi generation/streaming, mapping management and developer APIs/dashboards/SSR. Some developer SSR/analytics can contain sensitive user-linked educational metadata. Existing legacy endpoints also remain active. Production logging, CSP/connect-src, telemetry and real browser sessions remain unverified. No HIPAA compliance or complete Azure-only clinical isolation is claimed.

## Compiled, browser and deployment gates

The compiled fixture runs the copied Node distribution outside the repository with real SDK calls intercepted by synthetic transports. It covers all three supporting routes, auth rejection, membership revocation, CORS, ownership, event deduplication, actual embedding request configuration, HTTP timeouts with late work, and draining shutdown. Existing health/auth/Review/Impression/Learn/saved-resource compiled checks remain intact. Test fixtures are not bundled into production.

The manual frontend fixture now supports these routes and counts accidental supporting calls at the frontend. One current-task connected-browser attempt returned `net::ERR_CONNECTION_REFUSED`; an executor HTTP request to the same fixture returned valid evidence with zero unexpected requests. The fixture was shut down. No successful interactive browser or browser-enforced CORS test is claimed, and no repeated inaccessible-listener attempts were made. Deterministic browser transport/state, React/source guards, real listening HTTP and compiled-runtime tests remain the executed evidence. Actual search rendering, click/retry/scroll/case preservation and cross-origin behavior require staging/browser verification before deployment.

The isolated Next production source build uses the existing synthetic public config/font responses and placeholders for unavailable large branding assets. It is a source/type/build check, not production image/OAuth/browser or deployed-CSP validation.

Before a separately approved cutover: deploy the backend routes first, configure exact `BECQUEREL_SUPPORT_ALLOWED_ORIGINS` alongside existing family allowlists, validate real isolated Supabase/provider behavior and the controlled API origin, then build the frontend with the existing public backend origin. No database migration, signing-key change, Azure resource or new dependency is required. No such configuration/deployment was performed.

After declaring the clinical boundary, rollback must stay Azure-only: use a previously validated Azure backend/frontend combination, or fail closed. Do not restore a frontend/relative API fallback that sends these payloads through Vercel. This post-cutover requirement supersedes the historical pre-cutover legacy-frontend rollback discussion in Task 4E.3. Legacy routes/credentials should be retired only in a separately coordinated cutover task.

Task 4E.5 (developer/privileged APIs) can be planned after review of this component. It is not implemented here. Deployment readiness still depends on real browser/staging validation, outstanding PHI safeguards and the remaining clinical-boundary migration.


## Task 4E.4 — Newly executed final validation

Starting checkpoint `6dde012f918a8aa80f29eb33ca3e4333aa8f6d24`; Node v24.21.0. Historical results above are preserved.

| Command | Passed | Fail / skip / TODO | Exit |
|---|---:|---:|---:|
| Targeted supporting backend (loopback-preload, tsx --test supporting-backend.test.ts) | 91 | 0 / 0 / 0 | 0 |
| Targeted supporting browser/source/unconfigured (offline-preload, tsx --test) | 45 | 0 / 0 / 0 | 0 |
| `npm run test:backend` | 348 | 0 / 0 / 0 | 0 |
| `npm run test:migration` | 594 (246 strict + 348 backend) | 0 / 0 / 0 | 0 |
| `npm run test:offline`, run 1 | 853 + four scripts | 0 / 0 / 0 | 0 |
| `npm run test:offline`, run 2 | 853 + four scripts | 0 / 0 / 0 | 0 |
| `npm run typecheck -- --incremental false` | Static check | — | 0 |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json` | Static check | — | 0 |
| `npm run backend:build` | Compiled build | — | 0 |
| `node scripts/migration-frontend-build.mjs` | Isolated Next production source build | — | 0 |
| `node scripts/migration-supporting-fingerprints.mjs` | 255 paths; 12 preserved manifests; 16 deltas | — | 0 |
| `git diff --check` | Whitespace check | — | 0 |

The targeted commands use `node --conditions=react-server --import ./tests/migration/backend/loopback-preload.mjs --import tsx --test tests/migration/supporting-backend.test.ts` and `node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test tests/migration/supporting-browser.test.ts tests/migration/supporting-source.test.ts tests/migration/supporting-unconfigured.test.ts`. Complete suite commands and diagnostics are recorded in `test-results.json.task4e4`. All final processes exited normally; no unexpected external request, unhandled rejection or dangling-work failure was observed. Network blocking remains active.

Copied-distribution compiled HTTP tests exercise normal feedback/events/search, feedback/search deadlines with late settlement, and shutdown with pending work; existing compiled health/auth/Review/Impression/Learn/saved-resource fixtures remain green. Isolated SQL tests execute the historical migrations and actual feedback function, including utility rollback, owned exposure checks, duplicates, collisions and commit-with-lost-ack retry. Multi-connection PostgreSQL remains staging validation.

Initial validation issues were corrected without skips: platform AbortError text; a raw-socket test cleanup barrier; frozen-function selection; obsolete feedback 404 expectation; and a test-only TypeScript union narrowing. Final release suites were run after the last three shutdown/CORS checks were added.

One connected-browser attempt could not reach executor loopback (ERR_CONNECTION_REFUSED); executor HTTP evidence succeeded. No visual/browser-CORS success is claimed. The Next source build uses synthetic configuration/font responses and branding placeholders. Actual browser flows, deployed CSP, Supabase/provider integration, concurrency and privacy safeguards remain staging gates.

## Synthetic performance observation

20 warm samples per operation; actual local HTTP with injected identity and synthetic dependency transports. These are execution/overhead observations, not external latency or improvement claims. Production additionally uses remote getUser. No raw queries, identities or credentials are recorded.

| Operation | P50 ms | P90 ms | P95 ms | First request ms | Warm DB HTTP calls | Embeddings |
|---|---:|---:|---:|---:|---:|---:|
| feedback | 0.504 | 0.639 | 0.652 | 3.416 | 4 | 0 |
| interaction | 0.499 | 0.532 | 0.554 | 0.504 | 4 | 0 |
| search | 0.690 | 0.722 | 0.726 | 0.951 | 6 | 1 |

Only the first feedback request performs first-use profile provisioning; the later endpoint first requests are not cold-auth benchmarks. Real Supabase, embedding-provider and Azure performance are unmeasured. No additional per-item loop or model inference is introduced.
