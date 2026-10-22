# Task 4G.2 — local completion engineering report

Date: 2026-10-21 (America/Chicago). This record supersedes the blocked completion status of the earlier resumption report; historical failed runs remain preserved.

## A. Executive summary

Task 4G.2 implementation and local acceptance are complete. The new client sends pricing directly to the independent backend. The legacy Vercel adapter remains compatible. No production deployment, main merge, production patient access, SQL migration or Task 4G.3 work occurred. Local synthetic validation is not Azure staging approval.

## B. Local environment

macOS Darwin 25.5.0, arm64; Node v24.21.0; npm 11.19.0. The standalone build requires Node >=24 <25. Installed Next 16.3.7, React 19.3.0, Supabase JS 2.117.2 and TypeScript 5.9.3 match the lockfile; existing dependencies were reused without installation or lockfile changes. Local Next guides for client components and Playwright were read.

The top-level `Initial Repo` checkout is on main with unrelated uncommitted work. It was preserved. All task changes are in the existing clean `Initial Repo/task4g2-resume` checkout on `codex/azure-migration-auth-boundary`.

The requested minimal listener check initially failed with `listen EPERM: operation not permitted 127.0.0.1` inside the execution sandbox. The same check outside the sandbox printed `Local listeners work`. HTTP/Chrome acceptance ran with that execution permission, retaining the repository's network-blocking preloads. Git DNS likewise required execution outside the sandbox. No firewall, security guard or production network policy was changed.

Chrome 156.0.8078.48 and the desktop's bundled Playwright Core 1.62.1 provide rendered UI acceptance. Set `BECQUEREL_BROWSER_TEST_MODULE` to an installed Playwright Core module (or install it in the development environment). The runner also permits `BECQUEREL_TEST_CHROME` for an explicit Chrome executable. Missing browser tooling fails tests; tests are never silently skipped.

## C. Git recovery

Last validated checkpoint: `29e8482e176a0c9143f0e9b034218c2a8b2601ea`. Initial pricing WIP: `b4353f93347e49f40849748bdc99639aa660bf67`. The formerly unpushed `96ea08d838519c8267ae86ff2d718322ae0cd98e` exists locally. Its tree is `ab6f4e072e3fe3679db28448d65775fabae1dde0`, exactly matching the actual local and freshly fetched remote starting head `2ae52105ec2f7df0b28579f81668a93072419076`. Nothing needed cherry-picking or resetting. GitHub had already durably received the recovered tree under that newer commit.

## D. Architecture

Old client: browser → Vercel cookie-authenticated `/api/developer/model-pricing` → Supabase. New client: browser → `NEXT_PUBLIC_BECQUEREL_API_ORIGIN/api/developer/model-pricing` with bearer → independent backend → Supabase. The adapters share the extracted pricing service; no Vercel rewrite, fallback, server action or proxy is involved in the new client. The legacy route retains the prior success and safe error contracts for deployed clients.

## E. File inventory

Production implementation inherited and reviewed: legacy pricing adapter; `backend/src/app.ts` and `backend/src/routes/privileged.ts`; `ModelPricingForm`, `MemberAnalyticsList`, `DeveloperAnalyticsWorkspace`; privileged contracts/transport; model-pricing contract/service. Cost mathematics, bearer policy, clinical prompts, model settings and SQL remain unchanged.

Validation additions: SQL-backed pricing harness/database tests, transport/session tests, actual pricing HTTP tests, copied-production `compiled-pricing-fixture.cjs`, real React browser entry/auth fixtures and `pricing-ui.test.ts`. Existing analytics parity/SSR tests and destination guard remain active.

Local completion tooling: raw HTTP test helper handles a destroyed socket and accepts a reset only after an exactly complete Content-Length response; disconnect tests wait for the server to observe closure. The isolated frontend build uses a file URL for its network-guard preload, supporting spaces in the checkout path. The offline runner forwards only two explicit browser-tool configuration variables in addition to its existing environment allowlist.

Documentation: focused migration/operator guide, API contracts, clinical boundary, acceptance, baseline, test results, additive pricing fingerprint manifest and this report. Earlier reports/results remain historical evidence.

## F. Pricing contract

The exact strict Zod contract requires `model`, `effectiveFrom`, `input`, `cachedInput`, `output`, `backfill`; unknown keys fail. Model names use the original 1–120-character alphanumeric-first regex, with dot/underscore/colon/hyphen thereafter. Datetimes retain Zod UTC datetime acceptance. Rates are finite numbers from zero through 1,000,000 USD per million. Backfill is boolean. The UI retains midnight-UTC serialization. Inserts never upsert existing model/effective-date versions; actual SQL uniqueness is tested.

## G. Backfill parity

The unchanged `estimateCost()` computes `((input_tokens-cached_input_tokens)*input_rate + cached_input_tokens*cached_rate + output_tokens*output_rate)/1_000_000`. Missing token values and cached tokens exceeding input remain unknown; no guessed cost or rounding is introduced. Zero is a known cost.

The request timestamp belongs to the parent API request. The interval includes the new effective timestamp and excludes the next later version. The service collects all model-wide unpriced rows in stable ID order, in 500-row pages, before updating. Tests cover 1,001 rows across three pages, boundaries and existing-cost immutability. With backfill disabled only the version insert runs.

Success remains `{ok:true,updated:number}`. As in the legacy handler, `updated` counts acknowledged conditional UPDATE statements, including a statement affecting zero rows after a concurrent writer wins. It is not an authoritative affected-row count. Immutable original-handler comparisons establish response, query-sequence and persisted-cost parity.

## H. Mutation integrity

There is no transaction spanning the operation. Version insertion and each usage update commit separately. Every usage update requires `estimated_cost_usd IS NULL`; already priced rows retain both cost and pricing linkage. Concurrent conditional writes and competing version inserts are tested with the historical schema. Cancellation stops subsequent statements after observation; it never undoes committed or accepted writes.

## I. Uncertain outcomes and recovery

Known validation/duplicate rejections are distinct from uncertain database/network/timeout outcomes. Insert/update acknowledgement loss and partial persisted state are tested. No accepted mutation is automatically retried. A timeout, disconnected client or missing response does not prove rollback.

After uncertainty, entered values remain; submission requires an explicit analytics refresh and saved-history acknowledgement. The focused guide provides concrete read-only SQL for an authorized operator to inspect the exact model's pricing versions and usage interval. Refresh alone does not inspect the pricing table or resume a backfill. Repeating the same insert cannot resume work because uniqueness rejects it. Repair requires a separately reviewed maintenance operation; this task adds no repair endpoint.

## J. Authentication and CORS

The production compiled runtime uses Supabase `getUser(token)` followed by fresh active membership/developer permission checks. No claims-only path was enabled. Pricing requires existing developer/catalog permission; mapping-only access is denied. Tests cover absent, malformed, duplicate and invalid bearer credentials, ordinary/inactive/mapping-only users, revocation and independent users.

Exact origin checks reuse `BECQUEREL_DEVELOPER_ALLOWED_ORIGINS`. OPTIONS is effect-free and requires permitted method/header combinations. Disallowed origins and unexpected headers fail. Allowed-origin success, error, deadline and shutdown responses retain readable CORS. No credentialed CORS or unrelated-route policy relaxation was introduced.

## K. Browser integration

Actual Chrome renders the production React provider, workspace, list, pricing form and direct transport. Only identity and external fetch responses are synthetic. Eight scenarios exercise double submission, UTC payload, loading/success count, duplicate error sanitization/value preservation, uncertainty/network timeout, explicit verification, sign-out, account switch, unmount, late responses and the real 195-second timer with a controlled browser clock. Every request is routed through an exact synthetic allowlist; unexpected app destinations fail the test. Zero frontend Vercel pricing requests were observed.

Confirmed success reloads member analytics through its existing direct backend GET. Search and sort values remain intact. No router-refresh dependency or automatic mutation replay exists.

## L. Deadlines and resource limits

Authentication has its existing separate 10-second budget. Pricing execution is bounded at 180 seconds; the browser allows 195 seconds. Only pricing extends its socket idle budget, restoring it on completion/close. JSON is bounded to 32 KiB. For cancellable backend requests, reaching scan offset 100,000 refuses the operation before usage updates; the inserted version may already persist. This is uncertainty, never truncated success. The legacy adapter retains its prior uncapped collection semantics.

Graceful and forced in-flight shutdown tests verify tracked work and durable insertion. A forced process exit can still interrupt acknowledgement/accounting; synthetic drain tests do not establish host-level durability guarantees. Azure ingress/idle/request constraints must be measured before cutover.

## M. SQL/database validation

PGlite executes the actual committed historical member-analytics migration, constraints and pricing SQL. The targeted database/transport command passes 71 tests. Database coverage includes boundaries, version uniqueness, multi-page collection, token nulls, zero rates, conditional concurrency, partial state, lost acknowledgements, cancellation and capacity refusal. This is real single-engine SQL execution with controlled wire adapters, not deployed Supabase or a multi-connection PostgreSQL concurrency proof.

## N. Browser and compiled runtime evidence

Eight rendered Chrome tests pass. Thirteen focused pricing HTTP/runtime tests pass within the full backend run, including three modes that copy the production distribution into a temporary directory outside the repository and Next.js. They exercise actual installed SDK bearer verification, CORS, schema rejection, pricing/backfill SQL, duplicate versions, independent users, revocation, lost acknowledgement, timeout, tracked late work and shutdown. No Next.js runtime is loaded into the production bundle.

## O. Full regression evidence

The final machine record is `test-results.json.task4g2LocalCompletion`; it includes both full runner expansions and actual durations. Each final full offline run passes 1,448 numbered tests plus four assertion scripts, with zero failed/skipped/TODO tests. The complete migration command passes 1,189 tests (546 migration + 643 backend); the backend command passes 643. Root/backend TypeScript, standalone backend build, isolated production frontend build, destination inventory and whitespace checks pass.

Existing Full Review, Impression, Second Look, Learn, Becqi, saved resources, feedback, developer catalog, analytics and authorization regressions all execute. Network-blocking guards remain unchanged. Final runs report no unexpected dependency attempts, unhandled rejections or abandoned work. Earlier diagnostics failed due to fixture setup and test-tool behavior; these were corrected without changing clinical production behavior. The old interrupted tests were stopped and final process cleanup checked.

## P. Fingerprint integrity

Current additive pricing checker passes 284 protected paths, 17 byte-preserved historical manifests and 15 explicit reviewed source/tooling paths. The increase from the recovered 283-path checkpoint adds protection for the frontend build script's spaced-path correction. The pricing manifest updates only its reviewed current-task hashes; historical manifests are not regenerated.

The latest prior checker (Task 4G.1) was independently executed on an exact temporary archive of validated commit `29e8482`: 279 paths, 16 historical manifests, eight reviewed primary paths pass. Running that historical checker on later source is intentionally not equivalent to verifying its checkpoint. Current negative-drift and destination assertions remain in both full offline runs.

## Q. Privacy and security

All tests use synthetic identities, tokens, reports, usage and database state. No production credentials, patient information, provider requests, database writes or PHI logging were used. Sanitized error tests reject raw SQL/provider details. Pricing is classified as sensitive backend-direct processing. Remaining legacy handlers do not establish a completed global clinical boundary or HIPAA readiness; later audit, stale-client retirement and PHI safeguards remain gates.

## R. Git checkpoint

Actual starting local/remote SHA: `2ae52105ec2f7df0b28579f81668a93072419076`. Reviewed local-test WIP `21d75e71e4f66dd79b5419ca9f1a6af228b5f9db` was pushed before final validation. The validated completion commit is the commit containing this report; its full SHA and the independently checked remote SHA are returned in the chat completion record. This avoids placing a self-referential commit hash inside its own tree. Push is fast-forward only to `codex/azure-migration-auth-boundary`; other checkouts and main remain untouched.

## S. Outstanding risks

Required staging work includes true multi-connection PostgreSQL races, deployed Supabase/Auth/PostgREST behavior, realistic history volume and memory, Azure ingress/deadlines/idle limits, browser CSP/CORS/OAuth across deployed domains, multi-instance load and forced-exit accounting. The operation remains non-atomic, serial updates can be expensive, and pricing-history verification is manual authorized database inspection. Original-branding visual QA and end-to-end deployed network behavior are outside synthetic source-build acceptance. No claim of production readiness follows from these local tests.

## T. Task 4G.3 readiness

Task 4G.2 is ready to hand off for the separately authorized final Vercel clinical-data boundary audit. Task 4G.3 has not begun. No legacy retirement, production cutover, deployment or main merge was performed.
