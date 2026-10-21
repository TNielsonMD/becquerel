# Task 4F — Standalone Becqi streaming and direct browser integration

## Scope and checkpoints

Authoritative branch: `TNielsonMD/becquerel`, `codex/azure-migration-auth-boundary`. Starting remote commit `3d2879ec3120c2030c26b86a0214dfe70c5d9e89`. WIP preservation commit `c908bbfb9eb92b571eff37adf6b4a4e7a59a0550` was pushed before extended validation and explicitly marked validation pending. Final validation is recorded additively in TEST_RESULTS.md and test-results.json.task4f; historical results/manifests are unchanged. No deployment, main change, production service access, new dependency or SQL migration.

## Architecture and exact contracts

Before: BecqiPanel → relative Vercel `/api/becqi` → cookie authorization → handler → local catalog reply or OpenAI stream → NDJSON parser/paced reveal.

After: BecqiPanel → fixed configured backend origin `/api/becqi`, browser Supabase access token, credentials omitted → existing getUser/member authorization → small Node adapter → shared Next-independent execution → same catalog or OpenAI pipeline → backpressure-aware Node response → same progressive UI. The legacy cookie route delegates to the shared executor; its route file remains byte-identical and has not been retired. No Vercel proxy, rewrite, retry or fallback is introduced.

```mermaid
flowchart TD
  P["BecqiPanel: immutable case and history"] --> T["Direct browser bearer transport"]
  T --> A["Node: fresh getUser and membership"]
  A --> E["Shared Becqi execution and lease"]
  V["Legacy cookie route"] --> E
  E --> R["Existing internal resource lookup"]
  E --> M["Existing OpenAI stream"]
  R --> N["NDJSON bridge with backpressure"]
  M --> N
  N --> P
  E --> U["Tracked terminal usage and ledger"]
```

POST only; no query parameters. Existing strict BecqiRequestSchema,600,000-byte body bound,12,000-character message,20 history messages,24,000 characters/message,32,000 selected history characters and160,000 model-input character budget remain. Exact original case serialization, shown-resource exclusion, session/turn metadata and history selection are protected by parity tests. Session UUID is metadata, never identity. Bearer identity is server-verified; forged identity/body fields are rejected. Existing body reader additionally rejects compressed/malformed transport input before shared tracking; unlike schema failures these transport rejections do not create a Becqi ledger row.

NDJSON union unchanged: delta(text), resources(sources/topics/optional resources), done, error(code/message). Successful events retain original ordering and content. A100,000-byte server frame cap and100,000-character client line/pending cap bound malformed transport; ordinary8,000-token model output and two-card resource responses fit. The parser handles fragmented UTF-8, empty chunks and multiple frames incrementally; rejects malformed/unknown/duplicate terminal/truncated streams, and preserves already displayed text on failure. Empty/whitespace-only provider output now fails safely instead of a blank success; this is an explicit terminal-integrity repair. Error text is fixed/sanitized. No fabricated delta/heartbeat or full-answer buffering.

Before any real frame, provider failures become safe502 JSON and deadlines504 JSON. Once streaming begins HTTP stays200 and a safe error frame terminates failure, never done. Transport/body validation is400/413/415; credentials401, membership403, rate429 with existing Retry-After. HTTP status alone does not establish successful model completion.

## Authentication, CORS and deployment configuration

Production verification remains `getUser(token)` with fresh existing membership policy; no getClaims activation or new authorization cache. Developer and mapping permissions remain independent. Browser transport uses existing `NEXT_PUBLIC_BECQUEREL_API_ORIGIN` validation, fixed path, Authorization, no-store, redirect:error and credentials:omit. Missing/unsafe/same-frontend configuration fails without sending clinical data; there is no relative fallback or automatic whole-request replay. Access tokens remain request-local and are not persisted by Becqi.

Separate `BECQUEREL_BECQI_ALLOWED_ORIGINS` is an exact comma-separated allowlist validated by existing origin policy. Empty default denies cross-origin browser access. POST preflight accepts only authorization/content-type; denies duplicate/unknown headers, unapproved origins and private-network preflight. No wildcard, reflection or credentials authorization. Actual error/stream responses retain CORS. Non-browser requests without Origin still require bearer authorization. Retry-After remains a response header; the UI uses existing safe rate-limit messages rather than automatic retry/countdown.

Provision a staging backend origin and exact frontend origins before enabling this frontend build. Do not point it at Vercel or a proxy. No deployed configuration was changed. Vercel's old handler remains intentionally available to existing releases; stale clients may still send clinical content there. Final endpoint retirement/client-version cutover, remaining relative Review/Impression traffic, sensitive model-pricing backfill and wider boundary verification remain separate tasks. This task does not establish a complete no-PHI-on-Vercel boundary or HIPAA compliance.

## Model, resources, UI and clinical preservation

Prompt, configuration, context/schema/types, request serialization and SQL remain unchanged. Default gpt-6.1-sol,medium reasoning,store:false,max_output_tokens8000,logLevel:off,maxRetries0,240000ms provider timeout remain. No new model calls, search tools or external citation provider. Existing resource intent, canonical matching, ranking, two-item default, exclusions and catalog-derived prose remain; resource-only responses do not invoke the model. Request-local article queries receive cancellation; shared public catalog loading/cache remains shared and bounded by existing page/time limits, not owned by one user.

The rendered Becqi JSX is byte-compared to the starting version, allowing only the user-visibility guard and TypeScript non-null assertion; CSS is byte-identical. Paced reveal, Markdown, resource cards, save/open links, focus/minimize, Stop, Retry, transient shift memory and case snapshot semantics remain. Authentication change now aborts old work and clears old-owner transcript/draft; a visibility guard prevents a one-render prior-owner flash. No transcript is added to localStorage/sessionStorage/database/analytics. Existing session helper only clears obsolete sessionStorage entries. Existing resource saving remains through its original direct Library transport.

Interactive synthetic browser evidence: real React panel and HTTP backend on separate loopback origins; progressive first text before provider completion; case A→B while prior response retains A label; minimize/reopen preserves answer; Stop retains partial and next request succeeds; resource fallback and real catalog topic card; Save shows Saved; account B clears A transcript. Browser fixture network record showed0 frontend API requests and0 unexpected dependency requests. Model pending work was controlled by explicit gates. Existing case/shift/workspace tests cover report updates and navigation mounting; a complete deployed Full Review→Learn→Becqi browser journey and original binary-branding visual QA remain staging gates, not claimed as executed here.

## Backpressure, cancellation, deadlines and shutdown

Existing10s authentication budget is unchanged. Becqi has a separate240000ms post-auth total request budget (includes body/acquire/lookup/stream), with programmatic safe integer override1..240000. Shared executor preserves its existing240000ms generation timer; the outer HTTP deadline bounds total standalone work. Node per-socket inactivity is temporarily set to request budget+1000ms and restored on finish/close; other route deadlines are unchanged. Total lifetime and between-chunk inactivity are different. Microsoft documents approximately240s Linux App Service idle behavior: https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/web-request-times-out-app-service . A silent first token or long gap still requires real ingress validation;240s is not a deployment guarantee. No heartbeat protocol was added.

Node consumes one Web frame at a time and waits for writable drain before another read. Executor awaits Web pull only for the standalone adapter; legacy eager ordering is preserved exactly. Actual slow TCP test pauses the consumer, observes write(false), and confirms provider production stays bounded (<10 of500 offered frames), then disconnects and verifies cleanup. Browser receives first delta while terminal provider gate is closed. Frame size plus Web/Node/OS buffering is bounded; no assertion that TCP buffers are zero.

Disconnect/Stop/deadline abort request-owned work, provider signal, lookup and article queries. The5s lookup race cancels request-owned subsequent work; late lookup remains tracked/observed. No new model starts after observed cancellation. Shared public catalog fetch is not cancelled by an individual waiter. A noncooperative provider can outlive HTTP cancellation: its work remains tracked, its promise observed and new downstream work stopped. No assertion that remote processing/billing stopped.

Graceful shutdown stops admission and drains requests, worker completion, lease cleanup and after-response accounting with existing bounded grace. Forced shutdown aborts requests/closes connections; it cannot forcibly settle arbitrary JS promises or guarantee final accounting before process termination. No new worker/queue or expanded grace. Tracking worker completion separately from deferred accounting avoids finish/accounting deadlock.

## Rate limits and uncertain acquisition

Unchanged service-role RPCs enforce per-verified-user row lock,10/min100/hour500/day defaults (existing validated overrides) and5min active lease. Request UUID differs from conversation session UUID. Cleanup is memoized once per accepted lease. Accepted acquisition is deliberately observed, not treated as rolled back on cancellation; if it returns after disconnect, release runs before any model call. Lost acknowledgement attempts scoped release exactly once and never replays acquire. If acquire commits after cleanup or release fails, the existing5min lease expiry remains recovery; counters are not rolled back. Real multi-instance PostgreSQL contention remains a staging gate; isolated SQL suites validate existing function contracts without a new migration.

## Usage and privacy

Existing trackRequest/AsyncLocalStorage pricing/accounting implementation is reused unchanged. One streaming request establishes pending ledger; terminal outcome waits for execution/release completion; after-response persistence is lifecycle-tracked. Model attempts and returned terminal usage are attributed only to verified user. Known completed/incomplete/failed terminal usage is recorded before abort checkpoint so late known usage is retained; failure remains failure. Missing provider usage is never invented. Resource-only replies create no model cost. Provider errors, case text, transcript, raw tokens and raw provider bodies are not logged or persisted by the added transport. Accounting diagnostics are sanitized; existing operational IDs/metadata remain.

Known uncertainty: provider may bill without delivering terminal usage; process kill can lose in-memory ledger work; accepted database mutations cannot be rolled back by HTTP abort. These require operational monitoring/staging reconciliation, not synthetic token estimates. Future client PHI detection/removal and server enforcement are outstanding. Supabase/OpenAI appropriate agreements, retention/logging configuration and ingress tracing review are separate deployment requirements.

## Validation and source integrity

Starting offline baseline was1157 tests+4 assertion scripts. Task4F exact final counts and newly executed commands are in TEST_RESULTS.md and test-results.json.task4f. Original cookie handler is loaded from immutable3d2879e and compared for model/resource/empty-resource/provider-failure/rate/validation; JSX/body/CSS preservation is independently checked. Clinical prompts, schemas, model settings, auth policy, Review/Impression/Learn/Second Look persistence/SQL/pricing are untouched.

Latest additive checker: `node scripts/migration-becqi-fingerprints.mjs`:275 protected paths,15 byte-preserved historical manifests,16 reviewed production/tooling/fixture paths. Historical comparators are retained and may intentionally report approved later changes. The new comparator rejects unrelated clinical/auth/SQL drift, deletion, addition and broadened exceptions. Browser AST allowance remains11 sites: one relative Becqi call replaced by one fixed direct transport; no other destination accepted. No old manifest was regenerated.

Production deltas: backend/src/app.ts; new backend/src/routes/becqi.ts and backend/src/streaming.ts; components/BecqiPanel.tsx; new lib/becqi/execution.ts/browser-transport.ts/stream-contract.ts; lib/becqi/handler.ts/internal-resources.ts/rate-limit.ts/service.ts/stream-client.ts; lib/resources/search.ts. Tooling: scripts/migration-offline.mjs; new scripts/migration-becqi-fingerprints.mjs; reviewed known-browser-calls fixture. Tests include real listening/backpressure/deadline/cancellation/accounting, real installed SDK copied-distribution streaming, immutable parity, parser/browser transport and interactive fixture. Two existing unknown-route assertions now check Becqi405 and retain unknown/trailing-slash404.

Source build uses the existing isolated frontend helper with synthetic environment/fonts/pixels because connected UTF-8 GitHub transport cannot materialize four large binary branding blobs. Committed blob identities remain unchanged; real branding screenshot comparison is not claimed. No generated artifacts/env files staged. No dependency installed.

## Rollout/rollback and readiness

Independent code is ready for staging integration. Validate deployed Azure first byte/inter-chunk behavior, buffering/compression, browser CORS/token freshness, resource saving, multi-user rate locks, process drain, provider cancellation and real time-to-first-token. Keep raw clinical bodies out of ingress/APM logs. Multi-instance catalog caches are independent; limits/leases remain database-global. Rollback the backend/frontend release together using previously reviewed independent-backend artifacts; after clinical boundary cutover never restore a Vercel clinical fallback. Current branch is development only. Task4G was not begun.
