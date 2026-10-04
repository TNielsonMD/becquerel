# Internal member analytics

Developer → Member Management links to `/developer/members/[memberId]`. The member ID in this route identifies the beta approval entry, not the Supabase Auth account. Accounts are matched by normalized email, including members who have not signed up yet. Both list and detail enforce the existing active developer permission.

## Activation

Apply `supabase/migrations/20261004120000_member_analytics.sql` after the existing migrations using the project's Supabase migration workflow (or the SQL editor). Applied successfully to the linked Supabase project on October 4, 2026. The preexisting RLS policies and table flags were compared before and after application and were unchanged.

The existing versioned pricing table was seeded with `supabase/member-analytics-pricing.sql`: gpt-6.1-sol $2 / $0.10 / $10 and gpt-5.6-sol $4 / $0.40 / $20 per million input / cached input / output tokens, effective October 4, 2026. Prices were verified against the official [gpt-6.1-sol](https://developers.openai.com/api/docs/models/gpt-6.1-sol) and [gpt-5.6-sol](https://developers.openai.com/api/docs/models/gpt-5.6-sol) model pages. These are standard short-context rates.

Open **Configure model pricing** on the member list and enter verified USD prices per million tokens for the exact provider-returned model name. An effective-date version can fill previously unpriced responses in its interval; existing priced responses retain their original rate. Missing prices remain unknown. No model prices are invented or embedded in code. Provider prices should be checked separately when setting them.

`tracking_started_at` records migration application time, not preexisting account lifetime. Deploy immediately after applying the migration; if there is a gap, set tracking_started_at to actual deployment time before using retention statistics. Existing historical first sign-in dates cannot be reconstructed. The OAuth callback records the first *observed* sign-in after tracking starts; Supabase Auth supplies latest sign-in and account creation separately.

## What is recorded

- Server-generated UUID per authenticated API request: feature, start/end, outcome, mock flag, model call count, duration, SDK retry count. Request starts are written concurrently with the operation; completion and token/cost persistence use Next.js `after` after the response; interrupted requests can remain pending.
- Actual model responses from Review, Impression Only, and Learn: provider response ID, exact model, input/cached/output/reasoning token counts, matched price version and estimated USD cost. Response usage is captured before output validation so failed parsing still contributes cost. AsyncLocalStorage keeps concurrent users isolated.
- Explicit safe interaction events: topic opening (validated against the canonical topic repository), review mode selection, rating editor opening (exposure ownership checked), result sections entering the viewport, Add Edit, and Apply All.
- Existing feedback, exposure, saved-library and account records are read without copying clinical content into analytics.

No request/response bodies, report strings, generated findings/impressions, arbitrary event text, free-text feedback, error bodies, or patient identifiers enter the new tables. They have RLS enabled with no browser policies and are accessible only through authorized server code. This work does not alter prompts, models, model options, clinical output contracts, ranking or review logic.

## Metric definitions and limits

Review totals count successful, non-demo `/api/review` and `/api/impression` requests. Request counts include failures and Learn. Demo calls are excluded from clinical volume and incur no provider cost. Calendar metrics use America/Chicago (DST-aware); rolling 7/30-day summary cards use elapsed time. Weekly charts start Monday.

Cost totals include known costs of model calls even when the route fails. Cached input is priced as a subset of input; reasoning is a subset of output, never added again. Missing usage, unpriced responses, pending requests and SDK retries make totals incomplete. The SDK does not expose billable token counts for every hidden retry, so those are marked unknown. Successful cached Learn requests with no model call are zero provider cost. Analytics failure logs a generic server warning and never prevents a clinical response; an unavailable database can still cause gaps. This is an estimated cost ledger, not a provider invoice reconciliation system.

Second Look engagement is distinct exposures with a feedback event or an explicit rating-editor interaction divided by recorded exposures. Latest explicit rating per exposure determines useful/not useful totals. Event counts retain repeated ratings. There is no separate Second Look expand action in the product: suggestions are already displayed. No interaction means no recorded signal, not proof of ignoring a suggestion.

Study breakdowns count each existing Second Look review once using its first recorded exposure. They are partial and cannot represent all Full/Impression reviews. Care setting/trauma are not guessed. Saved-topic/article counts show current library contents, not all historical saves. Topic opens/revisits are only observable from tracking launch. Copy-to-clipboard is not currently instrumented. Mode selections are not a complete history of saved default preferences.

Engagement rules: power user ≥100 reviews/30d, active 10–99, occasional 1–9, at risk 14–29 days since last review, inactive ≥30 days. No recorded reviews is separate. Streak may end yesterday if today has no review. Inactive spans include the beginning and end of the observable selected period. First-week/month statistics are unavailable for accounts predating tracking.

Cohort comparisons use active-access signed-up beta users excluding developers. Percentiles are the fraction with strictly lower recorded values; ties are not inflated. Comparisons with very small cohorts are of limited value. Unpriced users are excluded from average-cost comparisons.

Hypothetical subscription economics use month-to-date known API cost and the entered monthly price. Contribution/margin are unavailable when cost is incomplete. They exclude payment fees, infrastructure and fixed costs; no billing system or revenue collection is introduced.

## Verification

`npm run test:member-analytics` covers token accounting, missing costs, Chicago calendar/DST boundaries, month-end periods, isolation, latest-rating deduplication, request filtering, retention rules, concurrent usage attribution, and schema/route access safeguards. Run `npm run typecheck`, `npm run build`, and the existing auth, architecture, impression, and Second Look suites as well.

Live verification against the connected Supabase instance passed with existing developer and regular beta accounts. Synthetic, PHI-free API requests on the developer account verified Full Review, Impression Only, Learn provider usage, and cached Learn usage. Idempotent Learn-open events were recorded. Browser credentials, including developer credentials, were denied direct access to all five analytics tables; normal beta users received 404 for developer pages and 403 for pricing mutation. No raw report or generated clinical content was saved.

`MEMBER_ANALYTICS_LIVE_VERIFY=true node --conditions=react-server --env-file=.env.local --import tsx scripts/verify-member-analytics-live.ts` repeats the opt-in check; set `MEMBER_ANALYTICS_VERIFY_ORIGIN=https://www.becquerel.app` for deployment verification. It uses existing accounts and leaves synthetic analytics events on the developer account, which is excluded from the beta cohort. It does not send login emails or print credentials.

Charts omit pre-tracking dates and label partial first weeks/months. Cost periods show only recorded costs. A stalled-write test confirms the clinical response returns before the scheduled analytics work. The existing `knowledge_topics` durable Learn cache table is absent in the connected database. Production serverless requests regenerated a non-seed Learn topic instead of retaining it across instances; every actual call was billed in analytics. The existing built-in seed topic verifies the zero-model-call cached path without changing the clinical cache implementation. Provider request duration varies; no historical end-to-end latency baseline was available for a statistical regression comparison.
