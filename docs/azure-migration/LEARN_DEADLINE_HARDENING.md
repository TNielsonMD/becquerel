# Task 4E.1A — reconstructed Learn deadlines and cancellation

## Historical root cause and evidence limits

The lost Task 4E.1 report selected approximately 152 minutes from theoretical provider
timeout/retry budgets. Its source was never committed and is unavailable; its exact
arithmetic cannot be verified from the starting checkpoint. This reconstruction does
not recreate that value. Verified installed SDK defaults are ten minutes per attempt
and two retries (`node_modules/openai/src/client.ts` and internal request-options).
Four sequential cache-miss topic generations plus a parallel reading-embedding phase
can suggest five approximately 30-minute budgets plus two minutes of margin = 152
minutes. That explains a plausible calculation, **not recovered-source evidence**.
Retry-After and other dependency delays mean even this is not a hard physical bound.
An aggregate SDK budget is unsuitable as an interactive complete-JSON HTTP deadline.

## Selected policy

| Limit | Reconstructed behavior |
| --- | --- |
| Authentication | Existing independent 10-second default, unchanged |
| Learn HTTP | 180,000 ms after authentication, includes body parsing and reading |
| Shared canonical generation | Independent 180,000 ms from per-topic creation, includes recheck/model/cache save |
| Provider attempt/retries | Existing SDK configuration unchanged; optional operation AbortSignal supplied |
| Database | Existing timeout behavior; request/shared signal supplied where supported |
| Shutdown | Existing 15-second grace; forced CLI process exit remains bounded |

`createApplication`/`createBackend` accept `learnDeadlineMs` and
`learnGenerationDeadlineMs`, each a safe integer from 1 through 180,000. Undefined
uses the default. No new environment variables or deployed configuration are introduced.
Limits cannot be configured above three minutes. Other route deadlines are unchanged.

Microsoft documents approximately 240 seconds for Linux App Service and 230 seconds
for Windows before a silent request times out:
https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/web-request-times-out-app-service
The 180-second Learn budget plus at most ten seconds of existing auth leaves an
approximate 50-second margin below the intended Linux boundary. It is a conservative
integration policy, not an empirically optimal Learn percentile. Actual Learn model,
Supabase and Azure ingress timing must be calibrated in isolated staging. Complete
JSON is retained; no heartbeat or streaming workaround is introduced.

## Request versus shared ownership

Each HTTP controller/timer belongs to one caller. The pending map stores one operation
per canonical key, with its own controller, timer, actual-work promise and bounded
result promise. All current waiters share its result. One request ending only removes
its waiter/listener and stops its own subsequent work.

If all registered waiters leave BEFORE the model starts, the shared recheck is aborted
and checkpoints prevent model invocation. If the model already started, it may complete
and populate cache until its independent generation deadline. That preserves the
previous useful cache-completion behavior without extending an HTTP connection.
A new caller can join already-started work after its creator's HTTP timeout.

At the shared deadline the controller aborts and waiting callers fail safely. Actual
work stays observed, and an expired pending entry remains until actual settlement,
preventing overlapping replacement model calls. Once settled, success/failure both
clear the timer and pending entry. A subsequent request may then retry. Different
keys remain independent. Joining callers do not renew the shared timer.

```mermaid
flowchart TD
  A["HTTP waiter A"] --> W["One pending canonical generation"]
  B["HTTP waiter B"] --> W
  A -->|deadline / disconnect| L["Release only A's waiting resources"]
  W -->|success| C["Existing canonical cache"]
  W -->|shared deadline| X["Abort signal; bounded waiting ends"]
  X --> O["Observe non-cooperative work until settlement"]
  O --> F["Clear pending entry; release creator accounting"]
```

## Usage and non-cooperative limitations

The initiating request owns model attempts/usage. Its post-response accounting callback
awaits actual generation work before persisting the existing usage state. Normal results
and late successful provider responses record returned usage exactly once. Cache hits
and joining requests fabricate no model calls. Missing provider totals remain null.
Existing embedding accounting is preserved; this task does not add a new embedding
ledger policy. SDK retry counters are captured by the existing tracker when the HTTP
operation ends, so retries occurring later may be absent from that counter; token usage
returned later remains eligible for persistence. No accounting/pricing code changed.

The installed SDK retry path performs `await sleep(timeoutMillis)` without an abort
listener, then checks cancellation before the next request. The deterministic SDK test
proves cancellation during a synthetic 1,000-ms sleep does not settle immediately,
but prevents another HTTP attempt once the sleep ends. Aborting never proves that a
provider stopped processing or consumed no billable tokens. An arbitrary non-cooperative
promise cannot be forcibly cancelled; HTTP/result waiting is bounded, physical work
may outlast the generation deadline. The pending entry and tracked accounting retain
observation rather than falsely claiming cleanup/rollback. Existing admission backpressure
limits outstanding work; forced CLI shutdown terminates after the existing grace.

Accepted database mutations may commit after cancellation. Signals stop later operations
and observation prevents unhandled rejections, but no rollback is claimed. Reading
siblings and mapping promises are drained before request-owned accounting finishes.
Provider rejections without usage cannot establish consumed token totals.

## Tests, measurements and remaining gates

Deterministic gates cover independent waiters, both callers leaving, failure/retry,
pre-model cancellation, late non-cooperative completion, timer release, mapping-write
acceptance, reading sibling drain, usage, account failure and bounded shutdown.
Compiled tests exercise real SDK parsing and default production getUser transport
through synthetic wire responses, independently of Next.js and outside the repository.
Fake timers are restricted to resolver/SDK unit tests; HTTP tests use actual loopback
listeners and explicit entry/release/close barriers.

Local HTTP/phase measurements are recorded by the synthetic timing test; they measure
in-process stubs, not deployed Learn latency. The final results are recorded separately.
Staging must validate actual Learn percentiles, cancellation through ingress, SDK retry
behavior, late accounting durability on process termination and multi-instance cache
behavior. Accounting can still be lost on a forced process exit, as with the existing
non-durable scheduler; no persistent worker or queue is introduced.

The old Next.js Learn and Revisions SSR behavior remains. Task 4E.2 is not implemented.

## Executed local timing sample

One fixture run (Node 24.19.0, Linux loopback, zero external network; provider/database
responses are controlled in-process). Complete samples and Server-Timing phases are
in `task4e1a-learn-synthetic-timing.json`. These observations do not establish typical
Learn latency or a staging percentile.

| Scenario | Total local HTTP ms | Suggested-reading phase ms |
| --- | ---: | ---: |
| Seeded hit | 8.297 | 1.4 |
| Durable hit | 6.161 | 1.5 |
| Single topic / memory repeat | 8.981 | 0.9 |
| Single topic / memory repeat | 6.827 | 1.2 |
| Two sequential topics | 11.210 | 0.8 |

Deadline tests use explicit provider/database gates; 40–100 ms test overrides exercise
the same bounded policy without a three-minute sleep. The independent shared timer is
also tested with a controlled 100-ms clock, including non-cooperative completion.

## Final acceptance

85 targeted Learn tests, 212 backend tests and 582 offline tests plus four scripts
(twice) passed. Five selected compiled tests, root/backend TypeScript, explicit build,
238-path comparison and diff check passed. All test commands/counts are newly executed
and recorded in TEST_RESULTS.md. Ready for local approval and separate Task 4E.2;
staging limits and non-cooperative physical-work caveats above remain open.
