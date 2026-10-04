# Developer Console: Analytics, Costs, System

Routes: `/developer/analytics`, `/developer/costs`, `/developer/system`. Feedback is intentionally absent. All pages use the existing active developer permission and enforce it before privileged loading, in addition to the shared developer layout.

## Reused infrastructure

The console reads the existing `member_api_requests`, `member_model_usage`, versioned `model_pricing` ledger, member/Auth/profile data, Second Look exposures and feedback, explicit interactions, and saved topics. It never recalculates prices from hardcoded UI values or report length. No new tracking tables or event systems were introduced.

`20261004140000_developer_console.sql` adds nullable HTTP status and a constrained failure category to the existing request ledger, global time indexes, and one server-only aggregate RPC. `20261004150000_console_activity_days.sql` refines that same RPC for qualifying product days and historical approval charts. Both migrations were applied to connected Supabase. Existing RLS flags and policies were compared before/after and remained identical. Normal users cannot execute the aggregate RPC or read the underlying analytics/cost tables.

The RPC performs joins and aggregations in PostgreSQL, with one call per console page and no per-member queries. It returns aggregates, not raw request/response histories. User cost tables are paginated at 25 rows, failures limited to 30, models to 50, concept rankings to the union of five top-five lists, and study categories to 200. All-history chart resolution is monthly; other chart windows are at most one year. Lifetime totals necessarily aggregate the stored ledger. Charts and the simulator only perform small calculations over bounded aggregate results in the browser.

## Shared definitions and populations

A qualifying product action is a successful non-demo Full Review, Impression Only, or Learn request; an explicit Learn opening or Second Look rating-editor interaction; or an existing explicit Second Look feedback action. Exposures, developer navigation, passive result views, mode selections, landing/settings pages, and failed/demo requests do not qualify. DAU uses the Chicago calendar day; WAU and MAU use trailing 7 and 30 days. Product active days use this same definition in the Member Management profile, rankings, and cost table. Review-specific days remain separately labeled in Member Management.

Analytics defaults to approved beta members excluding developers. The optional include-developers population uses all approved members. Inactive-access members retain historical usage. Operational Costs and System include all recorded accounts, including developer/test requests. Unlinked request-owner spend is reported separately so global costs reconcile. Simulator membership and its observed cost baseline use beta members excluding developers, including inactive-access signed-up members. A signed-up member has a matching Supabase Auth account; an approval without an account does not count as signed up.

Reviews count successful, non-demo Review and Impression requests. Percentiles use recorded review counts among members with a qualifying product action, including Learn-only members with zero reviews. Concentration shares require at least 10 active members. Mode-specific active-user counts can overlap and are never summed into a global distinct count.

Study mix uses the same existing canonical exposure metadata as Member Management, with the first exposure per user/review. It is a partial sample, not a classification of every review. Contexts overlap. Second Look interactions count distinct suggestions with explicit feedback or a rating-editor click; latest useful/not-useful rating determines current usefulness. No interaction is not negative feedback. Every concept ranking displays exposure, interaction, and rating samples.

## Cost and simulator calculations

Stored, version-priced response cost remains authoritative: uncached input + cached input + output. Cached input is a subset of input, reasoning a subset of output. Neither is added twice. Null prices/usage, interrupted pending requests, missing model responses, and SDK retries remain unknown. Failed requests retain known billable costs. Cached Learn requests record zero model cost. Per-model tables cannot attribute absent provider responses or hidden retries to a model, and show at most 50 observed model rows.

The complete observed monthly API cost per active beta user is trailing-30-day known beta API spend divided by beta MAU. This baseline is unavailable when MAU is zero, any cost is unknown, or fewer than 30 days of telemetry exist. A priced partial-window average can be displayed as partial, but is not automatically extrapolated into a full month. A manual API-cost override allows explicit scenarios immediately and never writes historical data.

Simulator population modes are actual signed-up beta members, actual beta MAU, or a custom nonnegative integer (presets 100/250/500/1,000). Revenue assumes the selected users are paying; it does not assert actual subscriptions. Subscription presets are $15/$20/$25/$30 and a custom price. Monthly revenue = users × price; API projection = users × observed/overridden cost per active user. Annual values multiply monthly values by 12. Contribution subtracts API cost. Estimated operating profit also subtracts optional Vercel/Supabase/infrastructure/software/other fixed monthly costs. Margins divide by revenue and are unavailable at zero revenue. Price and scale comparisons reuse the same deterministic function. All manual values remain in component state.

These are linear scenarios, not forecasts or accounting. They may exclude taxes, payment processing, labor, legal/accounting, marketing, refunds, discounts, and unmodeled infrastructure.

## System and historical limits

System shows trailing-24-hour requests, successes/failures/unfinished counts, completed-request error rate, average/P50/P90/P95 latency, selected-period workflow performance, average/P90 trends (24h hourly, 7/30d daily), and recent failures. Durations cover the operation inside existing tracking, excluding authorization and post-response analytics writes. Demo and cached requests are included and may reduce latency averages. Model-level provider timing is not presented because it is not recorded.

Only returned HTTP status and a safe category are newly recorded after the response. 401/403/429 can identify authentication/authorization/rate-limit failures; other failures remain unknown. Earlier HTTP status was not recorded. Clinical error bodies and stack traces are never read or retained. Authorization failures occurring before instrumentation and analytics-write outages cannot be observed here. Scheduling/persistence errors continue to preserve the original clinical response.

Request/token/cost history before tracking launch is unavailable. Historical Second Look data is partial. First login dates before first-observed tracking remain unknown; historical approvals are real existing access-entry creation dates, not email invitations. Growth conversion uses confirmed login; average approval-to-first-login delay uses only newly created accounts with an observed first login. Earlier observed-first-login chart buckets are gaps, not zeroes. No deployment timestamp is invented; environment and Git SHA use existing Vercel metadata when supplied.

## Verification

- `npm run test:developer-console` covers Analytics, Costs, System, scenario arithmetic, partial/unknown data, filtering and safe access structure.
- Existing Member analytics, Learn/cache/concurrency, auth, Impression and Second Look suites pass.
- `scripts/verify-developer-console-live.ts` opt-in checks reconcile global/mode totals, MAU and exact costs with Member Management; verifies all period/grain combinations and bounded payloads; verifies normal-user denial and developer access. Local runs add one deliberate empty-topic Learn validation failure on the developer account (no model call, no PHI/report payload) to verify sanitized status metadata. Production verification does not insert that test failure.
- Browser checks covered all three pages, population/date/grain/metric filters, product-day links, sparse beta data, cost sorting, all four price presets, custom populations, overrides/reset, fixed costs and scale/price comparisons. A 100-user/$20/$2 API/$300 fixed scenario produced $1,500 monthly operating profit as expected.

Run live checks with `CONSOLE_LIVE_VERIFY=true node --conditions=react-server --env-file=.env.local --import tsx scripts/verify-developer-console-live.ts`. Set `CONSOLE_VERIFY_ORIGIN=https://www.becquerel.app` to inspect deployed pages. Credentials are never printed; existing temporary test sessions are locally revoked and no login emails are sent.
