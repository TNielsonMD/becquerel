# Task 4E.2 — Learn SSR boundary and browser transport

Starting remote: `8e63090a2b0f9df81c0f14c264cd6bab0d028231`, branch
`codex/azure-migration-auth-boundary`. Fresh implementation from that committed
source; no previous uncommitted Task 4E.2 files are used.

## Implementation checkpoint — validation pending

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

Root TypeScript and diff checks passed at this WIP checkpoint. Regression tests,
source-delta records, two offline runs, compiled HTTP and frontend build checks
remain pending; this checkpoint is not the final validated release.
