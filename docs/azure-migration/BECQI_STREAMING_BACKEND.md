# Task 4F — Becqi streaming migration

## WIP preservation — full validation pending

Starting authoritative remote commit: `3d2879ec3120c2030c26b86a0214dfe70c5d9e89` on `codex/azure-migration-auth-boundary`.

Implementation checkpoint only: shared Next-independent execution, standalone NDJSON bridge, direct browser transport, scoped CORS, terminal/accounting handling, bounded frames and cancellation wiring are present. Existing cookie route file, prompt/model/context schema and SQL remain unchanged. Targeted initial runs passed31 backend tests and84 combined legacy/client/execution tests. These do NOT establish full completion. Compiled Becqi-specific tests, interactive browser validation, full regression runs, additive fingerprints and final source review remain pending.

No production services, secrets, clinical data, Azure resources, deployment or main branch accessed. This WIP preserves source before the longer validation phase; a subsequent validated checkpoint is required.
