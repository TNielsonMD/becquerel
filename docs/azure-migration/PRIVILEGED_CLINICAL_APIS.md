# Task 4E.5 — Privileged clinical APIs

## Starting evidence and pre-implementation audit

Authoritative GitHub branch `codex/azure-migration-auth-boundary`, remote checkpoint `fba821640d1691c48aa25d1d703d6d532975e838`. Fresh source blobs verified against GitHub SHA. Binary branding/screenshots and historical test outputs remain unchanged in the Git index; the protected icon was recovered as an immutable Git object and verified against the current remote blob SHA. No earlier implementation source was reused. Initial fingerprint comparison: 255 paths, twelve historical manifests, sixteen approved Task 4E.4 deltas. Newly executed baseline: 853 tests plus four assertion scripts, zero failures/skips/TODOs.

| Legacy entry / source | Contract, permission and callers | Reads / mutations / audits / errors |
|---|---|---|
| `app/api/developer/database/route.ts:1`, `lib/developer-database/handler.ts:10` PATCH | Strict MutationSchema, developer required; mapping_* additionally requires mapping permission; cookie/same-origin; `DatabaseEditForm` | `mutateDatabase` handles ten actions: mapping_save/verify/remove, concept_edit/status, alias_add/remove, classification_edit/status/alias. Timestamp compare-and-set, existing confirmations, targeted rows. Catalog/taxonomy audit for status/classification changes; mapping timestamps/actors; not every action has an audit. Success `{ok:true}`, strict validation400, permission403, safe mutation400. |
| `app/api/developer/second-look/route.ts:53` GET | Developer only; SSR database second-look and corpus refresh | `loadSecondLookCorpus`: seven parallel sources (concepts, global utility, aliases, active-member count, taxonomy values/aliases, applicability), unchanged row projections/coverage/context statistics. Failure500. |
| same route POST | Strict conceptId UUID/contextScope1..500; developer; corpus purge preview | Related/merged concept IDs, scoped exposures, existing preview RPC per distinct source review; descending createdAt; missing concept/source404. Read only. Legacy raw Error messages can leak; new transport must sanitize provider internals. |
| same route DELETE | Strict reviewEventId UUID + literal PURGE; developer; explicit modal/checkbox | Existing service-role-only purge_second_look_review RPC: transaction deletes source observations and safe orphan candidates, recalculates utility. No actor parameter/tombstone; preserve this existing contract. Missing/already purged404. Accepted mutation may commit after timeout, never auto-retry. |
| same route PATCH | Strict status/edit/merge/alias and taxonomy_activate/deprecate/map/edit/alias unions; developer | Existing targeted concept/alias/applicability/taxonomy changes and existing audit writes. Merge, edit+replace applicability and audit are separate operations; partial durability possible. Taxonomy map existing RPC. No schema/algorithm redesign. |
| `app/api/radiopaedia-mappings/route.ts:1` PATCH | Strict verify/reject/edit, mapping permission independently required; Learn reading controls | Targeted mapping update; normalized Radiopaedia URL; candidate/human_corrected, actor/timestamp resets. `{mapping:{id,radiopaedia_url,status}}`; permission403; mutation400. No separate audit table write in this route. |
| `app/developer/database/[section]/page.tsx:1`, `components/DeveloperDatabase.tsx:1` | Cookie-authenticated developer page; layout also checks access | SSR invokes loadDatabase/readRecords/buildCatalog; corpus loader for second-look; async presentation articleDetail/topicDetail reads full abstract/prose. All move behind browser-direct reads. Eight sections: overview,second-look,concepts,radiopaedia,radiographics,classifications,learn,references. |
| `lib/developer-database/repository.ts:1` | Privileged readRecords | Abstract IDs then eleven registries, pages500, per-source cap100000 with safe failure rather than truncation. UI page size25; assembly requires complete bounded relationships. Avoid repeating whole catalog per filter/page; request-local details separately. |
| `app/developer/layout.tsx:1` | Cookie auth, redirects login/access-denied/auth-error; missing developer notFound | Safe shell/sidebar/profile display only; preserve. Database index/developer root and old second-look page redirect to canonical existing URLs. |

### Authorization matrix

All standalone requests verify explicit bearer with getUser and fresh active membership. Developer reads/nonmapping/corpus/purge require canManageSecondLookCatalog. Developer mapping mutations require BOTH flags. Learn mapping PATCH requires only canManageRadiopaedia. Mapping-only users never receive catalog/corpus access. Auth/session state is not cached across requests; no client actor/role is trusted. CORS is not authorization.

### Remaining developer SSR (Task 4E.6 gate)

`app/developer/members/page.tsx` loads allowed-user administration AND loadMemberAnalytics. The latter reads profiles/preferences, requests/usage, interactions.topic_key/exposure_id, user-linked Second Look study/modality/body/context tags and feedback, saved topic titles and concept names, plus Auth admin account times (`lib/member-analytics/data.ts:1`). Member detail loads the same whole dataset before selecting a member (`members/[memberId]/page.tsx`). These are sensitive clinical-derived/user-linked projections, not safe nonclinical SSR; Task4E.6 must separate/migrate them.

Analytics/costs/system pages all call loadConsole/developer_console_snapshot (`lib/developer-console/data.ts:1`). Snapshot includes user-linked leader/member identities, review/usage/costs, study mix, Second Look concept names and feedback, Becqi context/session aggregates and failure metadata (`lib/developer-console/types.ts`). Even costs/system receive the complete mixed snapshot. Do not classify their safe-looking visible labels as a safe boundary. Task4E.6 must constrain projections or move retrieval. Deployment environment/commit labels, navigation and invite/member-access administration alone are nonclinical candidates, subject to final policy; current mixed pages cannot be accepted wholesale. `/api/developer/members` and model-pricing remain unchanged and deferred. Legacy privileged handlers remain available and need coordinated retirement after cutover; this task cannot establish the complete Vercel boundary.

## Implemented architecture and explicit contracts

```mermaid
flowchart TD
  B["Developer browser"] --> V["Vercel cookie-authorized shell"]
  B --> N["Independent Node privileged APIs"]
  N --> A["getUser and fresh active membership/permissions"]
  N --> C["Existing catalog assembly and mutation services"]
  N --> P["Existing service-role purge RPCs"]
```

Previously, the developer section server component retrieved the catalog/corpus and the async database presenter retrieved article/topic detail; forms and corpus used relative Vercel APIs. Now `page-access.ts` performs only the existing cookie/developer decision. The section page returns section/query metadata to `DeveloperClinicalWorkspace`; no catalog, abstract, topic prose, corpus rows or initial taxonomy enter RSC props. The layout retains safe navigation, profile display and all redirects/notFound behavior. Browser hydration initiates data retrieval; no proxy/server action/SSR backend relay exists.

| Independent endpoint | Methods | Strict input | Success projection / permission |
|---|---|---|---|
| `/api/developer/database/catalog` | GET | No query/body | `{catalog,canEditMappings}`; existing bounded readRecords/buildCatalog; developer |
| `/api/developer/database/article` | GET | Unique UUID `id`, no other query/body | `{article}` (legacy detail fields or null); developer |
| `/api/developer/database/topic` | GET | Unique stable `key` 2–120 chars, no other query/body | `{topic}` (existing strict canonical Learn schema or null); developer |
| `/api/developer/database` | PATCH | Existing strict MutationSchema, no query | Existing `{ok:true}` / safe form errors; developer, plus mapping permission for mapping_* |
| `/api/developer/second-look` | GET | No query/body | Unchanged `{rows,coverageTarget,taxonomy}`; developer |
| same | PATCH | Exact copied legacy strict action unions, no query | `{ok:true}`; same concept/taxonomy validations, actor and audits; developer |
| same | POST | `{conceptId:UUID,contextScope:string1..500}`, no query | `{previews}` descending creation time; read-only existing preview RPC; developer |
| same | DELETE | `{reviewEventId:UUID,confirmation:"PURGE"}`, no query | Existing `{ok:true,purge}`; developer; never automatically replayed |
| `/api/radiopaedia-mappings` | PATCH | Exact verify/reject/edit strict union, URL max500, no query | `{mapping:{id,radiopaedia_url,status}}`; mapping permission only |

`privileged-contracts.ts` is a fixed method/path map, not a generic URL/table dispatcher. Catalog GET does not accept source names/SQL/column selectors/owner IDs. Catalog assembly preserves complete relationships, original ordering and limits: abstract-ID scan followed by eleven parallel registry readers, pages500, per-reader cap100000 with failure instead of silent truncation. Client presentation remains 25 items per page. One owner-scoped in-memory catalog is reused across soft filter/page/section navigation; explicit successful mutations reload it. Article/topic detail is separately requested. Initial catalog size and synchronous assembly/JSON memory remain staging capacity considerations; this is no new distributed cache or unbounded registry scan.

The browser-safe presenter retains existing markup, filters, pagination and details; its former awaits receive separately loaded detail props. Search forms now use Next navigation with equivalent GET URLs, preserving back/forward and the layout-scoped dataset instead of hard reloading it on each search. Native links and canonical existing section URLs remain. The original async presenter is exercised from the starting commit in exact rendered-HTML comparisons for all seven non-corpus sections, including search/page/detail variants. Corpus filter/sort, edit drafts, context selectors, taxonomy drafts, merge confirmations, purge preview and explicit PURGE controls remain. The corpus currently has filter/sort rather than a separate pagination control; none was invented.

### Service reuse and frozen legacy entrypoints

Database PATCH directly reuses the existing `MutationSchema`, `isMappingMutation` and `mutateDatabase` unchanged. Retrieval reuses readRecords/buildCatalog, strict topic schema and existing loadSecondLookCorpus. Optional cancellation/default-free calls preserve legacy semantics. The permission functions and auth policy are unchanged.

The legacy Second Look route contains its mutation implementation inline. Because its cookie entrypoint must remain byte-for-byte unchanged, `corpus-operations.ts` relocates those existing handler bodies into a Next-independent adapter with verified identity/signal parameters; it does not import the cookie route. A regression compares every legacy schema and every database selection/update/insert/upsert/RPC expression against the starting source, alongside executable mutation/state parity across all action families. There is deliberately no second selection/ranking algorithm. Future business-policy changes must keep these frozen-entrypoint parity checks in mind until legacy retirement. The small article/topic retrieval adapters preserve the original projections and parsing without importing Next auth into Node.

### Failure contracts

Normal mutation validation/status/result bodies and business-rule behavior are retained. Standalone transport adds bounded-body/encoding/query errors, bearer failures and deadline/shutdown errors. Provider/SQL internals and arbitrary raw Error messages are sanitized; only explicitly recognized business messages are returned. These are intentional safety differences from the legacy corpus/mapping error paths.

Purge malformed confirmation/input is400; exact known missing/already-purged event is404. An unexpected purge RPC/provider failure is503 with an uncertain-result message, because the accepted transaction may have committed despite a lost acknowledgement. This intentionally differs from the legacy generic400. The browser locks that purge dialog until it is closed and a new preview is explicitly loaded. No retry timer, 503/504 replay, dual mutation or fallback exists. SQL/HTTP tests verify a commit whose acknowledgement is lost, with refresh performing only reads.

## Ownership, permissions and audit integrity

The dispatcher obtains a request-local `BearerAuthorizedUser` and passes only that server-verified actor ID. No supplied user/actor/role fields are accepted. The fresh allowed_users query still resolves active membership and both distinct permissions. No getClaims path or new authorization cache is introduced. Catalog/corpus/purge need developer permission; developer mapping writes need both; Learn mapping writes need only mapping permission. Tests cover missing/expired/invalid/duplicate credentials, inactive members, ordinary members, developer-only, mapping-only, dual privilege, independent revocation and concurrent actors.

Existing expectedUpdated compare-and-set, unique identities, canonical aliases and normalization remain. Existing audit table/action/change payloads and timestamps are preserved where the legacy operation records them. Mapping verify/reject actor IDs, timestamp resets, corrected URL/slug and source=human_corrected remain. The Learn mapping API is historically last-write-wins rather than expectedUpdated; that difference is preserved. Neither arbitrary SQL nor generic table administration is exposed.

Catalog concept_status and classification mutations can persist before a later audit failure. Corpus merges can partially remap aliases before concept/audit writes; edit can persist wording before applicability/audit failure; taxonomy status/edit/alias writes can precede audit. Some legacy actions (e.g. simple concept edits or mapping paths) have no separate audit row. These are verified existing limitations; no new transaction, audit table, RPC or migration was invented. Tests explicitly preserve a mutation followed by audit failure and return an error without claiming rollback. A separate database-hardening task can address this after migration review.

Purge itself remains the existing database transaction and service-role-only RPC. It atomically removes the specified review's observations and compatible feedback, recalculates contextual utility, and removes only safe orphan candidates. Curated concepts/taxonomy and their audit records are retained. There is no existing actor argument or purge tombstone, and none was added. A developer is authorized to maintain the corpus globally; purge is not restricted to their own review. Ordinary/anonymous DB roles cannot call the RPC, and application developer authorization remains mandatory despite service-role capability.

## Browser identity, state and cancellation

The typed transport uses existing NEXT_PUBLIC_BECQUEREL_API_ORIGIN validation and browser Supabase getSession. It sends explicit access-token bearer, credentials omit, no-store and redirect rejection to fixed routes only. Tokens are neither logged nor stored by this code. Session identity is checked before transmission and after response parsing. Unknown/missing origin fails closed. There is no relative endpoint fallback.

A scoped provider holds only the current owner/catalog and active controllers, never credentials or an authorization decision. Sign-out/account change clears retained data and aborts requests. A permission/session rejection clears the scope. New-owner rendering keys include owner as well as section/query, preventing one render of the previous owner's data. Older catalog refreshes cannot replace a newer generation. All requests remain independently authorized on the server; a cached presentation flag cannot grant a privilege. Existing browser session/OAuth behavior is unchanged.

Failed forms retain their inputs. Synchronous submission gates prevent duplicate saves/purges before React rerenders. Uncertain catalog mutations require explicit data verification before another form submission. Corpus preview and refresh generation guards prevent stale concepts/reads from overwriting newer state; component cleanup aborts its requests. Ordinary navigation does not automatically replay mutations. Reading controls retain the original verify/edit/reject behavior and add a safe failure message rather than leaking a rejected Promise.

The owner-scoped dataset cache is presentation data only; it is not a realtime revocation subscription. Permission revocation is authoritative on the next backend request; realtime deletion of already downloaded data after an out-of-band database change is not claimed. Auth-state changes and encountered authorization denials clear it. No new localStorage/sessionStorage persistence exists.

## HTTP, CORS and resource budgets

`BECQUEREL_DEVELOPER_ALLOWED_ORIGINS` is a separate exact-origin allowlist using existing origin validation (HTTPS, or loopback HTTP for development; no wildcard/userinfo/path). It must include the frontend serving Learn mapping controls as well as developer pages. Existing Learn/resource/supporting allowlists and Review/Impression behavior remain unchanged.

Methods are route-specific: catalog/details GET; database/mapping PATCH; corpus GET/POST/PATCH/DELETE. OPTIONS permits only those methods and authorization/content-type headers, requires authorization in preflight, rejects duplicates/private-network preflights, and never authenticates or touches data. No credential cookies or Access-Control-Allow-Credentials are used. Vary is set; approved-origin errors, timeouts and stopped-admission503 retain CORS. Missing Origin permits ordinary authenticated server clients; it grants no permission.

The existing authentication phase remains10s. Privileged operation deadline defaults30s, configurable through createApplication developerDeadlineMs as a safe integer1..60000. This workload performs database reads/mutations, not model generation; Learn's180s budget is not reused. Browser wait is45s, allowing auth+operation+margin. JSON mutation bodies are limited32KiB; compressed/invalid/oversized bodies are rejected. GET query/header limits and strict parameters prevent arbitrary selectors. Existing128 admitted-work ceiling and15s default shutdown grace remain.

Request-specific AbortSignal reaches existing Supabase transport and checkpoints between reads/pages and dependent mutation stages. Parallel catalog readers and preview siblings are settled before pipeline release; corpus query siblings likewise remain observed. Already accepted database mutations can still finish after cancellation, and shared SDK retry/backoff may not interrupt immediately. Work stays tracked until settlement or existing forced shutdown; no rollback is implied. No new model invocation, pricing change or usage-accounting operation is introduced by these APIs.

## Privacy and deployment gates

No catalog bodies, user objects, raw SQL/provider errors, tokens, purge contents or educational prose are logged. Identifiers/filter terms still appear in existing developer URLs handled by Vercel; these can be clinical-derived or user-entered and are not certified PHI-free. The new content responses are browser-direct, but legacy endpoints, mixed developer analytics/cost/system/member SSR, Becqi and other not-yet-cut-over frontend calls remain. No complete Vercel clinical boundary or HIPAA compliance is claimed. PHI detection/removal and server enforcement remain a separate phase.

No new dependency, schema migration, signing key or production secret was introduced. Backend routes/configuration must be staged before the frontend cutover. Validate exact production origins, CSP/connect-src, actual Supabase/PostgREST behavior, real multi-connection PostgreSQL purge concurrency, large-catalog size/latency and all privileged workflows with isolated staging identities. Legacy APIs stay unchanged until separately coordinated retirement. After clinical cutover rollback must remain Azure-only or fail closed; never restore Vercel clinical processing as a fallback.


## Task 4E.5 — Newly executed privileged migration validation

Starting checkpoint `fba821640d1691c48aa25d1d703d6d532975e838`, Node v24.21.0. Historical results above are unchanged.

| Command | Passed | Fail / skip / TODO | Exit |
|---|---:|---:|---:|
| Targeted privileged backend, loopback preload + tsx --test | 138 | 0 / 0 / 0 | 0 |
| Targeted browser/SSR/presentation/purge, offline preload + tsx --test | 60 | 0 / 0 / 0 | 0 |
| `npm run test:backend` | 486 | 0 / 0 / 0 | 0 |
| `npm run test:migration` | 793 (307 strict + 486 backend) | 0 / 0 / 0 | 0 |
| `npm run test:offline`, run1 | 1052 + four scripts | 0 / 0 / 0 | 0 |
| `npm run test:offline`, run2 | 1052 + four scripts | 0 / 0 / 0 | 0 |
| `npm run typecheck -- --incremental false` | Pass | — | 0 |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json` | Pass | — | 0 |
| `npm run backend:build` | Pass | — | 0 |
| `node scripts/migration-frontend-build.mjs` | Pass | — | 0 |
| `node scripts/migration-privileged-fingerprints.mjs` | 265 paths / 13 historical manifests / 22 deltas | — | 0 |
| `git diff --check` | Pass | — | 0 |

Exact targeted commands: `node --conditions=react-server --import ./tests/migration/backend/loopback-preload.mjs --import tsx --test tests/migration/privileged-backend.test.ts` and `node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx --test tests/migration/privileged-browser.test.ts tests/migration/privileged-ssr.test.ts tests/migration/privileged-presentation.test.ts tests/migration/privileged-purge.test.ts`. Suite commands/counts/diagnostics are preserved in `test-results.json.task4e5`. The test total increased199 from the newly executed853 baseline; totals overlap between targeted/migration/backend commands and must not be added together.

New evidence includes all8 synthetic account classes, all10 database and12 corpus action variants, mapping parity, actual listening CORS/auth/body/timeout/disconnect/shutdown, actual historical purge SQL with rollback/retention/role restrictions/lost acknowledgement, an HTTP-to-SQL purge test and two copied-distribution compiled modes. Twenty-one exact real React legacy/current HTML comparisons protect seven database sections and query/detail states. The two intentionally changed Learn mapping functions have explicit reviewed hashes; the other41 original function hashes and historical fixture remain unchanged.

Actual isolated browser testing succeeded: navigation/search, successful catalog save/refresh, failed save retaining input, corpus edit, article detail, Learn mapping verification, sign-out clearing and account switching. Displayed network evidence recorded24 backend requests/preflights, zero frontend API calls and zero unexpected dependency requests. Browser/provider/auth are synthetic fixtures; deployed browser/OAuth/Supabase/CSP and full destructive UI workflows remain staging gates. The temporary listener and tab were closed.

Initial full validation found two obsolete source-level assertions tied to the old SSR/corpus implementation, corrected without weakening authorization/algorithm checks. Earlier fixture issues involved OR/in parsing, timestamp/JSON normalization, valid operation-ID length, SSR image stubs, CommonJS async entry, copied server-only marker and test-only TypeScript fields. An execution transport disconnection interrupted work; uncommitted files were preserved, access restored and validation resumed. No test was skipped, no network safeguard disabled and no timeout increased to hide a failure. Both final offline runs exited normally without unexpected outbound attempts, unhandled rejections or dangling-work failures.

The Next build is the existing isolated production source build with synthetic public config/fonts and branding placeholders. Real multi-connection PostgreSQL concurrency, large-catalog capacity, actual provider/Supabase behavior, production CORS/CSP and Phase2 PHI controls remain gates. No production service, migration, deployment or main merge occurred.
