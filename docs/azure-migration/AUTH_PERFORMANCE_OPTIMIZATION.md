# Task 4D — Authentication and authorization performance

## A. Existing architecture and verified baseline

Started from a clean migration checkout on `codex/azure-migration-auth-boundary`.
Fetched `origin/codex/azure-migration-auth-boundary`; both tips were
`0a87e552a9e8aed6bf9200f857c7be84dd8d7faf` (Task 4C.2). Task 4C.1
`dd2c05e` is its parent. The existing checkout was valid; no new clone/worktree was
created. The original checkout/main and unrelated benchmark files were untouched.
The 237-source Task 4C.2 checker passed before edits. The pre-edit offline run passed
451 tests and four standalone assertion scripts, with no failures/skips/TODOs.

Installed versions inspected: Node 24.21.0, TypeScript 5.9.3, Supabase JS 2.117.2.
No environment files, deployed configuration, real tokens or secrets were inspected.

Before, both clinical Node routes used the full bearer context. Cookie callers used
`requireAuthorizedUser()` → `createClient().auth.getUser()` → shared policy.
Bearer callers used explicit `getUser(token)` → same policy → two permission helpers.

```mermaid
flowchart TD
  A["Verified Auth user"] --> B["Active membership lookup"]
  B --> C["Always upsert profile"]
  C --> D["Always attempt preference initialization"]
  D --> E["Read preferences"]
  E --> F{"Transport"}
  F -->|Cookie| G["Authorized user"]
  F -->|Bearer| H["Read developer permission"]
  H --> I["Read mapping permission"]
  I --> J["Authorized member"]
```

### Pre-change operation inventory (one successful bearer request)

References below describe checkpoint `0a87e55`, not shifted current line numbers.
All operations were sequential. Asynchronous JavaScript does not itself imply I/O.

| Operation / source | Dependency | HTTP | Logical table reads | Mutation requests | Per-request requirement / potential |
|---|---|---:|---:|---:|---|
| `bearer-user.ts:31–38`, extract header | Local regex | 0 | 0 | 0 | Required; negligible measured cost |
| `bearer-user.ts:42–53`, explicit getUser | Auth /user | 1 | Not observable | 0 | Retain current identity/account lookup; claims alternative gated |
| `authorization-policy.ts:28–32`, active allowlist | PostgREST allowed_users | 1 | 1 | 0 | Required fresh, normalized current email; indexed |
| `authorization-policy.ts:42–48`, profile upsert/select | PostgREST profiles | 1 | Returned row | 1 | Initialize/synchronize only when missing/different; high potential |
| `authorization-policy.ts:54–56`, defaults upsert | PostgREST user_preferences | 1 | Conflict check internal | 1 | Needed only when missing; high potential |
| `authorization-policy.ts:58–62`, preferences select | PostgREST user_preferences | 1 | 1 | 0 | Preserve full context and freshness |
| `catalog.ts:39`, canManageSecondLookCatalog | PostgREST allowed_users | 1 | 1 | 0 | Same active membership row; redundant round trip |
| `topicMapping.ts:33`, canManageRadiopaedia | PostgREST allowed_users | 1 | 1 | 0 | Same row; independent flag, redundant round trip |
| `backend/src/app.ts`, permit clinical dispatch | Local verified context | 0 | 0 | 0 | Required; user ID remains server verified |

Seven HTTP calls: one Auth, six PostgREST. Two mutation *requests* do not mean two
physical writes on every request: the established preference upsert used DO NOTHING;
the profile was actually updated including its timestamp. Internal Auth SQL, index
probes, PostgREST SQL statement counts and physical database I/O are unmeasured.
There was no membership/session/permission cache. Query cancellation used the existing
per-request `AbortSignal`, including PostgREST retry waits. Already accepted mutations
could commit after transport cancellation; this limitation remains unchanged.

## B. Reproducible pre-optimization measurements

`scripts/benchmark-auth-offline.ts` was run BEFORE production edits. Initial immutable
measurements are `task4d-auth-before.json`, including both source SHA-256 values.
`task4d-auth-after.json` uses the same scenarios, synthetic users, 3 ms artificial
transport delay, 20 samples (40 requests for paired concurrency), runtime and source
execution mode. Concurrent first use is tested separately with explicit barriers.
No model requests occur: these durations end when clinical dispatch becomes permitted.
The table below is synthetic pre-clinical authorization, not clinical inference latency.

To reproduce both versions from this checkout without modifying production files,
creating another checkout or contacting providers:

```sh
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx scripts/benchmark-auth-offline.ts --baseline > /tmp/task4d-before.json
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx scripts/benchmark-auth-offline.ts > /tmp/task4d-after.json
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs --import tsx scripts/benchmark-jwt-offline.ts > /tmp/task4d-jwt.json
```

`--baseline` loads the exact two checkpoint auth modules into this benchmark process's
module cache using the installed TypeScript compiler. It does not rewrite files.
A second run using that loader reproduced the original source hashes and all per-scenario
operation counts. Small timing differences reflect real timer scheduling/JIT noise.
Wire stages are measured separately in each JSON (`verification`, table/method);
permission reads are included under allowed_users. Parsing is measured over 1,000 calls.

## C. Supabase signing and JWKS assessment

Official documentation reviewed on 2026-10-21:

- https://supabase.com/docs/reference/javascript/auth-getclaims
- https://supabase.com/docs/guides/auth/jwts
- https://supabase.com/docs/guides/auth/signing-keys
- https://supabase.com/docs/guides/auth/sessions

The live project's algorithm, signing-key history, JWT lifetime and session settings
are **unknown**. No source-only inference or secret inspection establishes those facts.
The installed `@supabase/auth-js/src/GoTrueClient.ts:6587–6808` implementation was inspected
and exercised with synthetic keys, actual SDK calls and controlled JWKS responses:

| SDK behavior | Verified assessment |
|---|---|
| Local algorithms | ES256/P-256 and RS256/SHA-256 in `lib/helpers.ts:544`; actual WebCrypto signatures tested |
| Explicit token, no session | Supported; no getSession/refresh required on this branch |
| Cache sharing | Module-level GLOBAL_JWKS keyed by storageKey; persists across request-local clients |
| Default project namespace | `SupabaseClient.ts:339`: first hostname segment; proper hosted project refs are isolated |
| Cache lifetime | `lib/constants.ts:58`: ten minutes; known-kid cache hit avoids JWKS and Auth calls |
| Rotation | Unknown/new kid refreshes keys; successful rotated-key verification tested |
| Unknown/missing key | SDK may fall back to getUser; this is NOT proof of local verification |
| Legacy HS256/no WebCrypto | Remote getUser fallback; no private JWT secret needed |
| Retrieval failure | Safe error, not authorization success; abort may be returned as an SDK error result |
| Concurrent cold clients | Two concurrent initial misses cause two fetches; no in-flight coalescing observed |
| Local claim constraints | Signature and expiration checked; issuer, audience, role, subject, session_id and nbf require application policy |
| Key revocation | Existing cached key may remain trusted until TTL; discovery edge caching adds another documented window |

Two-project tests use distinct synthetic project hostnames. The SDK's default first-label
namespace could collide for custom domains with identical first labels or localhost ports;
a future claims implementation must explicitly scope storageKey to canonical project URL
where needed. No production JWKS cache or additional bespoke cache was introduced here.
SDK module cache metadata remains process-level; no raw token/session cache was added.
Synthetic private keys are generated in memory and never saved.

## D. Selected authentication strategy and optimization decisions

**Production remains explicit getUser(token)** on /auth/me, /api/review and /api/impression.
Cookie authentication remains getUser() using the existing cookie client. There is no
local-mode environment toggle and no claim-derived production identity adapter.

Why: allowed_users is keyed by normalized email, not a stable Auth user ID. Its `id`
is an unrelated membership UUID. JWT email can be authentic but stale after an account
change. Profiles also synchronize names from allowlist state. Substituting JWT email
would change membership semantics. Actual signing and account/session freshness policy
are not independently established. Running getClaims followed by getUser would add work
without eliminating the required authoritative identity lookup.

The candidate-only claim constraints in `tests/migration/helpers/synthetic-jwt.ts` are
assessment code, never imported by production. They do not solve stale email or session
revocation and must not be presented as a ready production claims authorization adapter.

| Optimization | Decision / acceptance rationale |
|---|---|
| Local getClaims | Gated pending live nonsecret algorithm metadata, identity/email policy and session/security-event decisions |
| Remote getUser | Retained unchanged; avoids silently changing the verification trust/freshness contract |
| Supported JWKS cache | Exercised in tests; no second cache; no claims production path to cache yet |
| Membership lookup | Always fresh; use existing unique email/active index, no cross-request allowlist cache |
| Profile writes | Read and compare canonical fields; upsert only missing/changed profile |
| Preference defaults | Read first; initialize only missing; conflict-ignore plus authoritative reread |
| Permissions | Select both independent flags with active membership; no separate default bearer queries |
| Query consolidation | Existing membership projection suffices; no new RPC/schema/deployment dependency |
| Endpoint-specific minimal context | Deferred: preserve full shared return contract/fresh preferences; avoid new endpoint modes for one more read |
| Parallel DB stages | Not added: serial stages preserve deterministic cancellation and avoid sibling work after failure |
| Cross-request authorization cache | Not introduced; revocation/permission updates remain fresh on next request |
| New telemetry | Existing sanitized traceStage reused for new profile/read paths; no user/token logs |

### Optimized shared policy

```mermaid
flowchart TD
  A["Fresh Auth user"] --> B["Active member and both flags"]
  B --> C{"Profile missing or changed?"}
  C -->|Yes| D["Unique profile upsert"]
  C -->|No| E["Read fresh preferences"]
  D --> E
  E --> F{"Preferences missing?"}
  F -->|Yes| G["Conflict-ignore initialize and reread"]
  F -->|No| H["Verified context"]
  G --> H
  H --> I["Cookie: original user shape"]
  H --> J["Bearer: same user plus permissions"]
```

## E. Session, membership and identity security

A verified token and approved membership remain separate. Every new request fetches
active membership using the fresh Auth user's normalized email and scopes profile and
preferences by the verified Auth ID. Developer and mapping flags are independent strict
booleans in the same authoritative row. Permission updates apply to newly established
contexts; an in-flight context is a request snapshot, not an enduring authorization cache.
Client request/body role and user-ID fields are never read by this adapter.

`getUser` preserves the baseline Auth-server interaction; it does **not** establish a
new promise that every terminated session is instantly rejected. No direct auth.sessions
check exists here. Supabase documents access-token validity after sign-out and describes
authoritative session checks for stronger guarantees. Sign-out/administrative termination,
account deletion, bans and password/security-event handling need isolated deployed tests
and a developer decision before replacing the current verifier. JWT expiration and
signature acceptance remain Supabase's responsibility on the retained production path.

Active allowlist revocation and independent elevated-permission revocation are tested
between requests, without relying on JWT role claims. There is no stale authorization
fallback on database/provider failure and no service-role credential authentication.
Malformed/invalid credentials remain 401, membership/privilege denial 403, recognized
Auth dependency outages/cancellation 503, unexpected failures 500. Existing database
policy errors remain the established generic 500; raw SQL/provider bodies never escape.

## F. Profile and preference optimization

Current source references: `authorization-policy.ts:26–35` active membership and flags;
`:45–60` profile read and conditional upsert; `:68–85` preference read/conditional defaults;
`:88–102` full context; `:105–109` exact cookie return-shape wrapper.
`bearer-user.ts:56–62,97–104` selects this combined server policy. Existing dependency
compositions can retain separate permission lookups; the default production path uses
one shared policy. This is not an alternate HTTP identity source or a verification fallback.

Established profiles no longer receive artificial updated_at changes. Repository activity
reporting uses Auth/sign-in/request metadata, and OAuth first_signed_in_at handling remains
unchanged. Actual allowlist email/name/display-name changes still synchronize the profile.
Preferences are always freshly read; custom values and defaults are unchanged. Missing
rows use the original unique user_id upsert; missing preferences retain DO NOTHING on
conflict and are read again, so a concurrent winner's customization is not replaced by
proposed defaults. No plain unprotected insert was introduced.

A first-use failure can still leave a profile committed before preferences initialize,
as in the baseline; no context is granted until required initialization succeeds. Retrying
repairs the missing state. No multi-table auth transaction or database migration was added.
Concurrency tests force several profile reads to finish before first-use upserts for two
users, verifying uniqueness/attribution under controlled PostgREST doubles. Existing SQL
uniqueness constraints remain intact; this does not replace real multi-connection testing.

## G. Before-and-after results

| Scenario | Before P50 / P90 / P95 ms | After P50 / P90 / P95 ms | DB HTTP before → after | Mutation requests before → after |
|---|---|---|---|---|
| new_member | 30.82 / 31.7 / 31.883 | 30.157 / 31.136 / 31.399 | 6 → 6 | 2 → 2 |
| repeat_member | 28.703 / 30.864 / 31.334 | 16.927 / 17.341 / 17.395 | 6 → 3 | 2 → 0 |
| sequential | 29.382 / 30.299 / 30.506 | 16.804 / 17.136 / 17.21 | 6 → 3 | 2 → 0 |
| concurrent_same | 28.62 / 30.556 / 31.431 | 16.851 / 18.061 / 18.244 | 6 → 3 | 2 → 0 |
| concurrent_different | 29.099 / 29.918 / 30.629 | 15.539 / 17.562 / 17.603 | 6 → 3 | 2 → 0 |
| developer | 29.134 / 29.689 / 29.721 | 16.586 / 16.836 / 16.863 | 6 → 3 | 2 → 0 |
| mapping | 29.259 / 30.084 / 30.099 | 16.399 / 16.806 / 16.815 | 6 → 3 | 2 → 0 |
| inactive | 8.363 / 8.56 / 8.647 | 8.386 / 8.67 / 8.689 | 1 → 1 | 0 → 0 |
| invalid_token | 4.145 / 4.193 / 4.219 | 4.067 / 4.205 / 4.249 | 0 → 0 | 0 → 0 |
| revoked | 8.385 / 8.511 / 8.521 | 8.339 / 8.624 / 8.678 | 1 → 1 | 0 → 0 |

Established-member authorization P50 changed by -41.0% and P95 by -44.5% in this simulation. Total HTTP calls fall 7 → 4 (42.9%), DB HTTP 6 → 3 (50%), profile mutations 1 → 0, default-preference mutation attempts 1 → 0, and separate permission queries 2 → 0. Auth requests remain 1 → 1. New-member total calls remain 7 with two necessary mutation requests. Cookie established-user DB calls fall 4 → 3; first-use DB calls rise 4 → 6 because cookie callers did not previously perform the two separate permission reads. This cold-path tradeoff is explicit.

The preference DO NOTHING request was already normally a physical no-op for established users; these numbers count transport requests, not claimed database physical writes. No clinical-generation percentage improvement is asserted. Real Supabase round-trip latency, Azure latency, database execution/lock contention, deployed p95, memory profiling and end-to-end real model latency remain unmeasured. Added production cache footprint is zero. Both versions use serial policy stages; paired requests overlap independently.

| Synthetic SDK algorithm | One cold call ms | Warm P50 / P90 / P95 ms | JWKS / remote Auth requests across 101 calls |
|---|---|---|---|
| ES256 | 3.86 | 0.137 / 0.231 / 0.307 | 1 / 0 |
| RS256 | 0.366 | 0.082 / 0.1 / 0.116 | 1 / 0 |

Key generation/signing is excluded. Cold uses an immediate in-memory JWKS response; no external latency. Warm still includes SDK client construction, parsing, key import and WebCrypto verification. Cold values are individual observations, not percentiles, and order/JIT affects them. These are experimental SDK results, not the production verifier. Compiled HTTP smoke uses controlled Auth/PostgREST/provider I/O and no artificial delay; its warm /auth/me p50/p90/p95 is 0.564 / 0.786 / 0.935 ms in the separately targeted run (20 samples), emitted as a node:test diagnostic by the compiled composition test. That HTTP duration includes transport/framework overhead; it is separate from the 3 ms-delay authorization simulation and from model inference.

## H. Security and regression testing

`jwt-verification.test.ts` exercises actual SDK signatures (ES256 and RS256), forged
signatures, expiry, malformed/unsigned/API-key inputs, unknown keys, rotation, TTL,
cache hits/misses, JWKS errors/cancellation, concurrent initial fetches, isolated projects,
HS256 remote fallback and explicit-token/no-session behavior. Signed wrong issuer,
audience, project, role, subject, session and future nbf cases demonstrate real SDK gaps;
candidate constraints reject them in assessment only. They are not falsely counted as
production getClaims protections. Production remains remote verified.

`auth-performance.test.ts` invokes the real default adapter/policy with controlled wire
responses: cold/warm calls, independent/revoked flags, inactive/unapproved/revoked members,
fresh email changes, allowlist name synchronization, customized/missing preferences,
missing profiles, failed reads/writes, simultaneous first use and different-user attribution.
Task 3 ownership/forged-field scenarios remain executable. Cookie public return shape and
revocation remain covered. `auth-cancellation.test.ts` now covers every new read/write
boundary plus original separate-permission compositions. No arbitrary sleep synchronizes
these tests; explicit deferred gates are awaited and released before teardown.

The original byte-identical policy assertion necessarily changed because Task 4D authorizes
policy optimization. It is replaced with the explicit two-path source-delta check, pinned
historical manifest and behavioral tests above; clinical freeze checks are not relaxed.
The offline network guard and runner are unchanged, including subprocess negative tests
that fail even when blocked exceptions are caught. One development assertion expected a
JWKS abort to throw; SDK inspection showed an error result instead. The final test asserts
null verified data and a nonnull error after controlled completion, not exception suppression.

## I. Cancellation and compiled runtime

No new lifecycle framework was introduced. Signal checks precede new queries and follow
each awaited result; PostgREST uses existing abort-aware queries and fetch. All stages are
serial, leaving no parallel sibling authorization operation running after a failure.
A started non-cooperative mutation can finish after timeout; it remains tracked, and no
later preference/permission operation starts after cancellation. There is no rollback claim.
Local WebCrypto computation cannot be forcibly aborted, but production does not use it;
assessment JWKS cancellation is controlled and awaited. Existing bounded server shutdown
and accounting lifecycle remain unchanged.

Compiled smoke now supplies controlled Supabase wire responses to the actual default
production auth composition instead of replacing the policy with a superficial context.
Copied bundles run outside the repository without Next.js or TypeScript. /health,
/auth/me, /api/impression and /api/review are covered, including model/usage attribution,
Second Look persistence/feedback IDs, denied credentials, concurrent users, changed
permissions, membership revocation, warm zero-write authorization, Auth deadline and
shutdown while verification is pending. Existing compiled provider-disconnect tests remain.
No synthetic fixture is imported into the distributable backend.

## J. Validation, files and source integrity

Final exact commands/counts are recorded additively in TEST_RESULTS.md and
`test-results.json.task4D`. Historical records remain unchanged. The active checker is:

```sh
node scripts/migration-auth-performance-fingerprints.mjs
```

237 production/configuration paths are protected. Exactly two production files changed:
`lib/auth/authorization-policy.ts` (conditional initialization/shared membership projection)
and `lib/auth/bearer-user.ts` (shared production composition/type). No new production
files, dependencies, environment variables, SQL migrations or runtime configuration.
Eight historical manifests are SHA-pinned and byte-identical. The older Task 4C.2 checker
intentionally reports these two auth deviations; original baseline comparison also still
reports historical approved changes and must not be regenerated to hide them.

Other changed/created files:

- Tests: auth-performance.test.ts, jwt-verification.test.ts, helpers/synthetic-jwt.ts;
  auth-cancellation.test.ts, future-bearer.test.ts, boundary-guard.test.ts;
  backend.test.ts and backend/compiled-fixture.cjs (all under tests/migration).
- Tools: scripts/benchmark-auth-offline.ts, scripts/benchmark-jwt-offline.ts,
  scripts/migration-auth-performance-fingerprints.mjs (test/assessment only).
- Evidence: task4d-auth-before.json, task4d-auth-after.json, task4d-jwt-assessment.json,
  task4d-auth-performance-fingerprints.json in this documentation directory.
- Documentation: this document and additive BASELINE.md, API_CONTRACTS.md,
  MIGRATION_ACCEPTANCE.md, TEST_RESULTS.md and test-results.json updates.

Full Review/Impression services, prompts, models, response schemas, Learn/Becqi, taxonomy,
applicability/ranking, price/usage accounting, UUID generation and both Second Look SQL
migrations are unchanged. Shared cookie policy is optimized, but its transport, login,
OAuth callback, browser session, public context and existing route authorization remain.
No Next API handler, standalone route/lifecycle, frontend, RLS or RPC changed.

## K. Deployment requirements and remaining limitations

No deployment, push, commit, Azure provisioning, Auth setting change or production
migration occurred. Task 4D requires no new schema/configuration. Prior Task 4C.1 then
Task 4C.2 migration deployment ordering remains a separate prerequisite to deploying the
existing transactional shared Second Look implementation; those migrations were not run.
Rollback of Task 4D is an application-only reversion of the two auth files, restoring
extra requests/writes; there is no database data reversal or key change.

Before local claims can be approved, establish nonsecret signing/JWKS configuration,
rotation/revocation policy, stable current identity/email membership semantics and required
session/account-deactivation freshness in isolated staging. Do not add direct privileged
Auth-table reads or rotate keys as part of this task. Verify actual Auth ban/deletion/
session termination behavior and a safe failure contract; synthetic Auth rejection only
proves how this adapter handles provider denial. No deployed cryptographic or wrong-project
acceptance guarantee is claimed from mocked /user responses.

Real Supabase/PostgREST request timing, account synchronization, permissions/grants,
concurrent database connections, key revocation and fault behavior need staging validation.
The existing real PostgreSQL transaction-concurrency gate from Task 4C.2 remains pending;
PGlite serializes SQL access. There is no unbounded authorization cache or new lock scope.
An allowlist change during an already-running request can race its initial membership
snapshot, as before; subsequent requests read the current row. Cross-request profile
changes retain existing last-upsert behavior; no new identity mapping was introduced.

The optimized default boundary is ready for scoped Task 4E integration work, keeping
remote verification and fresh membership. Local JWT enablement is not a prerequisite
for that development and is not authorized by these passing offline tests. Task 4E was
not started. Existing clinical requests still traverse Vercel until a separately tested
frontend cutover; this work does not establish a clinical-data boundary or compliance.


## Task 4D.1 security review — mandatory production getClaims activation gate

The checkpoint review confirms that the production dependency composition still calls
`verifySupabaseAccessToken` → explicit `client.auth.getUser(token)`. No production
getClaims call, decoded-JWT identity, automatic key-based strategy selection, claims-mode
environment switch or test-helper import was found. The compiled default-composition
suite exercises /auth/v1/user and current membership under controlled transports.
JWT research remains assessment-only; nothing here proves deployed signing configuration.

A future activation requires ALL of the following before any production change:

1. Verify the actual Supabase project's nonsecret JWT signing configuration.
2. Confirm supported asymmetric signing and JWKS compatibility for the target runtime.
3. Validate issuer, audience, authenticated-user role, expiration and project identity
   against real synthetic accounts/tokens in an approved isolated Supabase staging project.
4. Approve an explicit session-revocation policy, including sign-out, administrative
   termination, account deletion/bans and security-event freshness requirements.
5. Approve how current user identity/email remains authoritative for the email allowlist;
   a signed but stale email claim is insufficient.
6. Preserve next-request active membership and independent developer/mapping revocation.
7. Pass adversarial, cross-user and concurrent-request security tests in addition to
   existing offline coverage; preserve cancellation and bounded shutdown.
8. Measure actual Supabase latency and cold/warm network behavior; synthetic timings
   alone do not justify changing security policy.
9. Document and test rollback to the established explicit getUser verification path,
   including safe behavior when key retrieval/rotation or an Auth dependency fails.
10. Obtain separate developer authorization to enable the new production strategy.

There is no calendar activation date. Task 4D.1 adds no verifier, schema, credential,
Auth configuration, runtime flag, cache or clinical behavior change. Task 4E is not begun.
