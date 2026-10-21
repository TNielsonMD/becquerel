# Task 4C.2 — Second Look transaction integrity

## Verified starting state and pre-implementation dependency map

Authoritative checkout: `/Users/Gabimaru/Downloads/R-AID/Initial Repo/.migration-checkout`.
Branch `codex/azure-migration-auth-boundary`, clean at
`dd2c05eeb10e06a0701769d9c89e201c19c18294`. Task 4C.1 additive checker passed 236 sources.
The following map and boundary decision were recorded before production edits.
Source positions below refer to that checkpoint; subsequent sections describe the correction.

| Stage / function | Tables, inputs and ownership | Durability / dependencies / uniqueness | Failure, retry and cancellation |
|---|---|---|---|
| phase1.ts:53–65 lookup aliases/direct concepts | GET second_look_concept_aliases(alias_key), second_look_concepts(concept_key); global catalog, no caller identity inferred | Reads only; determines missing catalog entries | Failure returns original clinical fallback; abort-aware client prevents subsequent wire calls |
| phase1.ts:66–79 create missing concepts | UPSERT second_look_concepts: metadata key/title/severity; global server-only catalog | One atomic batch; generated concept UUIDs; UNIQUE concept_key, ignore duplicates; later contexts/exposures reference concepts | May independently commit before later failure. Recoverable/reusable canonical candidate, not an orphaned user exposure |
| phase1.ts:82–99 resolve aliases/merged targets | GET concepts by keys/alias UUIDs and merged target UUIDs | Reads only; no alias mutation in this Review path | Same fail-open/cancellation; no durability obligation |
| taxonomy.ts canonicalizeSecondLookContexts | GET taxonomy values/aliases; UPSERT missing proposals (dimension,key,metadata) | Global independently atomic proposal batch, UNIQUE(dimension,key), ignore duplicates; returns canonical keys/scopes | May survive failed Review; reusable catalog proposals, no review owner or report persisted |
| phase1.ts:101–120 applicability | GET concept applicability with taxonomy join; derive context locally from report/study tags | Reads only; filters candidates before event creation | No eligible items returns empty Second Look; no event/exposure needed |
| phase1.ts:123–135 event resolution | RPC resolve_second_look_review_event: VERIFIED user UUID, operation ID, context metadata | Atomic RPC alone; stable UUID, UNIQUE(user_id,operation_id); old global request_id remains alias; depended on by exposures | Can commit before exposures fail. Lost result reconciles by same scoped key; abort is not proof of rollback |
| phase1.ts:137–159 utility/coverage reads and ranking | GET owned utility state and global utility view; rankSecondLookCandidates | Parallel reads, not one snapshot; view derives from exposures/feedback, NOT review_events. Clinical algorithm stays here | Failed read currently leaves an empty event; no reason event must precede these reads |
| phase1.ts:161–191 exposure insert | UPSERT selected exposure array: own user, own event UUID, concept UUID, context, existing ranks/metadata | One atomic INSERT batch, UNIQUE(event,concept,scope), ignore duplicates; IDs returned later for feedback | A row failure rolls back that batch already. An event can still remain; cancellation after acceptance can leave complete exposures |
| phase1.ts:192–195 exposure lookup | GET exposure UUID/concept/scope by resolved event | Reads IDs consumed by clinical feedbackId response | Read failure can leave exposures durable but return transient fallback IDs |
| phase1.ts:197–227 utility seen writes | Per selected item: UPSERT owned utility state if missing, then UPDATE seen/updated timestamps | Separate statements per item, UNIQUE(user,concept,scope). Existing feedback state is not overwritten. Optional-signal path awaits all started siblings | One item/stage can fail while others commit. Feedback RPC can repair missing utility rows, but first_seen/last_seen and analytics may be inconsistent |
| record_second_look_feedback (original SQL:200–278) | Verified owner + exposure UUID + client event UUID; insert feedback event, upsert utility, compatibility feedback | Already one atomic privileged function, UNIQUE client_event_id; validates exposure owner. Requires valid exposure/concept | Unchanged. It can initialize utility when absent; no reason to include future user feedback in Review transaction |
| trackRequest / accounting scheduler | Separate request ledger UUID, model usage, pricing; verified user | Independent tracked after-response accounting, NOT Review operation key | Must preserve actual usage even on clinical persistence failure/disconnect; stays outside transaction |

### Failure analysis at the original checkpoint

1. Concept then exposure failure: global concept survives; safe independently reusable metadata.
2. Event then exposure failure: event survives without selected exposures; retry can repair but analytics identity alone is incomplete.
3. One exposure in a batch fails: PostgreSQL already rolls back that whole INSERT statement; separate stages still survive.
4. Utility failure after exposures: feedback links exist, but seen-state may be absent/partially updated; fallback response may not expose those durable IDs.
5. Concurrent concept creation: unique concept_key + ignoreDuplicates resolves; later lookup obtains canonical winner.
6. Cancellation between mutations: earlier statements may commit, next transport operation should not start.
7. Accepted mutation after cancellation: remote commit remains possible; no rollback inference from aborted fetch.
8. Repeated operation after partial state: existing resolver/exposure keys reuse IDs; missing stages can be repaired, not exactly-once model execution.
9. Eligible persistence failure: original clinical response returns via fail-open, potentially without durable feedback IDs.
10. Process termination: independent committed stages remain; outstanding request outcome can be unknown.

### Selected boundary

Keep catalog discovery/proposals independently durable. Keep utility/coverage reads and
ranking in TypeScript, unchanged. After selection, atomically resolve the owned event
using the EXISTING Task 4C.1 resolver, insert the entire selected exposure batch,
initialize/update owned seen state, and return feedback-compatible exposure IDs.
No new identity resolver, transaction around a model call, queue, cache or new table.
Event creation moves after ranking because ranking never reads review_events; its
inputs/ordering and full clinical output remain frozen. Empty selected batches remain
valid metadata-only events, preserving the existing inactive-candidate case.

The implemented correction and final validation follow below.

## Revised architecture and actual transaction boundary

Previous checkpoint (each marked unit committed independently):

```mermaid
flowchart TD
  C["Global concept and taxonomy upserts"] --> E["Owned event resolver transaction"]
  E --> R["Utility and coverage reads; unchanged ranking"]
  R --> X["Exposure batch transaction"]
  X --> I["Exposure ID read"]
  I --> U1["Item 1 utility insert then update"]
  I --> U2["Other item utility inserts then updates"]
  U1 --> O["Review JSON or fail-open fallback"]
  U2 --> O
```

New path, shared by legacy Vercel and standalone Node:

```mermaid
flowchart TD
  C["Independent catalog upserts"] --> R["Original utility reads and ranking"]
  R --> E
  subgraph T["One persistence RPC transaction"]
    E["Existing Task 4C.1 event resolver"] --> X["Selected exposure batch"]
    X --> U["Owned seen-state insert and update"]
    U --> I["Owned exposure ID receipt"]
  end
  I --> O["Original Review response with persisted feedback IDs"]
  T -. "eligible database failure" .-> F["Original clinical fail-open response"]
  O -. "later user rating" .-> B["Existing atomic feedback RPC"]
```

`persist_second_look_review` calls `resolve_second_look_review_event` INSIDE its
transaction, rather than copying its identity algorithm. It locks the resolved event
row by id AND verified owner, rejects inconsistent historical exposure ownership,
inserts all selected exposures, initializes utility rows only if absent, updates seen
timestamps without overwriting feedback ratings, then returns owned exposure IDs.
A raised exception/constraint failure escapes the function and rolls back the whole
request transaction, including any newly resolved event. Pre-existing records are
preserved. No new columns/tables or rewrite of any existing migration were needed.

Official basis: [PostgREST transaction documentation](https://docs.postgrest.org/en/stable/references/transactions.html)
specifies request transactions, READ COMMITTED by default, and rollback on database
failure/RAISE. The actual target role/function isolation and PostgREST transaction-end
configuration must still be verified in staging; no deployed configuration was inspected.

### Critical invariants and deliberately limited guarantees

- Newly successful persistence leaves the owned event, whole selected exposure batch
  and corresponding utility seen writes committed together. Returned feedback IDs
  come from the database receipt, not newly generated guesses on a failed RPC.
- Event ownership is derived only from trusted cookie/bearer identity; ownership fields
  are absent from exposure payloads and explicitly rejected by SQL if supplied.
- Existing event/exposure/concept FKs and UNIQUE(event,concept,context) are retained.
  Task 4C.1 UNIQUE(user_id,operation_id) and global alias compatibility are unchanged.
- Same-user same-operation retries reuse existing event/exposure UUIDs. New operations
  with identical report text remain independent. Different users sharing an operation
  remain isolated. An existing exposure UUID cannot be adopted by another user.
- Empty ranked selection is allowed and creates an event with no exposures. This is
  an intentional empty result, not a failed partial batch.
- SQLSTATE 42501 (ownership/privilege failure) becomes a minimal internal ownership
  error which escapes fail-open. Both existing handlers return their generic 400
  Review error; no new handler response contract was introduced. Ordinary eligible
  database/constraint/outage failures retain existing clinical fail-open behavior.
- Utility/coverage reads remain outside the transaction. No model, taxonomy, applicability,
  ranking, coverage calculation, feedback weighting or clinical output algorithm moved
  into SQL. The global coverage view reads exposures, not event rows, so moving event
  creation after ranking does not change its inputs. No repeatable clinical snapshot
  under concurrent feedback is claimed.

## SQL interface, security and deployment compatibility

New migration: `supabase/migrations/20261021160000_second_look_atomic_persistence.sql`.

```sql
public.persist_second_look_review(
  p_user_id uuid, p_operation_id text, p_canonical_study_type text,
  p_modality text, p_body_region text, p_context_tags text[],
  p_exposures jsonb, p_seen_at timestamptz
) returns jsonb
```

The receipt is an array of `{id,second_look_concept_id,context_scope}` from owned
persisted exposures. Input is bounded to four entries and rejects duplicate concept/
context keys and any user_id/review_event_id fields. Clinical exposure metadata,
server-generated UUIDs and snapshot utility states are the same values previously
written individually. Nothing adds report text or patient fields to persistence.

SECURITY INVOKER with an empty search_path and qualified public table/function
references; execution revoked from PUBLIC/anon/authenticated and granted only to
service_role. Existing service-role table privileges are still required, including
UPDATE needed for row locking. The service role remains privileged; an approved server
must pass the VERIFIED user UUID, not treat this RPC as independent authentication.
The older resolver and feedback RPC retain their existing signatures/grants.

The migration adds only a function. Old Vercel direct writes, Task 4C.1 resolver callers,
historical events/aliases, exposures and feedback remain schema-compatible. Older
binaries continue their old multi-request partial-write behavior until updated; the
new invariant applies to the shared updated persistence path, not arbitrary service-role
SQL. Existing mismatched ownership is detected, not silently reassigned or deleted.

Future approved rollout:

1. Apply Task 4C.1 migration first if not already present. Validate role grants, original
   constraints, service-role privileges, READ COMMITTED and commit-on-success settings.
2. Run the separate real PostgreSQL contention/cancellation gate below in a disposable
   local/staging environment; exercise old and new callers together.
3. Apply this additive migration before deploying the updated shared Phase I module.
   Verify PostgREST RPC schema cache refresh and role access. No live migration ran here.
4. Deploy the shared module to both Vercel and standalone backend; verify historical
   feedback, same/different-user retries, accounting and safe fallback.
5. Rollback: old code can run with the additive function left installed. Drop the new
   function only after no active caller uses it. No record rewrite is required. Never
   remove Task 4C.1's operation_id mapping as part of this rollback.

## Failure, cancellation and uncertain outcomes

The same request AbortSignal reaches the existing request-local admin transport and
`authenticationQuery` on the single RPC, including supported PostgREST retry waits.
Explicit pre/post checkpoints prevent new persistence after observed cancellation.
There are no detached utility-write promises; the existing clinical pipeline/work Set
awaits the one RPC. Accounting keeps its existing separate tracked scheduler and actual
provider usage even on database failure/disconnect. Existing bounded graceful/forced
shutdown behavior and CLI forced-exit limitations remain unchanged.

Transport cancellation can precede database acceptance (no mutation), cancel the actual
SQL transaction (rollback), or lose the response AFTER COMMIT (all linked records
remain). The application cannot infer which merely from an aborted fetch. It does not
make a new uncancelled lookup, invent a rollback, or replay the model automatically.
The normal eligible fallback has transient feedback identifiers until an explicit retry
with the SAME operation key receives the durable IDs. The resolver and uniqueness keys
make repeat persistence safe across process restart. Repeating an explicit Full Review
request still invokes/accounts for a new model call, matching the existing contract.

A retry may produce a different selected concept set; existing exposures are retained
and new unique keys may be appended. This is domain deduplication, not frozen-response
replay or exactly-once billing. Completed historical partial events can be repaired for
retried selected keys; unrelated old partial records are not swept or fabricated.

## Executable tests and honest concurrency limits

`tests/migration/second-look-transaction.test.ts` executes the ACTUAL three migrations
against a temporary isolated PGlite database. Fault triggers inject errors before the
first mutation, after event creation, on the second exposure, after the first/second
utility insert, during utility update, and with SQLSTATE 57014. Assertions prove rollback
of every newly related write and preservation of global concepts/pre-existing state.
The 57014 case is injected database cancellation, not a claim to have cancelled a real
PostgreSQL server process. Actual constraints, role denials, mismatched ownership,
foreign exposure UUIDs, historical writer/resolver, feedback/rating preservation,
empty selection, cross-user IDs, lost commit receipt and actual database close/reopen plus two fresh, guarded Node process retries of
persisted state are covered.

Seven added real-SQL HTTP tests in review-backend.test.ts connect the production shared
pipeline to the actual SQL function through the synthetic wire boundary. They verify
legacy/Node complete clinical parity and feedback, both paths losing committed receipts,
overlapping same/different-user HTTP requests, disconnect after actual commit, and
ownership errors failing closed. Existing fail-open, cancellation, shutdown, ownership,
clinical/model hash and accounting suites remain. Per-stage REST mocks were updated to
transaction-stage gates where those individual REST operations no longer exist.
An additional batched-call assertion tests one and four selections without per-item calls.

PGlite serializes SQL through one connection. Overlapping HTTP and queued SQL requests
are NOT a substitute for independent PostgreSQL transaction contention testing.
This task prepares `tests/migration/postgres/transaction-concurrency.mjs` as a separate
explicit gate. It uses independent psql sessions, observable advisory-lock barriers and
pg_stat_activity lock waits, same-user/cross-user collisions, a rolled-back winner,
reversed utility-key order across different operations, actual pg_cancel_backend rollback,
and discarded commit receipt/new-session retry. No arbitrary sleep is used.

That gate was NOT run: psql/postgres are unavailable in this environment. Syntax and
refusal guards were tested only. It refuses remote/unspecified hosts, any database other
than the dedicated EMPTY name below, and execution without disposable-cluster attestation.
It suppresses psql/credential configuration files and does not inherit connection URLs
or passwords. It creates synthetic prerequisites/roles in the explicitly disposable local
cluster; the operator must provide that fresh database and suitable local account.

```sh
PGHOST=127.0.0.1 PGDATABASE=becquerel_task4c2_test \
BECQUEREL_DISPOSABLE_PG=yes \
node tests/migration/postgres/transaction-concurrency.mjs --run-isolated-postgres
```

This command is a future staging gate, not part of the offline runner and not executed
against production. It leaves synthetic test data for inspection and refuses reuse of
a nonempty database. Network guards for all executed regression tests remain unchanged.

## Performance and remaining operational risks

For k selected exposures, after global catalog/applicability work the previous path used
`5 + 2k` HTTP database requests: event RPC, two parallel ranking-input reads, exposure
insert, exposure read and two utility mutations per item. The new path uses THREE:
the same two ranking-input reads and one batched persistence RPC. Savings are four
requests at k=1 and ten at k=4. Mutation-bearing requests fall from `2 + 2k` to one.
Catalog calls are unchanged. No per-item network calls or new model calls were added.

Logical writes are unchanged: one event insert when new, one exposure batch insert,
and k utility insert-if-missing plus k seen updates. SQL adds an owned event row lock
and defensive ownership check; receipt lookup now runs inside the same transaction.
Exposure/utility lock order is deterministic by concept UUID/context. Same operation
serializes on its event row; different users do not share those row locks. Different
operations for the same user can contend on shared utility keys. Old writers/feedback
may use other lock orders, so real lock/deadlock/timeout validation remains required.
A deadlock/constraint failure must roll back this RPC, not partially commit it.

Global concepts/taxonomy proposals deliberately survive failed Review persistence.
Historical partial/misowned records are not bulk-repaired. Unknown successful commits
can still lack a client receipt until retry. Snapshot utility labels can be stale after
concurrent feedback, and existing seen-timestamp assignment semantics remain unchanged
(out-of-order requests can overwrite timestamps with earlier observed times). These do
not alter the existing ranking formula; they remain explicit operational limitations.
Exposure rows indicate server selection, not acknowledged browser rendering: a lost
response can still contribute to coverage. No display-acknowledgment protocol was added.
No route-wide atomicity, cross-service exactly-once processing, production latency gain,
PHI scrubbing or HIPAA compliance claim is made.


## Final validation and source inventory

Node v24.21.0, installed dependencies only. All actual clinical/provider/database data
is synthetic. Full runner clears credentials and dotenv configuration; original network
and registered loopback preloads are unchanged. All previous 422 tests/four scripts
remain represented; 29 tests were added, none skipped. Initial development failures were
a test that asserted legacy accounting before flushing after(), and two test-only
TypeScript annotations; explicit lifecycle synchronization/types fixed them. No production
behavior or assertions were weakened to make those checks pass.

| Command | Passed | Failed / skipped / TODO | Exit |
|---|---:|---:|---:|
| Guarded targeted operation-identity + feedback-database + second-look-transaction tests | 27 | 0 / 0 / 0 | 0 |
| npm run test:backend -- --results /tmp/task4c2-backend.json | 136 | 0 / 0 / 0 | 0 |
| npm run test:migration -- --results /tmp/task4c2-migration.json | 241 (105 + 136) | 0 / 0 / 0 | 0 |
| npm run test:offline -- --results /tmp/task4c2-offline1.json | 451 + four scripts | 0 / 0 / 0 | 0 |
| npm run test:offline -- --results /tmp/task4c2-offline2.json | 451 + four scripts | 0 / 0 / 0 | 0 |
| npm run typecheck -- --incremental false | pass | 0 | 0 |
| ./node_modules/.bin/tsc -p backend/tsconfig.json | pass | 0 | 0 |
| npm run backend:build | pass | 0 | 0 |
| Guarded compiled artifact / real SDK disconnect HTTP tests | 3 | 0 / 0 / 0 | 0 |
| node scripts/migration-transaction-fingerprints.mjs | 237 sources | 0 | 0 |
| node --check tests/migration/postgres/transaction-concurrency.mjs | syntax only | 0 | 0 |
| git diff --check | pass | 0 | 0 |
| Real multi-connection PostgreSQL staging script | NOT RUN | unavailable environment | N/A |

Exact extra targeted commands:

```sh
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test MOCK_AI=true TZ=UTC \
node --conditions=react-server --import ./tests/migration/helpers/offline-preload.mjs \
--import tsx --test tests/migration/operation-identity.test.ts \
tests/migration/feedback-database.test.ts tests/migration/second-look-transaction.test.ts

env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test MOCK_AI=true TZ=UTC \
node --conditions=react-server --import ./tests/migration/backend/loopback-preload.mjs \
--import tsx --test --test-name-pattern='Reproducible compiled artifact|Compiled real OpenAI SDK' \
tests/migration/backend.test.ts
```

Existing Full Review model/service, Impression Only, all 71 Second Look taxonomy/ranking/
purge cases, legacy route/feedback tests, auth/permission tests, cancellation, accounting,
compiled standalone startup and signal shutdown are included in the green full runs.
The compiled fixture models the RPC wire shape; actual SQL rollback proof comes from
PGlite and the real-SQL HTTP bridge, not that fixture.

Ten recorded warm, isolated PGlite two-item transactions: median 0.510 ms, range 0.424–1.036 ms. These include local engine/serialization overhead, not live network or provider latency. Samples and qualifications are preserved in test-results.json.task4C2.


| File | Authorized change |
|---|---|
| lib/second-look/phase1.ts | Replace separate user-linked mutations with one RPC; reuse cancellation builder helper; validate receipt and fail closed on ownership/privilege errors. Clinical selection remains unchanged. |
| supabase/migrations/20261021160000_second_look_atomic_persistence.sql (new) | One restricted invoker function calling the original resolver inside its transaction. No historical SQL rewrite. |
| tests/migration/review-backend.test.ts | Update stage gates for transactional architecture; retain existing parity/lifecycle/accounting coverage; add seven real-SQL HTTP tests and one batched-call test. |
| tests/migration/helpers/route-harness.ts | Async RPC receipt and small transaction double with explicit stage gates; preserves concurrent users by committing only after all gates succeed. |
| tests/migration/backend/compiled-fixture.cjs | New RPC wire shape in existing copied compiled artifact tests. |
| tests/migration/second-look-transaction.test.ts (new) | Actual SQL rollback, identity, feedback, ownership, uncertain commit and restart tests. |
| tests/migration/helpers/second-look-database.ts (new) | Synthetic prerequisite schema and actual migration initialization; shared SQL test inputs. |
| tests/migration/helpers/transaction-restart.mjs (new) | Fresh guarded Node process retries only an isolated temporary database; proves no module identity state is needed. |
| tests/migration/fixtures/second-look-transaction-delta.json (new) | Finite inverse hunks reconstruct exact Task 4C.1 module hash, then existing tests reconstruct original clinical module hash. |
| tests/migration/postgres/transaction-concurrency.mjs (new) | Explicit future independent-connection PostgreSQL test; not auto-run or counted as passed. |
| tests/migration/boundary-guard.test.ts | Activate new additive checker; preserve historical comparator tests; add drift mutations and integration-script refusal tests. |
| scripts/migration-transaction-fingerprints.mjs (new) | Strict two-path overlay, pin all seven historical manifests, reject unrelated added/deleted/changed sources. |
| docs/azure-migration/task4c2-transaction-fingerprints.json (new) | Separate reviewed source-delta record; does not replace historical fingerprints. |
| docs/azure-migration/SECOND_LOOK_TRANSACTION_INTEGRITY.md (new) | This dependency/invariant/rollout/validation report. |
| docs/azure-migration/TEST_RESULTS.md | Append current results, preserve history. |
| docs/azure-migration/test-results.json | Add task4C2 evidence without changing prior entries. |
| docs/azure-migration/BASELINE.md | Current additive checker/status pointer. |
| docs/azure-migration/API_CONTRACTS.md | Internal transaction RPC and unchanged public clinical contract. |
| docs/azure-migration/MIGRATION_ACCEPTANCE.md | Transaction acceptance and pending staging gates. |

Seven historical manifests retain byte-identical hashes. Task 4C.1's old checker is
expected to report exactly phase1.ts and the new migration; the new checker passes all
237 current sources. Review prompts, model settings, schemas, services, impression,
Becqi, Learn, taxonomy, applicability/ranking, identity generators/resolver, auth,
accounting and original migrations remain unchanged. No clinical handler, frontend,
backend lifecycle or infrastructure source changed.

## Completion and Task 4D readiness

Critical persistence integrity is complete and executable offline; the identity model
is retained and the broader catalog/accounting pipeline is intentionally not one
transaction. Ready locally for separately authorized Task 4D authentication latency
investigation. Real PostgreSQL/PostgREST concurrency/deployment validation remains a
staging/production gate and must not be represented as already passed. Task 4D has
not begun. No live credentials/patient content, original-checkout/main changes, commits,
pushes, merges, Azure provisioning, deployments or production migrations in this task.
