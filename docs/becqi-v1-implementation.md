# Becqi v1 implementation and validation

Branch: `codex/becqi-v1`. Implementation prepared for review; production deployment and remote database migration application have not been performed. The two pre-existing untracked Review latency files were left untouched.

## 1. Architecture

Revisions derives a shared `ActiveCaseContext` from existing workspace state. The persistent Becqi component snapshots that context at submission, sends a bounded recent transcript to authenticated `POST /api/becqi`, and displays normalized text events from a stateless OpenAI Responses stream. The existing usage ledger/pricing, Developer console, Member Management and Library are extended. Becqi has no workspace mutation callbacks or model tools. Review/Impression/Learn prompts, services, schemas, cache and Second Look feedback are unchanged.

The right column now composes Impression followed by Becqi. Moving Impression out of RevisionsPane keeps Becqi mounted across Full Review/Impression Only changes. Revisions is hidden while Learn is selected so a running stream can finish without losing state. Whole-report replacement clears prior case results to prevent cross-case context contamination; clearing the editor also ends the active case. Existing nonstreaming request timing is preserved in the shared tracker.

## 2. Files created

```
app/api/becqi/route.ts
components/BecqiAnalytics.tsx
components/BecqiMarkdown.tsx
components/BecqiPanel.tsx
docs/becqi-v1-implementation.md
latency-results/becqi-latest.json
latency-results/becqi-latest.md
lib/becqi/config.ts
lib/becqi/context.ts
lib/becqi/handler.ts
lib/becqi/prompt.ts
lib/becqi/rate-limit.ts
lib/becqi/resources.ts
lib/becqi/search.ts
lib/becqi/service.ts
lib/becqi/session.ts
lib/becqi/stream-client.ts
lib/becqi/types.ts
lib/case-context/derive.ts
lib/case-context/schema.ts
lib/case-context/types.ts
lib/case-context/use-active-case.ts
lib/privacy/prepare.ts
scripts/benchmark-becqi.ts
supabase/migrations/20261005100000_becqi.sql
supabase/migrations/20261005101000_becqi_console.sql
tests/becqi/api.test.ts
tests/becqi/context.test.ts
tests/becqi/database.test.ts
tests/becqi/fixtures.ts
tests/becqi/resources.test.ts
tests/becqi/session.test.ts
```

## 3. Files modified

```
.env.example
README.md
app/api/saved-articles/route.ts
app/api/saved-topics/route.ts
app/globals.css
app/profile/layout.tsx
app/revisions/page.tsx
components/BecquerelApp.tsx
components/ConsoleChart.tsx
components/DeveloperAnalytics.tsx
components/DeveloperConsoleShared.tsx
components/DeveloperCosts.tsx
components/DeveloperSystem.tsx
components/MemberAnalytics.tsx
components/MemberAnalyticsList.tsx
components/ProfileLibrary.tsx
components/ReportEditor.tsx
components/RevisionsPane.tsx
lib/developer-console/data.ts
lib/developer-console/metrics.ts
lib/developer-console/types.ts
lib/member-analytics/data.ts
lib/member-analytics/metrics.ts
lib/member-analytics/tracking.ts
lib/member-analytics/types.ts
package-lock.json
package.json
```

## 4. Database migrations

- `20261005100000_becqi.sql`: extends `member_api_requests` with feature/configuration/context/session operational metadata and safe failure categories; creates a privileged, RLS-protected per-user timestamp/lease limiter; extends existing saved articles with `paper`, public DOI and journal fields.
- `20261005101000_becqi_console.sql`: updates the existing privileged `developer_console_snapshot` RPC with Becqi usage, sessions, tokens, context shares, rate-limit failures, stream latency percentiles, economics and bucketed trends.

Both migrations executed successfully against isolated PostgreSQL through PGlite. They must be applied in order before production deployment. No remote database was mutated. No new chat, answer, report, or case-history table exists.

## 5–6. Environment and exact model configuration

| Variable | Default |
| --- | --- |
| `OPENAI_BECQI_MODEL` | `gpt-6.1-sol` |
| `OPENAI_BECQI_REASONING` | `medium` |
| `BECQI_WEB_SEARCH_MODE` | `disabled` |
| `BECQI_RATE_LIMIT_PER_MINUTE` | `10` |
| `BECQI_RATE_LIMIT_PER_HOUR` | `100` |
| `BECQI_RATE_LIMIT_PER_DAY` | `500` |

Becqi uses independent model variables, Responses API streaming, `store: false`, no persistent Conversations or previous_response_id, no model tools, 8,000 maximum output tokens and a 240-second request deadline. Allowed reasoning values are low, medium, high, xhigh, max. Existing MOCK_AI behavior is supported and explicitly labelled in the UI; the benchmark forces real model calls. Existing centralized GPT-6.1 Sol pricing was present and reused without a separate pricing implementation.

## 7. Active Case Context

Neutral modules in `lib/case-context` reuse SecondLookItem, ReportEdit, reconciliation alerts, Review mode, study classification and canonical topic descriptors. The context contains original/current report state, displayed or manually updated impression and only review fields actually available. Impression Only is partial; no missing Second Look, edits, associations or teaching material is synthesized.

Each case has a random UUID, an initial version of one and monotonic increments on material changes. Stable renders do not increment the version. Applied edits/Apply All, manual report changes and new Review results update the derived snapshot. Full-report paste replacement, empty-editor transitions and mode resets end or replace the active case. A rerun on the same case preserves its ID. The context stays in client memory. Each message records only local case ID/version metadata, and an in-flight question retains its original snapshot when the workspace changes.

## 8. Conversation bounds

The current question is always preserved (maximum 12,000 characters), with the complete controlled case serialization. Recent history is limited to 20 messages and 32,000 characters within a total input budget of 160,000 characters. Old turns are removed first. An oversized current case is rejected with a useful 413 error rather than silently truncating a report. Historical case labels and explicit current-case priority in the prompt protect against old-case bleed. Report text is explicitly treated as untrusted data. The shared request-preparation boundary enforces a 600,000-byte transport limit and is ready for a future shared privacy processor.

## 9. Ephemeral history

`sessionStorage` is scoped to authenticated user and browser tab. It restores messages after refresh/navigation, marks interrupted streams as stopped, and retains no more than 400 recent messages / approximately 1.5 million serialized characters. New cases do not clear the visible chat. Clear chat asks for confirmation, resets only Becqi, and does not alter report/review/Library or analytics. Closing the browser tab ends its storage lifetime. Storage failure falls back to the current page and displays a warning. No localStorage, IndexedDB or server chat rehydration is used.

## 10. Persistence and logging privacy

Operational telemetry has an explicit field allowlist: no question, answer, report, impression, findings, Second Look text, case contents or search query. Actual streaming token usage is captured only from terminal provider events. Missing usage is unknown, never fabricated. Tests intercept all analytics writes and assert synthetic clinical markers are absent. Becqi provider SDK logging is disabled; caught errors expose only safe categories/messages, and operational logs are fixed text.

Topic saves send a key only and resolve canonical title/generic description server-side. Paper saves send a PMID only and fetch public metadata server-side; generated titles/answers/case summaries are not persisted. Case Context has no database persistence code. Source audit confirmed no clinical logging or persistence path in the new modules. Questions/answers are intentionally retained only in ephemeral sessionStorage, as requested.

## 11. Rate limiting

Supabase-backed `acquire_becqi_generation` locks a single per-user row atomically, checks rolling minute/hour/24-hour request timestamps, and reserves one active generation. It supports the configurable 10/100/500 defaults, a five-minute crash-recovery lease, owner-token release and useful 429/Retry-After responses. Becqi has a four-minute deadline within the lease. Database limiter outages fail closed. Invalid requests are rejected before consuming a generation slot. The table contains UUIDs/timestamps only and browsers cannot read or invoke the privileged limiter directly. No Redis or additional production service was introduced.

## 12. Developer and Member analytics

Analytics, Costs and System show a Becqi-focused panel and support a Becqi chart/workflow filter. Metrics include requests/users, successful active users, session count/average turns, context/general shares, turn depth, search counts, rate-limit responses, input/cached/output/reasoning/total tokens, averages, full-stream latency/P50/P90/P95, success/error rates, unfinished requests, known/unknown spend, cost/request, cost/active user, a priced full-30-day cost/user baseline and share of AI spend. Trends follow existing daily/weekly/monthly aggregation. Usage charts include Becqi requests and active users. System failures retain safe categories.

Member Management includes Becqi counts in the list and individual usage, active days, tokens, cost, cost/request and latency. Existing total AI economics already aggregate all ledger features and now include Becqi. Review-only counts were tightened to explicitly Review/Impression so Becqi cannot inflate review volumes or comparisons.

Streaming tracking waits for final completion/usage before writing terminal state and latency, including cancellation or model failure after HTTP streaming starts. Nonstreaming workflows keep their original completion timing.

## 13. Library

Existing saved-topic APIs accept a Becqi canonical-key variant without changing existing Learn saves. Existing saved articles support public PubMed papers, metadata verified from NCBI ESummary. Titles, URL, DOI, journal and available publication year are saved; no clinical summary is accepted. Source cards can Open/Save paper. The Library renders PubMed and its verified DOI/journal. Related canonical topics are looked up without generating Learn. Public identifiers supplied in the question or an answer can be verified; source availability is optional and never essential to answering.

## 14. Search

A `BecqiResourceSearchProvider` boundary accepts only a future de-identified concept. The effective mode is disabled. `cache_only` and `live` are reserved settings and fail closed until an approved compliant provider is implemented. No hosted OpenAI web-search tool is sent. A PMID metadata fetch verifies an already supplied public reference; it is not report-based live resource search. Web-search usage is therefore false and there are no search-tool charges. The prompt discloses unavailable search and prohibits invented papers/citations.

Official sources checked: [Responses streaming](https://developers.openai.com/api/docs/guides/streaming-responses), [GPT-6.1 Sol](https://developers.openai.com/api/docs/models/gpt-6.1-sol), and [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data). Privacy/BAA/ZDR eligibility must be settled before adding a search provider; a configuration change alone cannot enable it.

## 15–16. Tests and full regression results

| Command | Result |
| --- | --- |
| `npm run test:becqi` | 27/27 passed |
| `npm run test:architecture` | Passed |
| `npm run test:auth` | Passed |
| `npm run test:learn-workspace` | Passed |
| `npm run test:radiopaedia` | Passed |
| `npm run test:second-look` | 71/71 passed |
| `npm run test:impression` | 7/7 passed |
| `npm run test:radiographics` | 28/28 passed |
| `npm run test:developer-console` | 8/8 passed |
| `npm run test:learn-cache` | 2/2 passed |
| `npm run test:member-analytics` | 12/12 passed |
| `npm run typecheck` | Passed |
| `git diff --check` | Passed |

The 128 existing node tests and four repository check scripts passed without modifying their assertions. New tests exercise Full/Impression partial context, lifecycle/versioning, edits/manual impressions, bounded follow-ups, oversized whole-case rejection, current-case priority, configuration/store:false, authorization, actual streamed deltas/terminal usage, post-header errors, cancellation, timeout classification, A-snapshot/B-next-request switching, telemetry payload privacy, session restore/clear/isolation, safe Markdown links, verified public paper metadata and canonical-topic saves. Isolated PostgreSQL executes both migrations, checks minute/hour/day limits, lease ownership/recovery, role permissions and console cost/token/context/session totals.

Browser QA used the actual React components in a temporary synthetic HTTP preview, with mock API responses rather than the live authorized deployment. Verified desktop placement, mobile stacking at 390×844, progressive Markdown text, same-session reload, automatic context availability, new-report replacement preserving chat, Stop, and confirmed Clear chat preserving the report. This does not claim production authentication/database rollout was tested end-to-end. PGlite is development-only; the synthetic browser preview is outside the repository. Existing paid manual golden clinical evaluations were not rerun: their clinical prompts/services were unchanged and their automated regression suites passed.

## 17. Production build

`npm run build` passed using the existing Next.js 16.3.7 project and font configuration. The sandbox initially blocked font downloads; the successful build used approved network access. `/api/becqi` is a dynamic Node route. No existing font behavior was changed.

## 18. Live synthetic baseline benchmark

Real GPT-6.1 Sol / medium Responses calls, N=10; pricing from the existing model-pricing ledger. Measurement spans the in-process model stream through terminal usage; it excludes browser/network-to-app, auth, limiter and optional Library lookup overhead. Answers were evaluated in memory, never saved. Fixture categories: general, simple follow-up, differential, Second Look explanation, edit explanation, teaching, multi-turn, long report, case switching and source request with search disabled.

| Metric | Result |
| --- | --- |
| Completed / attempted | 10 / 10 |
| Mean completion latency | 9.10 s |
| P50 | 6.73 s |
| P90 | 14.66 s |
| P95 | 23.81 s |
| Mean first text | 3.01 s |
| Mean input tokens | 1,078.9 |
| Mean output tokens | 317.3 |
| Mean cached input | 0 |
| Mean reasoning subset | 33.1 |
| Mean API cost / request | $0.0053308 |
| Error rate | 0% |
| Synthetic heuristic checks | 9 / 9 |

Saved operational results: `latency-results/becqi-latest.json` and `.md`. N=10 is an initial baseline, not a clinical validation. The first sandbox attempt could not reach the provider; these results are from the successful network-enabled real run.

## 19. Rollout requirements and follow-up

Apply both migrations before deployment; the deployed database has not been changed by this task. A deployment-platform integration check should verify authenticated real streams, disconnection cleanup, usage persistence and existing Library with those migrations installed. Host timeout support must allow the configured 300-second route and 240-second model deadline.

The future shared PHI processing layer is explicitly still out of scope. Search remains disabled pending approved de-identification and compliance architecture. Source cards verify public metadata, not full-text interpretation. A radiologist should assess the synthetic clinical evals and expand them before treating the feature as clinically validated. Cancellation before terminal provider usage can leave cost unknown; this is surfaced honestly. SessionStorage is ephemeral browser storage, not a complete PHI security solution. No mascot, image inputs, tools, autonomous report changes, persistent chats or RAG/ingestion changes were added.
