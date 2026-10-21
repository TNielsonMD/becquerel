# Task 4E.3 — Saved resources and Profile Library boundary

## Starting checkpoint and scope

Repository `TNielsonMD/becquerel`, branch `codex/azure-migration-auth-boundary`, starting remote commit `254d216e0ceb4b7dc32b0d6783abd44a043b4739` (Task 4E.2). Fresh source was retrieved from GitHub; no previous uncommitted implementation was recovered. Existing installed dependency versions were reused without installation or lockfile changes. Initial additive comparison passed 243 paths and ten historical manifests. Initial offline baseline: **661 passing tests plus four assertion scripts**, no failures, skips or TODOs.

This task moves saved-resource transport and rendering hydration, not clinical generation, authentication policy, database schemas or deployment. Existing Next saved-resource routes remain byte-for-byte unchanged for older clients. They remain a legacy Vercel processing path until separately retired. The application as a whole is **not** yet a clean clinical-data boundary.

## Before and after

Previously, Profile SSR fetched full saved topic prose and saved article metadata/catalog joins; Revisions SSR fetched saved identifiers. Learn, Becqi and Profile removals used relative Vercel routes. Becqi accepted a dynamic endpoint string and merged partial saved-key reads without surfacing failure.

```mermaid
flowchart TD
  P["Profile and Revisions SSR"] --> V["Vercel saved queries"]
  B["Browser save controls"] --> N["Next saved-resource APIs"]
  V --> D["Supabase"]
  N --> D
```

```mermaid
flowchart TD
  S["Vercel account shell"] --> B["Browser: identity and preferences"]
  B --> T["Typed bearer transport"]
  T --> A["Independent Node resource routes"]
  A --> M["Fresh membership authorization"]
  M --> D["Owner-scoped Supabase queries"]
  A --> C["Canonical topic or catalog lookup"]
  A --> P["Fixed PubMed PMID resolver"]
```

Profile SSR still authenticates via cookies and returns safe account/preferences props. It no longer queries or serializes saved resources. Revisions SSR no longer queries or serializes saved identifiers. These are executed SSR assertions, not only source searches. Existing login/access-denied/auth-error redirects remain.

## Route contracts and dependencies

| Path | Methods | Response / mutations |
|---|---|---|
| `/api/saved-topics` | GET | Existing `{topicKeys, topics}` contract; owner-scoped topic key/title/description/icon/saved_at projection |
| `/api/saved-topics` | POST / DELETE | Existing bounded strict Learn input or canonical Becqi identifier; normalized `(user_id, topic_key)` upsert or scoped delete; `{ok:true}` |
| `/api/saved-articles` | GET | Existing `{articleKeys}` contract, `source_type:source_id` identifiers |
| `/api/saved-articles` | POST / DELETE | Existing source-specific metadata policy, unique `(user_id,source_type,source_id)` upsert or scoped delete; `{ok:true}` |
| `/api/library` | GET | `{topics, articles}` full rows with existing RadioGraphics relationship, saved_at/created_at descending |

`lib/library/saved-resources.ts` reproduces the frozen legacy contracts in a server-only adapter. It reuses existing normalization, canonical lookup, `saveCatalogArticle` and PubMed resolver. The unchanged legacy routes remain the executable parity oracle; tests compare actual handlers and Node responses/database effects. They normalize only generated row IDs and `updated_at`, not educational content or ownership.

All identities come from `requireBearerAuthorizedUser(...).authUser.id`; browser IDs are stale-response guards only. Existing `getUser(token)`, fresh active membership, profile/preferences and independent permissions are unchanged. No anonymous/cookie fallback, caller-selected owner or service-role-as-identity behavior exists.

### Source-specific preservation

- Learn topics retain bounded title, description, nullable icon, normalization, `source=learn`, and existing updated_at behavior. Topic prose remains permitted by the legacy contract; this is not a PHI scrubber.
- Becqi topic saves accept only topicKey and `source=becqi`, load an existing canonical record without generation, and use the same title/first imaging pearl/board pearl/default description (600-character cap).
- RadioGraphics saves resolve the catalog ID and persist a catalog relation, never caller-authored title/summary. The helper and global catalog are unchanged.
- Paper saves accept only sourceType/sourceId. A numeric PMID (1–9 digits) controls a fixed NCBI esummary URL; title, DOI, journal, year and PubMed URL come from that response. The existing four-second resolver budget remains, now combined with an optional request AbortSignal. Calls without a signal retain legacy behavior.
- Radiopaedia and ACR retain existing bounded external metadata contracts; supplied URLs are stored under that contract, never fetched by the save handler. Mapping permissions/semantics and Learn reading selection are untouched.

**Explicit stricter Node envelope:** the legacy RadioGraphics handler projects only sourceType/sourceId and ignores arbitrary extra fields. The new handler accepts the existing optional bounded metadata fields but rejects unknown identity/role/report fields. Both ignore caller catalog prose. Legitimate existing UI payloads retain parity; unknown-field rejection is a deliberate new-boundary security restriction, not a claim that legacy rejection was identical.

## Full Library behavior

The topic projection is `id,topic_key,title,description,icon_key,source,saved_at`, ordered `saved_at desc`. Articles retain all prior external fields including DOI/journal plus `radiographics_articles(id,title,generated_summary,publication_year,rsna_url)`, ordered `created_at desc`. Both queries filter the verified owner. The two reads run concurrently; failure of either yields a safe 500 and never a partial successful library. This is not a database snapshot transaction, matching the former two-query SSR design.

Profile retains source badges, full catalog summaries, summary disclosure, DOI/journal/year, article links, topic deep links, search and counts. Loading and errors do not render a false empty library/count. Retry reloads data without refreshing the application. Settings remains mounted independently, uses existing preferences behavior, and does not initiate Library retrieval while Settings is active.

## Browser state and lifecycle

`requestResource` maps typed collections to three fixed absolute paths under existing `NEXT_PUBLIC_BECQUEREL_API_ORIGIN`. It reuses the Learn origin validator (HTTPS, explicit loopback development exception, distinct frontend/backend origins, no credentials/path/query/hash). It attaches the existing access token, omits cookies, disables caching/redirect following, and verifies the current browser session owner before and after I/O. There is no relative fallback, proxy, server action, dual write or new browser token persistence.

`resourceController` is request-owner scoped; no module-global user data cache exists. The React provider shares key state between Learn/Becqi within one workspace. Library uses the full-row mode. It:

- distinguishes loading, ready-empty and error;
- observes both key reads before committing a complete state;
- rejects stale loads by epoch and aborts superseded reads;
- locks each resource synchronously to prevent rapid duplicate/opposite mutations;
- performs optimistic updates and restores only the failed resource in original ordering;
- preserves independent successful mutations during another rollback;
- defers refresh until all mutations settle;
- refreshes on focus and a payload-free same-window mutation event;
- clears content, keys and work on sign-out/account mismatch;
- prevents late aborted mutations from altering a subsequent operation's lock;
- aborts/unsubscribes on unmount with a microtask lease for React StrictMode probes.

There is no polling, localStorage/sessionStorage addition, queue or global state dependency. Cross-tab changes refresh on focus; no instantaneous distributed synchronization is claimed. Timeout/network errors may leave database completion uncertain; explicit retry is safe under existing unique upsert keys and deletes. The UI does not automatically retry mutations.

Becqi generation/stream parsing/paced reveal/history/context/clear-chat and transient conversation memory are unchanged. Its save helper now returns a typed collection, not an endpoint string. Save failures have a separate resource notice/retry; they do not set the chat error or resubmit the last question. Ordinary resource-state changes do not add a case key or remount Becqi.

## HTTP, CORS, cancellation and accounting

Only the three resource paths use new `resource-cors.ts`. Existing Learn CORS is unchanged. Configure exact origins in **`BECQUEREL_RESOURCE_ALLOWED_ORIGINS`**, comma-separated, at most sixteen, default empty (cross-origin denied). This is nonsecret configuration; no deployment environment was changed. No wildcard, suffix pattern, null origin, credentials, nonloopback HTTP, path or userinfo is accepted.

Auth-free OPTIONS allows only GET for Library or GET/POST/DELETE for saved collections and authorization/content-type headers; invalid methods/headers/private-network requests are rejected before authentication/data effects. Actual requests still require bearer membership. Absent Origin permits ordinary authorized server clients. Approved-origin error responses retain CORS; unrelated routes gain no CORS allowance. No credential cookies are permitted.

Mutating bodies use the existing bounded Node reader with **32 KiB** ceiling. GET bodies, query parameters, unsupported methods/encoding and unknown paths fail safely. Authentication keeps its existing ten-second phase budget. The resource phase defaults to **10,000 ms**, configurable through `ApplicationOptions.resourceDeadlineMs` within 1–60,000 safe-integer ms; it does not change Learn/Review/Impression deadlines. The dispatcher uses existing cancellation, tracking, overload and shutdown infrastructure. Timeout emits sanitized 504 `resource_timeout`; disconnected clients receive no new response write.

The admin client binds each database request to the request signal. Checkpoints prevent avoidable operations after cancellation, including catalog lookup followed by upsert and PMID resolution followed by upsert. Already accepted writes can commit after cancellation. They remain observed/tracked until settlement or forced process termination; cancellation does not undo a commit. The new tests explicitly demonstrate a late commit, unique retry, independent concurrent owner, and bounded forced shutdown.

CRUD performs no model invocation and produces no clinical usage/model-cost ledger entries. Existing authentication provisioning may still occur, as before. Existing model accounting, pricing and all clinical request handlers are unchanged.

## Validation and evidence

Final newly executed results are appended to `TEST_RESULTS.md` and `test-results.json` under Task 4E.3. They supersede neither Task 2 history nor prior migration evidence. Historical failed setup attempts are explained there.

Coverage includes real legacy/Node six-source GET/POST/DELETE parity, deduplication, cross-user deletes/reads, canonical/catalog and server-derived PMID metadata, bad input, missing authorization, invalid token, membership revocation, CORS/preflight, joined Library data/order query, whole-read failure, deadlines/disconnect, accepted late commit, bounded shutdown, compiled standalone HTTP, browser transport and state races, and executed SSR.

PGlite executes the unchanged historical saved-resource schema plus the saved-article paper extension. Actual uniqueness, catalog foreign-key relations, SQL join, owner filters and authenticated-role RLS are exercised. This is not a live Supabase/PostgREST or multi-connection PostgreSQL integration test. Full library route tests inspect exact PostgREST ordering and relationship projection; the SQL fixture independently tests the underlying relation/constraints.

Compiled tests copy the built distribution outside the repository and use the actual compiled backend, SDK and real ephemeral loopback sockets with synthetic transports. Existing health/auth/Impression/Review/Learn compiled coverage is preserved, with saved-resource compiled coverage added. Outbound isolation remains unchanged.

**Browser gate:** the manual test fixture starts and is reachable from the executor, but the connected browser reported `net::ERR_CONNECTION_REFUSED` for its loopback URL. The in-app browser is unavailable. No successful interactive DOM/visual validation or browser CORS enforcement is claimed. `tests/migration/frontend/browser-fixture.ts` includes Profile/Settings, Learn, Becqi synthetic resources, failure/recovery and network counters for repeatable future verification. Real browser search/removal/save rollback/account-switch/case-memory behavior remains an explicit integration gate.

The isolated Next webpack production build passes with synthetic public config/font responses and placeholder branding for unavailable large image blobs, as in the pre-existing build helper. It validates application source/type compatibility, not production imagery, a deployed frontend or an actual OAuth session.

## Source integrity and rollout

`task4e3-saved-resources-fingerprints.json` and `scripts/migration-saved-resources-fingerprints.mjs` protect **249 source paths**, preserve all **eleven** historical manifests byte-for-byte, and permit exactly **eighteen** reviewed source/tooling/inventory deltas. Six new production modules and ten modified production modules are listed in the final report. No prompts, models, schemas, SQL migrations, auth policy, pricing, accounting or clinical engines changed. The browser inventory moves from 26 to 20 fetch sites: seven relative saved-resource sites are replaced by one audited direct typed transport. Other relative clinical requests remain future work, not a waived boundary.

Deploy only after separate approval: backend with the resource routes and exact resource CORS origin first; verify isolated staging ownership, catalog/PMID availability, client-side CORS and retry/account transitions; then build the frontend with a validated independent backend origin. No database migration is required. Missing configuration fails closed rather than sending content to Vercel. Rollback the frontend to its previous release and retain unchanged legacy endpoints; this intentionally restores their prior Vercel behavior. No rollback/deployment was performed here.

Task 4E.4 may proceed as a separately authorized implementation task after review. It is not implemented. Production cutover still requires browser/staging gates, retirement of legacy pathways, the future PHI safeguards, and a complete audit of remaining clinical routes/SSR/analytics. This task does not establish HIPAA compliance.
