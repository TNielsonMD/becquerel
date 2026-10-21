# Task 4E.2 — Learn SSR boundary and browser transport

Starting remote: `8e63090a2b0f9df81c0f14c264cd6bab0d028231`, branch
`codex/azure-migration-auth-boundary`. Fresh implementation from that committed
source; no previous uncommitted Task 4E.2 files are used.

## Implementation and configuration

Revisions SSR retains cookie authentication, preferences, saved identifiers and
eligible tab selection. It no longer reads the topic value, resolves Learn,
retrieves suggested reading, or passes generated Learn content as initial props.
Both deep links and ordinary case-linked Learn loading use a browser-only
transport directly to the standalone backend. No Vercel fallback/proxy is added.

Public frontend build configuration: `NEXT_PUBLIC_BECQUEREL_API_ORIGIN`, an
explicit HTTPS backend origin. Missing/invalid/same-frontend-origin configuration
fails closed. HTTP is permitted only for explicit loopback development origins.
The existing Supabase session supplies the access token; requests use bearer
Authorization, Content-Type, credentials omit, no-store, redirect error and an
AbortSignal. The body contains only canonical topicKeys. No new token storage or
refresh implementation is added. Backend getUser/membership remain authoritative.

Server configuration: `BECQUEREL_LEARN_ALLOWED_ORIGINS`, comma-separated exact
origins (at most 16). Only Learn permits OPTIONS/POST with Authorization and
Content-Type. Preflight performs no auth/database/model/accounting work. No
credential allowance or origin wildcard is used. Nonbrowser requests still need
bearer auth. No other endpoint receives new CORS permissions.

Per-mounted-workspace state rejects responses after user/case/topic/mode/enabled/
tab/navigation changes. Deep links override restored case content; only case-linked
Learn enters the existing transient workspace snapshot. Equivalent loads are
coalesced, errors require explicit retry, and cancelled results cannot restore
obsolete content. Strict Mode's immediate effect re-setup retains one active
request. No Learn service, prompt, model, response schema, pricing, SQL, bearer
verification, shared-generation deadline or persistence semantics are changed.

The 180-second HTTP and independent shared-generation deadlines stay unchanged.
Provider work may outlive logical cancellation; creator-only late accounting and
bounded shutdown retain Task 4E.1A's documented limits.

## Privacy and deployment limits

The original topic query still reaches Vercel/CDN/edge request handling, history
and potentially referrers or telemetry. SSR removal does not eliminate that URL
exposure. No PHI scrubber or compliance claim is made. The legacy Vercel Learn
handler is unchanged for old clients. Other relative clinical/search/saved-resource
requests remain separate migration work. This is not a production cutover.

Before deployment, approve matching frontend/backend origin configuration, run
real-browser navigation/session/CORS checks and staging ingress/latency validation,
and review remaining telemetry/PHI/stale-client pathways. No infrastructure,
secrets, frontend environment values or deployed configuration were modified.

The implementation was preserved before lengthy validation in WIP commit
`f0a388bf8b605ca6a9f954d009d67d6ded324a1a`. Final newly executed validation:
661 tests plus four assertion scripts passed in each of two offline runs;
402 migration tests, 234 backend tests, root/backend TypeScript, backend build,
compiled HTTP tests and the isolated frontend production build passed.

## Detailed boundary review

The page's saved-topic and saved-article reads remain scoped by verified user ID.
Their identifiers and preferences still traverse Vercel intentionally. The shell
retains its existing 401/403/login/error redirects. Deep-link topics are parsed
inside a client effect; no educational data is serialized into `initialLearn`.
A malformed or duplicate topic query fails before transport. A valid missing
canonical topic uses the unchanged cache-first backend resolver. The interface
retains cards, saved controls, reading links, search, loading skeletons, and an
explicit sanitized error/retry affordance.

```mermaid
flowchart TD
  V["Vercel shell: auth, preferences, saved IDs"] --> B["Browser workspace"]
  B -->|"Bearer token and topicKeys"| A["Standalone Learn API"]
  A --> S["Supabase membership, cache, accounting"]
  A --> L["Existing Learn generation and readings"]
  L -->|"Complete JSON"| B
```

Previously the page interpreted a topic and performed cache/generation/reading
work during SSR; ordinary Learn also fetched Vercel's relative `/api/learn`.
Neither path remains in the new page/client. The legacy API handler itself is
unchanged for stale clients. No rewrite, proxy, fallback or server action was added.

## Browser session and state semantics

The token is read from the existing Supabase browser client for each load. Missing,
expired, unavailable or different-user sessions cannot send a successful Learn
request. A second session check rejects a response crossing an account change.
Browser user ID is only a stale-result guard; no user/role field is transmitted.
The server continues to call getUser(token) and freshly enforce membership.
No browser refresh-token handling or login changes were introduced.

The mounted hook owns the coordinator, AbortController and error/loading state.
Identity includes user, case/request generation, source and topic list; publication
also requires the current mode, enabled flag, tab and mounted state. Context changes
reset intent and cancel old work. Explicit deep links take precedence over restored
case content. Only case-linked data enter the existing user-scoped transient memory.
Repeated tab clicks preserve deep-link intent. Equivalent in-flight loads coalesce;
completed/error targets do not auto-retry. Explicit retry uses the same transport.
Strict Mode cleanup uses a microtask lease to retain immediate effect re-setup,
while genuine unmount marks the workspace inactive immediately and aborts its wait.

Browser cancellation cannot promise provider rollback. Server same-topic sharing,
creator-only usage attribution, actual late usage recording, 180-second HTTP and
shared-generation deadlines, post-response tracking and shutdown are unchanged.
No raw report, chat, JWT, provider body or educational content is logged by the new
transport. The old Learn-only client timing console summary was removed; server
latency traces remain available through exposed safe response headers. UUIDv4
creation for existing clinical requests is byte-for-byte unchanged.

## CORS and failure handling

Origins must be exact serialized origins without trailing slash, credentials,
path, query, fragment or wildcard. Missing server allowlist denies browser origins.
OPTIONS is handled before authentication or any clinical effects. It permits POST
with Authorization/Content-Type only, returns 204/no-store and appropriate Vary
headers, and does not enable credentials. Null/unapproved origins fail without
reflection. Approved-origin 400/401/403/504 and success responses retain CORS headers.
Other endpoints have no new CORS allowance. Origin-less nonbrowser requests remain
bearer protected. CORS is a browser policy, not an ownership or authorization check.

HTTP 401/403/504, unreachable backend/CORS, malformed response and generation errors
produce stable safe messages. There is no fallback to Vercel, no automatic full
request retry, no redirect forwarding, and no response-body diagnostic disclosure.
Missing public API configuration intentionally makes Learn unavailable until a
proper frontend build is deployed with an approved backend origin.

## Regression and source evidence

See TEST_RESULTS.md and `test-results.json.task4E2` for newly executed final results.
The source checker `node scripts/migration-learn-ssr-fingerprints.mjs` protects 243
paths and all ten historical manifests. Its exact ten-path overlay includes eight
production paths plus the test runner and browser destination inventory. The
inventory removes exactly one relative Learn call and adds exactly one absolute
configured Learn call; every unrelated request fingerprint is retained.

The Task 4C.1 test formerly froze the entire component. It now freezes the complete
unchanged UUID generator function, retaining existing crypto/UUID and server source
assertions. This permits the authorized Learn UI change without relaxing identifier
semantics. All SQL, auth, Learn service/model/schema/cache/reading, clinical service,
pricing, Review/Impression/Becqi production source remains unchanged.

The cloud checkout was created from the Git object cache for the exact GitHub-
verified commit/tree, without copying uncommitted source. Direct Git HTTPS has no
CLI credentials; publication uses the connected GitHub API with an expected-head
lease and no force. Four large branding assets and 25 historical output files are
unmaterialized in this checkout and remain untouched in the committed tree. The
UTF-8 connector could not retrieve those large binary assets. The isolated Next
build therefore supplies valid synthetic branding pixels and mocked font responses
only inside a temporary build copy. It validates source compilation/type checking,
not branding asset appearance. No placeholders or generated distributions are staged.
The first synthetic image was invalid and the first frontend build failed; the
fixture was corrected before the final build. No application code was changed to
suppress that failure.

Real cloud-browser navigation to the isolated fixture failed with
ERR_CONNECTION_REFUSED. Automated raw HTTP/CORS tests are not browser-enforced CORS
proof. The retained browser fixture mounts the actual workspace in React Strict
Mode using synthetic auth and provider/database transports, with test-only Next
navigation adapters; it needs accessible/forwarded loopback ports. No successful
mounted-browser or deployed Next navigation run is claimed.

## Rollout and remaining acceptance gates

1. Review/approve this branch; do not merge or deploy automatically.
2. Separately deploy and validate the standalone backend in staging.
3. Approve exact frontend CORS origins and build the staging frontend with the
   matching HTTPS API origin. No existing production values were changed here.
4. Verify real browser OPTIONS/POST, sign-out/refresh/account switch, deep-link
   hydration/Next navigation, tab/mode/case transitions, Strict Mode, retries,
   saved controls, report preservation and Becqi persistence.
5. Validate Azure ingress, actual provider latency, multi-instance cache behavior,
   browser CSP and dashboard logging/analytics/PHI controls. Repository config has
   no connect-src/CSP setting; deployed edge configuration remains unverified.
6. Plan legacy route/stale-client retirement and removal of unnecessary Vercel
   credentials under a separate cutover task. Old clients still reach Vercel Learn.

Rollback is a reviewed application release rollback with matching frontend/CORS
configuration, not an automatic clinical proxy. No database rollback is needed.
Task 4E.3 is not implemented. PHI safeguards, complete clinical-data isolation and
compliance validation remain subsequent phases.


## Validation anomaly retained

An earlier migration-only run reported a timing failure in the unchanged actual
SQL lost-response tests (232 backend passes, one reported failure out of 234; the
filtered log also named the subsequent standalone case). It overlapped other
build work. Contention is a possibility, not an established root cause. No SQL,
test assertion, timeout or production logic was changed to suppress it. Both full
offline runs and a subsequent sequential verbose migration run passed these same
tests. Retain this as a CI repeatability observation; investigate if it recurs.
