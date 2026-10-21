# Task 4E.1 — reconstructed standalone Learn integration

**Final local validation complete: 582 tests + four scripts, twice; ready for review.**

Starting checkpoint: `75d6497520a5e2b6356324733d7d19e5db987a47`, branch
`codex/azure-migration-auth-boundary`, repository `TNielsonMD/becquerel`.
This is an authorized reconstruction of work lost before commit, not a recovery
of the lost source files. The starting tree was retrieved through the connected
GitHub app with Git object hashes verified. No older migration work was rebuilt.

## Architecture and contract

`backend/src/app.ts` admits `POST /api/learn` through the existing bearer adapter,
active-membership policy, request controller, work tracker and response scheduler.
The production verifier remains explicit `getUser(token)`. No getClaims activation,
new frontend destination, OAuth change, CORS policy, environment secret or migration.

`backend/src/routes/learn.ts` uses the existing strict `LearnRequestSchema`:
`{ topicKeys: string[1..4] }`, each key 1..120 characters, no extra fields.
Canonical-key validation, aliases, deduplication, ordering and topic merging remain
in the shared resolver. Node bodies are bounded at 16 KiB, including chunked bodies;
existing Review/Impression body defaults remain 1 MiB. Auth precedes body consumption.
Content type behavior remains compatible with legacy Request.json().

The response is complete JSON `{ topics, cache: { hits, misses }, suggestedReading }`
with `Cache-Control: no-store, max-age=0`. Ordinary generation/validation errors retain
the legacy sanitized 400 message. Body limits/encoding use existing 413/415 conventions;
HTTP and shared-generation deadlines use safe 504 codes. No streaming is introduced.

```mermaid
flowchart TD
  R["Authenticated Node Learn request"] --> C["Seed / process memory / durable lookup"]
  C -->|miss| P["Per-topic shared generation"]
  P --> S["Validate and cache canonical topic"]
  C -->|hit| M["Existing merge and topic order"]
  S --> M
  M --> Q["Fresh mapping permission and suggested reading"]
  Q --> J["Complete JSON response"]
```

Suggested reading preserves RadioGraphics catalog checks, parallel topic search,
1536-dimensional embeddings, search RPC arguments, abstract excerpts, deduplication,
Radiopaedia normalized matching/candidate upserts/statuses and existing fallbacks.
Mapping-management permission is re-read after resolution, as in the Vercel route;
developer permission does not imply mapping privilege. Optional signals reach the
repository fetches, model/embedding requests, PostgREST queries and mapping transport.
Cancellation is rethrown instead of turning into new generation or fallback queries.
Started reading siblings are observed before accounting is released.

The original model, prompt, low reasoning effort, structured-output schema, store=false,
SDK retry/timeouts and usage/pricing implementation remain unchanged. A source-hash
normalization test proves the model adapter differs only by optional cancellation.

## Shared work, accounting and shutdown

See [LEARN_DEADLINE_HARDENING.md](LEARN_DEADLINE_HARDENING.md). The creator retains
its existing AsyncLocalStorage model usage attribution; joining requests record their
own HTTP event but no duplicate model usage. Node accounting waits for the creator's
actual generation promise, including late provider completion. Missing totals remain
null and no estimated usage is invented. Existing usage/pricing code is untouched.
The existing post-response scheduler tracks the accounting task in application work;
shutdown retains its existing 15-second grace and forced-exit policy.

## Compatibility and scope boundary

Legacy callers without a signal/lifecycle retain their existing unbounded resolver
contract. The Next.js Learn handler, Revisions SSR, frontend calls, auth helpers,
Review/Impression handlers, Second Look identity/atomic persistence and all SQL remain
unchanged. Vercel Revisions server rendering can STILL retrieve/generate Learn content.
The clinical boundary is incomplete until separately approved Task 4E.2 and frontend
cutover work. No frontend has been redirected and nothing has been deployed.

Deduplication is process-local, not distributed. If a legacy and managed caller share
one process, the existing entry retains its creator's lifetime policy; the independent
Node process does not execute the Next.js handlers. Multi-instance duplication and
cache consistency remain staging considerations, not a new queue/cache design here.

## Validation evidence

The freshly executed starting baseline is **496 tests + four standalone scripts**,
zero failures/skips/TODOs, Node 24.19.0/npm 11.9.0. Historical 557/59/196 results refer
to the lost workspace and are not claimed as rerun evidence.

Initial reconstructed backend validation: **208 passing tests**, including **71 new
Learn HTTP tests**; targeted lifecycle/auth/source guards: **39 passing tests**.
These initial counts preceded additional invalid-configuration cases. Final full-suite
counts and commands will be appended in TEST_RESULTS.md and test-results.json.
At the initial checkpoint, full double-run validation is explicitly **pending**.

Tests compare legacy and listening Node status/body/cache headers, provider parameters,
request accounting, token usage and mapping behavior. Only generated correlation IDs,
ledger times and equivalent mapping IDs/save keys are normalized. Clinical/educational
content, cache metadata, ordering, privileges and model settings are compared exactly.
Actual compiled artifacts are copied outside the repository and exercised without
Next.js using controlled Supabase/OpenAI wire responses. No live service is involved.


## Final validation and reviewed file scope

Initial WIP validation above is historical. Final: 85 targeted Learn tests; 212 backend;
372 migration/backend; 582 offline + four scripts twice; five selected compiled tests.
Root/backend TypeScript, explicit build, 238-path comparison and diff check pass.
Full commands, machine results and staging limitations are in TEST_RESULTS.md.

| Production file | Authorized change |
| --- | --- |
| `backend/src/routes/learn.ts` | New complete-JSON adapter, body bound, fresh mapping permission, creator-work accounting |
| `backend/src/app.ts` | Learn admission and independent 1..180000-ms deadline options; existing lifecycle reused |
| `backend/src/clinical/body.ts` | Optional smaller limit, existing 1-MiB default preserved |
| `lib/learn/service.ts` | Managed shared work, independent waiters/deadline, observation and cleanup |
| `lib/learn/topicRepository.ts` | Optional signal and cancellation checkpoints |
| `lib/ai/learn.ts` | Optional model signal only; original normalized source hash matches |
| `lib/learn/suggestedReading.ts` | Optional signal and draining already-started siblings |
| `lib/radiographics/embedding.ts` | Optional model signal/checkpoints, original embedding parameters |
| `lib/radiographics/search.ts` | Optional embedding/PostgREST cancellation, original search arguments |
| `lib/radiopaedia/topicMapping.ts` | Optional resolver cancellation; original normalized source hash matches |

Test changes: new `tests/migration/learn-backend.test.ts`, `learn-lifecycle.test.ts` and
`backend/compiled-learn-fixture.cjs`; updated `auth-cancellation.test.ts`,
`boundary-guard.test.ts`, `impression-backend.test.ts`, `review-backend.test.ts`.
Tooling: updated `scripts/migration-offline.mjs`; new `migration-learn-fingerprints.mjs`.
Documentation: this document, LEARN_DEADLINE_HARDENING.md, BASELINE.md, API_CONTRACTS.md,
MIGRATION_ACCEPTANCE.md, TEST_RESULTS.md, test-results.json,
task4e1a-learn-fingerprints.json and task4e1a-learn-synthetic-timing.json.
No other production sources, dependency files or historical manifests changed.
