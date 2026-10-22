# Task 4G.2 — model pricing and historical backfill

## Status and scope

Task 4G.2 is locally validated on macOS as of 2026-10-21. The recovered implementation continues validated checkpoint `29e8482e176a0c9143f0e9b034218c2a8b2601ea` through remote WIP `2ae52105ec2f7df0b28579f81668a93072419076`, whose tree exactly matches the available `96ea08d` commit. Sandbox loopback restrictions were resolved by executing local tests outside that sandbox while retaining the existing outbound guards. Two final complete offline runs each passed 1,448 tests plus four assertion scripts. See `TASK4G2_LOCAL_COMPLETION_REPORT.md`, the additive completion entry in `TEST_RESULTS.md`, and `test-results.json.task4g2LocalCompletion`. Azure staging remains required.

No Azure deployment, main merge, production credentials, live database writes, clinical changes, price formula changes, SQL migrations or dependency changes are part of this task.

## Architecture and boundaries

Previously `ModelPricingForm` posted to the cookie-authenticated Vercel `/api/developer/model-pricing` handler. The form now uses `usePrivilegedSession().request('modelPricing','POST',input,signal)`. The fixed operation resolves to the same path at `NEXT_PUBLIC_BECQUEREL_API_ORIGIN`, the existing direct-backend origin. There is no relative fallback, relay, automatic mutation replay, keepalive or URL override.

The standalone dispatcher authenticates the bearer, performs a fresh active membership/developer permission check and invokes the shared server-only pricing service. The legacy cookie handler remains available for deployed clients and delegates to the same service. The service-role database client and historical usage scan run only in the backend for the new browser pathway. Neither browser-supplied identity nor role/SQL/table selectors are accepted.

Pricing is sensitive operational metadata: model identifiers, effective rates, usage chronology and spend. It must not retain the former nonclinical Vercel allowance. Only preferences and member account administration remain classified as permitted nonclinical browser destinations. The AST inventory retains its exact-site fingerprint guard; the changed direct privileged transport is explicitly recorded.

## Exact request, response and storage contract

The strict JSON object requires all six fields:

| Field | Validation | Database field |
| --- | --- | --- |
| `model` | 1–120 characters; starts with alphanumeric; remaining characters alphanumeric, dot, underscore, colon or hyphen | `model` |
| `effectiveFrom` | Legacy Zod UTC datetime contract | `effective_from` |
| `input` | Finite number, 0–1,000,000 | `input_usd_per_million` |
| `cachedInput` | Finite number, 0–1,000,000 | `cached_input_usd_per_million` |
| `output` | Finite number, 0–1,000,000 | `output_usd_per_million` |
| `backfill` | Boolean | Controls historical scan only |

Unknown keys are rejected. The form serializes its UTC date as midnight (`T00:00:00.000Z`). The API retains the original broader UTC datetime acceptance, rather than imposing a new midnight-only rule. Success remains exactly `{ok:true,updated:number}`; `updated` is a nonnegative safe integer at the browser boundary. Responses are non-cacheable.

## Historical calculation and mutation sequence

1. Insert the new version into `model_pricing`. Existing SQL uniqueness on model/effective timestamp remains authoritative.
2. With `backfill:false`, return `{ok:true,updated:0}` without any history lookup or usage scan.
3. With backfill enabled, find the earliest later version for the exact model. The applicable interval is inclusive at the inserted effective timestamp and exclusive at that later timestamp; absent a later version, it is unbounded above.
4. Collect **all** pages of unpriced usage for that model, ordered by `id`, in 500-row pages. The inner request join supplies `started_at`. Collection precedes every update because updating the null-cost selection while paginating it would skip rows.
5. For each eligible row, call the unchanged `estimateCost`. Missing input/cached/output tokens or cached tokens greater than total input produce unknown cost and no update. Known zero prices/tokens produce known zero cost. There is no rounding or guessed price.
6. Update only that usage `id`, with the additional `estimated_cost_usd IS NULL` guard, setting both `pricing_id` and `estimated_cost_usd`. A concurrent writer's non-null cost wins.

The unchanged formula is `((input_tokens-cached_input_tokens)*input_rate + cached_input_tokens*cached_rate + output_tokens*output_rate)/1_000_000`. Existing non-null costs and their original price version remain untouched. `updated` intentionally retains the legacy count of acknowledged conditional UPDATE statements, rather than claiming an affected-row count; a race can yield an acknowledged zero-row update.

Each database operation commits independently. There is no transaction across insertion, scanning and individual updates. A failed or cancelled backfill can leave the price version and a prefix of updates durable. A lost response can follow a committed insert or update. Cancellation checks prevent subsequent statements once cancellation is observed; cancellation cannot roll back an accepted statement. No recovery code deletes/reinserts a price or overwrites already-priced usage.

## Authorization and CORS

The standalone route accepts POST only. Cookies and request JSON are never identity sources. Invalid/missing/duplicate bearer credentials are refused, active membership is checked on each request, and `canManageSecondLookCatalog` is required independently of mapping-only access. Existing authentication behavior is preserved.

The operation reuses `BECQUEREL_DEVELOPER_ALLOWED_ORIGINS`. The allowlist matches exact origins. Preflight requires an allowed POST method and authorization header; only authorization/content-type headers are allowed. Unknown origins, extra requested headers and unsupported private-network preflight are rejected. OPTIONS does not authenticate, initialize profiles or touch pricing/usage. Credentialed CORS is not enabled. Allowed-origin error responses remain readable.

## Outcomes, uncertainty and operator recovery

| Outcome | Standalone behavior | Browser handling |
| --- | --- | --- |
| Strict input failure | 400 `pricing_validation` | Safe correction message; no replay |
| Confirmed SQL uniqueness conflict | 400 `pricing_duplicate` | Safe duplicate message; no resume attempt |
| Auth/permission failure | 401/403 | Invalidate session and abort owned work |
| Database failure or lost acknowledgement | 503 `pricing_uncertain` | Preserve form; require verification before another explicit action |
| Execution deadline | 504 `privileged_timeout` | Treat as uncertain; accepted writes may remain |
| Lost/malformed response, unknown error code, unexpected success shape, cancellation after send | Transport uncertainty | No automatic retry; no optimistic success |

Raw database, provider and bearer details are not displayed. The legacy cookie adapter intentionally preserves its 400 error contract; known insertion rejection retains its prior safe insertion message. The standalone route distinguishes duplicate rejection from uncertainty because an insert may already have committed. Body/query/method limits are additional backend transport safeguards.

After uncertainty, the form keeps values, disables submission, offers an explicit analytics refresh, and requires the operator's saved-history acknowledgement before another explicit attempt. Refresh alone does not resume a backfill. A successful save refreshes analytics; if that refresh fails, the known save remains acknowledged with a separate refresh warning. Session invalidation/unmount aborts owned work, and stale analytics responses are checked against the current view/owner key.

The UI has no pricing-history editor. Verification requires the existing authorized operator database tooling. Use read-only inspection first, with exact model/timestamp parameters:

```sql
select id, model, effective_from, input_usd_per_million,
       cached_input_usd_per_million, output_usd_per_million
from model_pricing
where model = :exact_model
order by effective_from;

select u.id, u.pricing_id, u.estimated_cost_usd,
       u.input_tokens, u.cached_input_tokens, u.output_tokens, r.started_at
from member_model_usage u
join member_api_requests r on r.id = u.request_id
where u.model = :exact_model
  and r.started_at >= :effective_from
  and (:next_effective_from is null or r.started_at < :next_effective_from)
order by u.id;
```

Correlate the stored price and known/unknown usage with the submitted version. Refresh analytics after inspection. Do not repeat the same insert to resume partial history: the unique constraint rejects it. Do not delete a version, shift its date or alter prices merely to force recovery. Any repair of remaining unknown costs requires a separately reviewed maintenance operation preserving the same interval, original token math, existing costs and conditional-write guards. This task adds no repair endpoint.

## Capacity, deadlines and remaining gates

Backend execution budget is 180,000 ms, separate from the existing 10,000 ms authentication budget. The browser budget is 195,000 ms, including a 5,000 ms response margin. The pricing socket idle timeout is extended for this operation and restored on finish/close. Request JSON is bounded to 32 KiB. For cancellable backend requests, reaching offset 100,000 refuses the backfill before any usage UPDATE and reports uncertainty; the inserted price may already be durable. This is a resource refusal, never truncated success. The retained legacy adapter has no new scan cap.

Serial updates, 500-row collection pages and the unchanged model-wide null-cost scan can be expensive even when few rows lie inside the effective window. The 100,000 boundary includes the exact full-page case: refusing before another page avoids pretending collection is complete. Staging must measure realistic model history, memory, SQL latency, ingress/request limits and graceful shutdown. Passing synthetic tests is not evidence that Azure ingress will hold a 180-second operation.

Existing tests compare the immutable original handler and extracted adapter for responses, SQL query sequence, conditional updates and persisted costs. SQL-backed tests cover unique constraints, effective boundaries, null/zero costs, 1,001-row pagination, concurrent writers, durable partial state, lost acknowledgements, cancellation and the scan refusal. New transport tests cover safe fixed destinations, strict results, authorization invalidation and no replay. Actual listening HTTP tests cover the same boundary through the real dispatcher. Thirteen focused pricing HTTP/runtime tests, including three copied-production modes with the historical SQL schema, pass within the 643-test backend suite. Eight actual rendered Chrome scenarios exercise form/session/analytics lifecycles, uncertainty and the browser deadline. The complete migration command passes 1,189 tests.

The additive pricing checker preserves all seventeen historical manifests, limits the reviewed production delta to fifteen explicit paths and rejects unrelated additions, deletions or drift, including clinical logic, cost math, authentication and SQL. Earlier standalone checkers describe their historical checkpoint, rather than silently accepting later deltas.

Remaining migration work: Task 4G.3 audit; Task 4G.4 endpoint retirement; Azure staging/ingress validation; subsequent PHI safeguards. No deployment or endpoint retirement is authorized by this document.


## Reproducing local acceptance

Use Node 24 and the lockfile-matched repository dependencies. Chrome and Playwright Core are required for the new rendered UI tests; missing tooling fails rather than skips acceptance. In this desktop session the existing bundled Playwright Core 1.62.1 was supplied by `BECQUEREL_BROWSER_TEST_MODULE`; a development environment with resolvable `playwright-core` does not need that override. `BECQUEREL_TEST_CHROME` may select an explicit executable. Neither variable grants external network access. The browser routes every application request through an exact synthetic allowlist; Node outbound guards remain active.

Run `npm run test:backend`, `npm run test:migration`, and twice `npm run test:offline -- --results /tmp/4g2-offline-final-N.json`. Also run `npm run typecheck -- --incremental false`, `node node_modules/typescript/bin/tsc -p backend/tsconfig.json`, `npm run backend:build`, `node scripts/migration-frontend-build.mjs`, `node scripts/migration-pricing-fingerprints.mjs`, the destination scanner and `git diff --check`. The current checker protects 284 paths and seventeen historical manifests. The historical primary checker was separately verified on an exact temporary archive of its validated commit (279 paths); it is not regenerated to accept later pricing changes.

Local tooling corrections handle destroyed client sockets and fully framed HTTP responses before a macOS connection reset, synchronize server-observed disconnects, and encode the isolated build's preload as a file URL so paths with spaces work. The current-task fingerprint explicitly records the build-tool correction. No network guard, clinical calculation, SQL or bearer policy changed.
