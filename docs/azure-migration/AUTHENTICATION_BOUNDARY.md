# Task 3: server-only bearer authorization boundary

## Status and transport separation

Implemented locally; not connected to existing HTTP handlers. No Azure server,
resources, deployment, CORS, DNS or frontend destination change exists. All current
Vercel routes, OAuth callback, cookies, proxy and browser sessions retain their
existing entry points. No deployed authorization validation was performed.

- Cookie: `requireAuthorizedUser()` in `lib/auth/authorized-user.ts` calls the
  existing cookie client's `auth.getUser()` and then `ensureAuthorizedProfile()`.
- Bearer: `requireBearerAuthorizedUser(header)` in `lib/auth/bearer-user.ts` parses
  the Authorization value, calls the configured Supabase Auth `getUser(token)`,
  then calls that **same** `ensureAuthorizedProfile()` implementation.
- Shared policy: `lib/auth/authorization-policy.ts` contains the previous types,
  defaults, AuthorizationError and provisioning function. The function body is
  byte-identical to its pre-Task-3 implementation; a frozen hash test protects it.
  The cookie module re-exports the existing public contract and keeps its response
  mapper and authentication function unchanged.

Future server composition passes `request.headers.get('authorization')`. Only the
header is accepted; request bodies, cookies, URLs and role/user-ID fields are never
credential sources. The optional dependency object is a server-composition/test
interface, never caller-controlled input. Defaults always select production code;
there is no mock-mode runtime switch in this boundary.

## Verification, credentials and request isolation

Conservative RFC 6750 bearer syntax is case-insensitive for the scheme, requires
one separating space, accepts token characters only, and bounds the entire header
to 16 KiB. Missing/empty values, extra whitespace, unsupported schemes, commas,
merged duplicate credentials and control characters fail before verification.
A syntactically plausible but invalid token is submitted to Auth for verification;
no JWT decoding or caller identity inference is used.

The installed SDK's `GoTrueClient.getUser(jwt)` explicitly calls `/user` with the
presented JWT (node_modules/@supabase/auth-js/src/GoTrueClient.ts:3223–3255).
A new client per verification uses the existing `publicSupabaseConfig()` URL and
publishable/anon key with persistence, refresh and URL-session detection disabled.
It calls `auth.getUser(token)` without `setSession`, session storage or refresh
tokens. There is no module-level user/token state or authorization cache.

No new environment variables or credentials were introduced. Required existing
variables are NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or
NEXT_PUBLIC_SUPABASE_ANON_KEY), and SUPABASE_SERVICE_ROLE_KEY for the existing
policy's database operations. Optional SUPABASE_URL remains the admin URL override;
the bearer verifier fails closed if its origin differs from the public Auth URL.
Custom domains referring to the same project but with different origins require a
reviewed configuration decision before integration. Missing/mismatched configuration
is an internal 500, not a credential rejection. No environment files were edited.

The service-role key authenticates only existing privileged REST operations, never
user identity. A wire test exercises the default production composition through
Auth and REST doubles, checks the public key/token on Auth and confirms the user
token is not forwarded to REST. No token is added to the trusted context, logs,
URLs, database writes, analytics or error payloads. Internal context includes the
existing Supabase User object; user_metadata must never become permission policy.
Do not serialize the whole internal context or arbitrary caught stack traces in
future HTTP responses.

## Membership, provisioning and permissions

Each request rechecks normalized verified email against active allowed_users.
Unapproved/inactive users fail before provisioning. Existing profile upsert by
verified user.id, preference ignore-duplicates insert, saved preference read,
defaults and error behavior are preserved. No uniqueness constraint, migration,
RLS policy or RPC was changed. These writes are not a new transaction: a later
provisioning error can leave an earlier profile/default write, but grants no access.

`BearerAuthorizedUser` extends the current AuthorizedUser with separate server-
resolved `canManageSecondLookCatalog` and `canManageRadiopaedia` permission flags.
The adapter reuses the actual existing catalog and mapping permission helpers;
no flag policy is copied into a second implementation. Those helpers independently
recheck active allowlist membership and return false on database errors. Thus a
permission lookup error denies that privilege, while a thrown dependency error
fails the boundary with 500. Lookups run sequentially so a failed authorization
cannot leave a sibling permission query pending.

`requireBearerPermission()` denies a missing privilege with 403. Developer access
never grants mapping access or vice versa. New contexts reflect revoked permission
and disabled membership. A context is an authorization snapshot for one request,
not permission to cache identity between requests; an already executing request
is not retroactively cancelled by a membership change.

`requireBearerResourceOwner()` compares the verified user ID with an owner ID
loaded from server-side resource state. It is preparatory: future handlers must
still load/check ownership, preferably with user-scoped predicates. Never pass a
caller-supplied owner value to this guard. Service-role capability bypasses RLS
and does not authorize application-level cross-user access.

Existing saved topics/articles use verified ID predicates, exposure interaction
reads filter user_id, feedback supplies verified p_user_id to the ownership RPC,
and developer/mapping routes retain their distinct gates. Their existing route/
PGlite tests remain unchanged and passing. No endpoint has migrated to bearer yet.

## Safe errors for future integration

| Category | Status | Meaning |
|---|---|---|
| missing_credentials | 401 | Absent/empty Authorization value |
| malformed_credentials | 401 | Unsupported/ambiguous/oversized header |
| invalid_token | 401 | Auth API 400/401/403/422 denial, or missing/unusable verified user |
| membership_denied | 403 | Verified identity without active approval |
| permission_denied | 403 | Missing privilege or mismatched resource owner |
| provider_unavailable | 503 | SDK retryable error, Auth API 429 or 5xx |
| authorization_failed | 500 | Unexpected verifier/configuration error, provisioning/database error or thrown permission lookup |

Messages are always `Access unavailable.` and the error object retains no raw
provider error, token, SQL, credentials or session. No HTTP handlers are changed;
the future adapter must map only stable code/status/message, not the stack. The
existing cookie response mapper and its 401/403/500 contract are unchanged.

## Node portability

The actual import graph imports no Next/React runtime module. A child Node process
imports and invokes the real boundary with controlled verification/policy callbacks,
no Next mocks, and asserts the loaded module graph contains no next/react/react-dom.
Existing permission helpers pull in server-only catalog/taxonomy utilities but no
Next request runtime. No clinical generation executes on import.

Validated launch pattern (Node v24.21.0; installed tsx; existing path aliases):

```sh
node --conditions=react-server --import tsx <future-server-entry.ts>
```

`--conditions=react-server` selects the installed server-only package's server
export. Plain Node without that condition intentionally trips its client-import
marker; a future compiled server may instead handle that marker at build time.
This task creates neither that server nor its build pipeline. Other production
Node versions/compilation output require integration validation.

## Evidence and remaining gates

All eleven original requirements are executable offline, plus defensive cases.
The original caller-ID requirement's proposed 400 is a downstream strict-body-
validation contract: this header-only adapter ignores the body and derives identity
only from Auth. Its test verifies identity/provisioning/permissions cannot change.
The clinical-activity test checks a server-loaded synthetic owner's denial through
the real ownership guard; it does not claim an unimplemented HTTP endpoint exists.

Expired/wrong-project/invalid-signature/revoked-user tests exercise controlled
verifier denial through the real adapter. They prove fail-closed application behavior,
not cryptographic verification or deployed revocation guarantees. SDK wire tests
prove the actual SDK method/URL/credential handling with in-memory transport only.
There are zero TODO markers; the following independent deployment gates remain:

1. Authorized nonclinical staging checks against the configured Supabase project:
   genuine expired, malformed-JWT, invalid-signature, wrong-project and disabled/
   revoked-session tokens; verify actual Auth revocation semantics and availability.
   Do not assume all previously issued access JWTs cease working immediately after
   logout/revocation. Fresh allowed_users membership remains independently enforced.
2. Future HTTP adapter rejects duplicate raw Authorization fields before Node's
   header normalization can discard them; Web Headers merged duplicates already fail.
3. Map errors safely, load/filter resources with verified user IDs, use independent
   permission gates and validate strict request schemas before privileged operations.
4. Add request deadlines/cancellation and safe operational telemetry when integrating
   the HTTP server. This boundary does not add provider timeout/retry policy.
5. Validate compiled imports, TLS, origin policy/CORS, listening-server concurrency
   and actual staging database behavior before any production connection/cutover.

## Source evidence

Original source-fingerprints.json is unchanged. Historical `npm run baseline:check`
now deliberately exits 1 for exactly authorized-user.ts and the two new auth files.
The explicit `task3-auth-fingerprints.json` overlay records their reviewed hashes
and the hash of the untouched original manifest. Run:

```sh
npm run baseline:check                         # expected historical auth-only diff
node scripts/migration-auth-fingerprints.mjs  # required success
```

The second command compares every production/configuration path, permits exactly
three reviewed auth hashes, and detects unrelated modifications, additions and
deletions. Mutation tests protect its rejection behavior. It does not regenerate
or replace the historical manifest. Never update the original to hide drift.


## Task 4A integration update

The bearer adapter is now used by the independent local Node GET /auth/me endpoint.
The adapter and shared policy themselves remain unchanged. Raw incoming duplicate
Authorization fields are rejected before the adapter. The compiled Node artifact
has been executed without Next or tsx using the documented server-only condition.
Current Vercel routes still use cookies. No frontend, Azure or deployed Supabase
validation has changed; see NODE_BACKEND_FOUNDATION.md for the exact HTTP contract,
authentication deadline and remaining downstream cancellation/integration limits.

## Task 4A.1 cancellation amendment

Bearer authentication now accepts an optional request-scoped AbortSignal. Supabase
Auth uses a per-client custom fetch; PostgREST uses both transport and query signals
to cancel requests/retry waits. Shared policy and independent permission helpers
check between stages. No-signal cookie callers retain their existing transport and
policy. Cancellation yields sanitized authentication_cancelled/503; HTTP deadline
keeps authentication_timeout/503. Already dispatched mutations may commit and cannot
be rolled back by abort. See CHECKOUT_AND_AUTH_MAINTENANCE.md for exact limits/tests.

## Task 4B integration status

The new local standalone POST /api/impression now composes this unchanged bearer
adapter with the existing clinical service. Verified authUser.id alone attributes
accounting. Existing Vercel handlers still use their unchanged cookie pathway.
Request cancellation extends through the clinical pipeline using the same controller;
accounting is tracked separately so disconnect does not erase recorded usage.
No authentication policy, credential configuration or browser session changed.

## Task 4C integration status

Standalone Review now uses the same unchanged bearer identity and active membership
policy as Impression. Verified authUser.id owns events, exposures, utility and accounting.
No auth implementation, getUser verification, permission/provisioning behavior or cookie
semantics changed. Auth optimization remains Task 4D. Caller trace IDs are operation
metadata and never identity proof; existing global collision behavior is documented.
