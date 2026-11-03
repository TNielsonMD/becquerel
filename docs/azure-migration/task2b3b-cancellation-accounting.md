# Task 2B.3B cancellation accounting checkpoint

The preserved baseline is 6650c440a5fa4e26f8f0177c77ef00639f8fa345. No historical migration or fingerprint is rewritten. The new manifest freezes the entire baseline except the exact reviewed additive file list. The original 2B.3A guard, original primary-source clinical-byte assertion, and historical executable assertions still run on an immutable archive; current negative mutations cover clinical prompts/models/schemas, authentication, SQL, pricing/accounting, legacy endpoints, dependencies, transport and manifests.

## Evidence and correction

The historical member_api_requests_failure_category_check rejects client_disconnect, route-specific timeouts, learn_generation_timeout, server_shutdown and request_cancelled. Real PostgreSQL returns 23514. Backend routes now translate cancellation to the existing categories interrupted, timeout, or unavailable; HTTP status and client error contracts remain unchanged. Shared trackRequest, successful accounting, model calls, usage/cost calculations and database schema are unchanged.

A raw HTTP timeout previously ended only the socket write half. A peer retaining its write half could prevent request aborted/response close, leaving body processing and accounting pending. The timeout handler now destroys the socket after flushing its safe response. The response accounting scheduler also observes request cancellation and cleans all its listeners. Cancellation releases the scheduling barrier; persistence is still scheduled only after the route settles, so a late simulated provider's actual usage is retained once.

Shutdown retains the same total deadline, reserving its final 20% for cooperative cancellation and tracked accounting. Cancellation-triggered shutdown remains classified forced. Outstanding noncooperative work is explicitly uncertain when the deadline expires; process exit cannot guarantee durability. No retry, duplicate provider request, durable queue, recovery service, or schema change is introduced.

A database error can still leave a pending row. A lost acknowledgement can leave a committed terminal row without acknowledged usage persistence. The unchanged accounting API emits its generic nonsecret warning and does not replay writes. Read-back reconciliation and a separately authorized durable recovery design remain necessary for those failure classes. A successful local test double is not a claim of hosted durability.

## Metadata and packaging

The earlier ZIP gave metadata the same timestamp and byte length as the previous release; Kudu's rsync size/time quick check retained the old file. Build metadata now includes SHA-256 of both executable bundles. The controlled deployment packager uses the verified base commit's UTC timestamp (ZIP two-second resolution), verifies it differs from the previous artifact, and records the full candidate source content digest. Two builds must be byte-identical. All seven deployed files must match the package, with compressed server-only files verified after decompression. Build metadata must match executable hashes, not merely its filename or deployment status.

## Test boundaries

Actual Node TCP tests use barriers for pending insert, provider entry, database update, response close and asynchronous completion. They enforce the unchanged SQL constraint, test both half-close and full disconnect, authentication while reading is paused, late usage, cooperative shutdown, forced deadline, rejected update and lost acknowledgement. Existing oversized-body, NDJSON, ownership, auth, Second Look and Becqi tests remain mandatory. No real OpenAI calls are used.

The original hosted partial upload was conclusively pre-provider because its ASCII x body could not pass JSON parsing before the Review service. Its exact original finalization event was not logged; a terminal commit is excluded by independent readback. The approved single-row repair records failed/499/interrupted, preserving unknown completion time and all usage fields. Hosted execution evidence is retained separately with the task report.

No inference, clinical source, production settings, RLS, model selections, dependency changes or billable repetitions are authorized by this checkpoint. Phase 2C remains separately gated.

The current primary-source assertion reverses only the exact cancellationCategory import and assignment before comparison with the original clinical bytes, just as its existing exact streaming normalization does. The new additive guard separately freezes the unnormalized current files. The original unmodified assertion remains executable at 6650c44. No clinical path is removed from verification.
