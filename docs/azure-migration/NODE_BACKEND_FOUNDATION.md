# Phase 1 / Task 4A — independent Node backend foundation

## Task 4C current status amendment

Current artifact supports GET /health, GET /auth/me, POST /api/impression and
POST /api/review with full Second Look Phase I. Existing historical foundation
sections remain below. See FULL_REVIEW_BACKEND_INTEGRATION.md for the current
clinical lifecycle, database effects and limitations. Active comparison:
`node scripts/migration-review-fingerprints.mjs` (235 paths). No deployment or
frontend cutover occurred. Task 4C is included in the user-authorized migration-branch checkpoint.

## Task 4B current status amendment

POST /api/impression now runs locally alongside GET /health and GET /auth/me.
The historical foundation sections below describe Task 4A/4A.1; their two-route,
OpenAI-free statements are superseded for the current artifact by
IMPRESSION_BACKEND_INTEGRATION.md. The artifact now bundles the existing OpenAI SDK
and Impression Only service. It still excludes Next/React/frontend/test code.
Use `node scripts/migration-impression-fingerprints.mjs` for the current 234-path
comparison. No browser routing or deployment changed. Task 4B is included in the user-authorized migration-branch checkpoint.


## Status, source and scope

Local implementation on `codex/azure-migration-auth-boundary`, based on saved
Task 3 commit `e3bdc4a8761df3c6dc452ce1abc9940c65f309ab`. Only two application
endpoints exist: GET /health and GET /auth/me. No clinical endpoints, forwarding,
frontend changes, Azure resources, deployment, PHI processing or database changes.
This is not completed clinical migration or HIPAA certification.

Current authoritative checkout after Task 4A.1:
`/Users/Gabimaru/Downloads/R-AID/Initial Repo/.migration-checkout`.
The session policy protects the original `.git`; the independent clone provides writable
metadata. The visible nested directory was renamed to avoid inclusion in the original
TypeScript build. Existing work was hash-verified and preserved. Task 4A did not publish
a commit; Task 4A.1 checkpoints both tasks on the existing migration branch.
See CHECKOUT_AND_AUTH_MAINTENANCE.md for reconciliation and validation evidence.

## Preliminary decisions

| Question | Decision and evidence |
|---|---|
| Runtime | Target Node 24, tested with installed v24.21.0. dist/package.json states >=24 <25. Azure runtime availability/configuration and Linux execution remain unverified. |
| HTTP framework | Built-in node:http; two explicit routes do not justify a new framework/dependency. |
| TypeScript | backend/tsconfig.json extends existing aliases and strict options, clears Next compiler plugins, disables incremental output and checks only backend roots plus their imports. Root Next tsconfig is unchanged. |
| Build tooling | Installed esbuild 0.28.2 (already present through tsx), plus installed TypeScript 5.9.3. No installs, dependency edits or lockfile changes. A future independent toolchain must retain/provide the builder explicitly rather than assume every tsx release will keep it. |
| Build output | Reproducible CommonJS Node bundles, target node24; all SDK dependencies bundled except the real server-only marker, whose package exports/files are copied into dist. No separate npm install is needed to execute the artifact. |
| Next coupling | Bearer import graph does not require Next. Existing cookie module is not imported. Permission helpers are reused unchanged; unused clinical utility exports are removed by bundling. No clinical generation executes. |
| server-only | Preserved as an external real package; documented --conditions=react-server selects its server export. No global marker removal or browser shim. The unsupported unconditioned startup deliberately fails. |
| Configuration | PORT and nonsecret HOST, read only at runtime; local defaults 3001 / 127.0.0.1. Explicit PORT=0 selects an ephemeral local port. No environment files are loaded/copied. |

## Structure and composition

- backend/src/app.ts: request handler, exact route/method/body policy, real bearer
  composition, request-local identity, response deadline and tracked work.
- backend/src/http.ts: minimal JSON/error responses, raw Authorization field count,
  conservative body-framing checks and safe diagnostic types.
- backend/src/lifecycle.ts: server construction, bounded transport settings,
  validated binding, listener lifecycle, idempotent shutdown and work drain.
- backend/src/server.ts: production CLI, runtime PORT/HOST, safe JSON diagnostics,
  SIGINT/SIGTERM handling and forced-exit status.
- backend/build.mjs: backend-only bundle, forbidden-input/external-dependency checks,
  vendored marker and reproducible artifact metadata.
- backend/tsconfig.json: backend-specific typecheck target.

```mermaid
flowchart TD
  HTTP["Node HTTP ingress"] --> Gate["Exact routes, methods, raw headers and body policy"]
  Gate --> Health["GET /health: process liveness"]
  Gate --> Me["GET /auth/me: request-local bearer adapter"]
  Me --> Policy["Existing Supabase verification, membership and permissions"]
  Me --> JSON["Minimal identity or sanitized error"]
  Lifecycle["Lifecycle: stop accepting and bounded drain"] --> HTTP
  Lifecycle --> Work["Tracked authorization and response work"]
  Me --> Work
```

Production composition uses requireBearerAuthorizedUser without an override.
Tests explicitly inject its existing lower-level BearerDependencies through the
application constructor. There is no environment-driven synthetic auth mode,
missing-secret fallback or production fixture loader. Task 4A left Task 3 auth unchanged; Task 4A.1 adds optional request-local cancellation.

## Commands and artifact

```sh
npm run backend:dev             # source entry using installed tsx; loopback default
npm run backend:build           # backend tsc, then bundle; no Next build
npm run backend:start           # compiled production CLI
npm run test:backend            # sanitized offline child with restricted local HTTP
npm run test:migration          # original migration child + separate HTTP child
npm run test:offline            # all prior suites + restricted HTTP child
npm run typecheck -- --incremental false
node scripts/migration-maintenance-fingerprints.mjs
```

Compiled invocation from the repository:

```sh
PORT=3001 HOST=127.0.0.1 node --conditions=react-server backend/dist/server.cjs
```

Independent artifact invocation after copying **backend/dist in its entirety**:

```sh
PORT=3001 HOST=127.0.0.1 node --conditions=react-server server.cjs
```

The dist directory contains server.cjs (CLI), backend.cjs (programmatic construction),
package.json, build-meta.json and node_modules/server-only/{package.json,index.js,
empty.js}. It contains no .env files, fixtures, TS loader, React, Next or OpenAI
runtime. It is ignored by Git. Build metadata supports inspection; it need not be
served or included in a future minimal deployment package.

No provider credentials are required to build or answer /health. For future actual
/auth/me verification the unchanged Task 3 configuration is required:
NEXT_PUBLIC_SUPABASE_URL, publishable/anon key and SUPABASE_SERVICE_ROLE_KEY, with
optional SUPABASE_URL matching the Auth origin. This task does not set real values.
Missing authentication configuration causes a sanitized 500 for a presented token;
it does not silently authorize or make /health a dependency readiness check.

HOST accepts only 127.0.0.1 or 0.0.0.0. Local default remains loopback regardless
of NODE_ENV; a future Azure deployment must explicitly select the approved external
binding. PORT accepts canonical integers 0–65535; blank, negative, fractional,
whitespace-padded and out-of-range values fail. Startup failures log only the stable
startup_failed event and exit 1. No automatic port retry or platform discovery.

Safe local smoke: start with PORT=0, read the safe listening port, and request
GET /health on 127.0.0.1; GET /auth/me without credentials should return 401. Use
only explicit synthetic compositions for authenticated offline tests. Do not paste
real tokens into shell history, URLs or documentation. Stop with SIGTERM/SIGINT.

## API contracts

| Route | Success | Authentication | Effects |
|---|---|---|---|
| GET /health | 200 {"status":"ok"} | None | Liveness only; no Auth, database, provisioning or model call. Duplicate raw credential fields are nevertheless rejected. |
| GET /auth/me | 200 {"userId":"<verified id>","approvedMember":true,"permissions":{"canManageSecondLookCatalog":false,"canManageRadiopaedia":false}} | Existing real bearer adapter and active membership | Existing profile/preferences provisioning and independent permission lookups; no clinical or usage-ledger operation. |

All application responses use application/json; charset=utf-8, no-store and nosniff.
Identity output omits email, full profiles/preferences, Supabase User/metadata and
credentials. Query strings do not supply identity and are not logged. There is no
body parser: positive Content-Length, transfer encoding or Expect is rejected with
400 and connection close. Explicit Content-Length: 0 is accepted. No arbitrary
body is buffered or drained. Exact paths allow an ignored query suffix; encoded,
normalized, trailing-slash and absolute-form alternative routes are not remapped.

Known paths with unsupported methods return 405 and Allow: GET. HEAD therefore has
normal Node body-suppression semantics for a 405. Unknown paths, including every
clinical path, return 404. No static serving, proxy, redirect or CORS headers.
OPTIONS on these routes is 405, not an unauthenticated wildcard preflight policy.

Errors are {"error":{"code":"<stable category>","message":"Request unavailable."}}.
No provider body, SQL, token, user data or stack is serialized.

| Condition | Status / code |
|---|---|
| Missing credentials | 401 / missing_credentials |
| Duplicate/malformed/oversized bearer value within the parser budget | 401 / malformed_credentials |
| Invalid/expired token or no verified user | 401 / invalid_token |
| Inactive/unapproved membership | 403 / membership_denied |
| Recognized temporary verifier outage | 503 / provider_unavailable |
| Authentication response deadline | 503 / authentication_timeout |
| Internal/configuration/provisioning failure | 500 / authorization_failed or internal_error |
| Unknown path / wrong method / body | 404 not_found / 405 method_not_allowed / 400 unexpected_body |
| Raw HTTP parser error / header overflow / HTTP receive timeout | 400 invalid_http / 431 headers_too_large / 408 request_timeout |
| New request on an existing connection after drain begins | 503 / shutting_down |

Node's transport idle timeout closes the socket, rather than promising an HTTP error
after a dead connection. /auth/me does not require either elevated permission; its
response reports both flags independently. Later privileged handlers must invoke
permission/ownership checks, not assume service-role database capability grants access.

## Security and HTTP isolation

Before invoking bearer verification, authorizationHeader reads rawHeaders and counts
case-insensitive Authorization field names. Duplicate fields reject regardless of
Node's normalized-header behavior; merged comma values are rejected by the existing
bearer parser. A 20 KiB total parser limit bounds allocation; Task 3's 16 KiB bearer
limit remains unchanged. No accepted field is reflected or logged. Node's parser
handles invalid control characters and conflicting HTTP framing before routing.

All user context lives in one authorization promise/request closure. No global user,
session, token or permission cache was added. HTTP tests complete two users in both
orders, check different permissions and ensure failures cannot inherit prior identity.
They execute the real bearer adapter plus existing membership/provisioning and
permission helpers with controlled Supabase identity and REST doubles.

The original offline preload remains byte-identical. Backend tests run in a separate
child with loopback-preload.mjs, which first installs that original guard, then permits
raw TCP only to explicitly registered numeric ports on exactly 127.0.0.1. Fetch,
HTTP(S), TLS, unregistered ports and non-loopback TCP remain blocked. The permitted
ports are revoked on teardown. Negative child tests prove caught unexpected requests
still fail the process. The original migration/legacy children receive no new socket
allowance. This remains process-level defense in depth, not an OS network sandbox.

## Timeouts, cancellation and shutdown

| Setting | Default | Meaning |
|---|---:|---|
| headersTimeout | 10 s | Time to receive headers; Node checks connections every 1 s. |
| requestTimeout | 30 s | Time to receive a complete request, not a model response deadline. |
| keepAliveTimeout | 5 s | Idle time after an HTTP response. |
| connectionIdleTimeout | 60 s | Socket inactivity policy for this two-route foundation. |
| authenticationDeadline | 10 s | /auth/me-only response wait budget. |
| shutdownGrace | 15 s | Maximum drain period before connections/process are forced closed. |

All are bounded, validated constructor options; only PORT/HOST are environment
configuration in this task. Future clinical route integration must explicitly review
socket inactivity, application deadlines and Azure ingress timeouts against actual
provider behavior. The auth deadline is not a new global clinical deadline, and no
existing provider timeout/retry setting changed.

The application tracks actual authorization promises separately from HTTP responses.
Task 4A.1 adds per-request cancellation to Supabase Auth transport, PostgREST requests
and retry waits, and shared policy checkpoints. Deadline/disconnect aborts supported
work and prevents later stages after cancellation is observed. A dispatched mutation
may still commit remotely; a noncooperative transport remains observed/tracked until
settlement. No cancellation implies rollback. See CHECKOUT_AND_AUTH_MAINTENANCE.md.

On SIGINT/SIGTERM the CLI closes acceptance, rejects newly routed work, closes idle
connections, and drains existing requests/authorization work. Shutdown is idempotent,
including startup races. After grace expiration it aborts pending authentication and closes active connections; the
CLI exits 1 to bound third-party handles that lack abort support. Normal drain exits
0. Programmatic callers receive {forced:boolean}; after forced closure they must
terminate their host or otherwise finish retained downstream work. Tests explicitly
release their gates before restoring database/fetch doubles, including forced cases.

This lifecycle is not a durable background queue and does not establish analytics
parity. Future post-response work must join the tracked drain explicitly; no Next
after() replacement is implemented here. Forced process exit can interrupt writes;
that existing distributed-operation concern is not solved by a local timer.

Diagnostics are hand-built event/code/port objects only, never URLs, headers, bodies,
raw exceptions, identity or credentials. Azure telemetry integration must preserve
that allowlist and disable automatic sensitive request/response capture.

## Validation evidence and limitations

- Source HTTP tests: actual ephemeral loopback listeners and raw TCP HTTP, not just
  direct handler invocation. Cover status/content/cache contracts, raw duplicate
  headers, malformed framing, active approval, provisioning failures, distinct
  permissions, two completion orders, safe errors and bounded transport/lifecycle.
- Compiled tests: build twice with sanitized environments, compare artifact hashes,
  copy dist outside the repository, then execute the real CLI and a separate test-only
  controlled composition under Node without tsx/Next or production credentials.
  Both SIGTERM and SIGINT paths run, with health/auth responses and normal exit.
- Production artifact has no runtime fixture switch. The controlled composition lives
  only under tests/migration/backend/compiled-fixture.cjs, outside dist.
- Real Supabase cryptography, wrong-project verification/revocation behavior, deployed
  RLS/RPC privileges, Linux/Azure runtime, ingress/TLS and browser OAuth remain unverified.
  Synthetic provider denials are application fail-closed evidence, not those guarantees.

Historical Task 2/3/4A manifests are preserved byte-for-byte. Their original checkers
correctly report the later authorized cancellation changes. The active Task 4A.1
comparison pins all three historical manifests and exactly eight cancellation paths,
covering 231 current source/configuration paths. Mutation tests reject unrelated drift.
See TEST_RESULTS.md and additive test-results.json.task4A1 for exact counts/commands.

## Task 4B recommendation

Inspect app/api/review/route.ts and app/api/impression/route.ts before extraction.
Both currently return complete JSON and can reuse reviewReport() and
 generateImpressionOnly() without changing model/prompt/schema behavior. Review also
calls applySecondLookPhase1Safely() with verified user ID and request trace.

Start with Impression Only's smaller dependency surface; then Full Review under
separate acceptance checkpoints, even if approved together. Preserve strict versus
stripping input schema behavior, 20–100000 report bounds, no-store headers, clinical
response fields, feature flags, trace context and failure semantics. Do not copy Next
route handlers or introduce a Vercel proxy.

Prerequisites: a Node/Web Request/Response adapter with bounded actual body bytes;
verified bearer identity before privileged effects; an explicitly tracked scheduler
for trackRequest() (it already accepts an injected schedule callback); accounting
completion/failure persistence; and reviewed route-specific cancellation/deadlines.
Review must retain Second Look side effects, verified-user ownership and deduplication
contracts. The current services do not uniformly take an AbortSignal, so cancellation
must be assessed honestly rather than claimed from response socket closure.

Run old/new deterministic JSON contracts, model parameter/prompt/schema snapshots,
service-role owner assertions, fail-open/dedup cases, accounting/drain tests and
listening HTTP body/error/concurrency tests with synthetic provider/REST doubles.
Keep frontend routing, clinical model changes, deployment and Becqi streaming out
of that first JSON adapter task. Subsequent Becqi work needs progressive NDJSON,
backpressure, disconnect-to-provider abort, lease cleanup and terminal accounting;
CORS/domains, readiness, Azure packaging/startup/ingress and real staging validation
remain later gates. PHI scrubber remains Phase 2; private-beta validation Phase 3.
