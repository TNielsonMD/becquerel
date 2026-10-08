# Becquerel

A lightweight radiology report review web app optimized for one workflow:

**Paste report → Review → Second Look + meaningful edits + revised impression**.

An independently configured **Impression Only** mode provides a smaller call-shift
workflow: proposed impression plus a narrow material-contradiction check, without
running Full Review, Second Look, Edits, or case-linked Learn generation.

The Learn tab is deliberately **lazy and cache-first** so the common report-review workflow stays fast and inexpensive.

## V1 behavior

- Empty report workspace on load
- Paste a report and click **Review**
- One critical `/api/review` request returns:
  - Second Look (maximum 4 prioritized items)
  - meaningful edits only
  - concise revised impression
  - 0–4 tiny `learnTopics` descriptors
- **Learn is not generated during review**
- When the user opens Learn:
  1. the app sends only generic topic descriptors to `/api/learn`
  2. the server looks in the canonical knowledge repository first
  3. cached topics render immediately
  4. only missing topics trigger a Learn-model call
  5. newly generated canonical topics are cached in memory and optionally persisted to Supabase
- The Learn endpoint never receives the original report
- No "review the revision again" workflow in V1
- Four themes:
  - Light
  - Refined Blue
  - Monochromatic
  - Warm
- Beta Second Look items include **Useful / Not useful** up/down feedback controls
- Feedback stores only PHI-free concept metadata and is designed to improve future Second Look ranking
- `MOCK_AI=true` lets the full UI run without an API key

## Why Learn is cache-first

The expensive clinical reasoning should happen once per report. Educational content is generic and reusable.

```text
Report
  ↓
POST /api/review
  ↓
Second Look + Edits + Impression + topic IDs

User opens Learn
  ↓
Canonical repository lookup
  ├─ hit  → instant reusable topic
  └─ miss → generate generic topic once → cache/persist → reuse later
```

After the repository matures, most Learn sessions should require **zero additional model inference**.

## Privacy boundary

The application intentionally does **not**:

- write reports to a database
- put reports in localStorage/sessionStorage
- expose a report-history endpoint
- log report request bodies
- send report content to the Learn endpoint

The report exists in browser memory and in the active `/api/review` model request only.

The canonical Learn repository contains only generic, PHI-free educational objects.

Second Look feedback also remains PHI-free: the database stores generic concept keys, study tags, priority, whether the item was shown, and the user vote. It never stores report text or patient identifiers.

> Production use with PHI still requires appropriate upstream API contractual/data-retention configuration in addition to the app's no-storage behavior.

## Simple local setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

### Windows PowerShell

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

## Start in mock mode

`.env.example` defaults to:

```env
MOCK_AI=true
```

No OpenAI key is required for UI/workflow testing.

## Enable real AI

```env
MOCK_AI=false
OPENAI_API_KEY=...
OPENAI_REVIEW_MODEL=...
OPENAI_LEARN_MODEL=...
OPENAI_IMPRESSION_MODEL=gpt-6.1-sol
OPENAI_IMPRESSION_REASONING=medium
```

Model names are environment variables so quality, latency, and price can be benchmarked without changing code.

## Optional Supabase repository + beta feedback

The repo ships with a small curated seed repository in:

```text
lib/learn/seedRepository.ts
```

Without Supabase, newly generated topics live in process memory until the server restarts.

To make new Learn objects durable across deployments, create the optional table in:

```text
supabase/schema.sql
```

and configure:

```env
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
```

The server will then use the `knowledge_topics` table as a persistent canonical topic cache. The same schema also creates `second_look_feedback`, which records shown/useful/not-useful data for Second Look concepts.

Without Supabase configured, the buttons still work visually during local development, but feedback is not persisted.

## Request flow

### Critical path

```text
Browser
  ↓ report
POST /api/review
  ↓
integrity checks
study-specific checks
association retrieval
structured AI review
  ↓
Second Look + Edits + Impression + Learn topic descriptors
```

### Learn path (only when Learn is opened)

```text
Browser
  ↓ canonical topic keys only
POST /api/learn
  ↓
normalize aliases/canonical keys
  ↓
seed/memory/Supabase repository
  ↓
missing topics only → Learn model
  ↓
cache canonical topic
  ↓
attach reference-registry links and adapt canonical content for display
```

## Important files

```text
app/page.tsx                         client workflow; Learn is lazy
app/api/review/route.ts              critical clinical review endpoint
app/api/learn/route.ts               cache-first Learn endpoint; receives no report
app/api/feedback/route.ts            PHI-free Second Look shown/useful/not-useful persistence
lib/ai/prompts/reviewPrompt.ts       core review behavior
lib/ai/prompts/learnPrompt.ts        canonical PHI-free topic generation
lib/ai/schemas/review.ts             strict review output schema
lib/learn/seedRepository.ts          starter canonical topic library
lib/learn/topicRepository.ts         memory + optional Supabase cache
lib/learn/topicKeys.ts               alias/canonical-key normalization
lib/learn/merge.ts                   adapts canonical topic for UI + registry references
lib/radiology/integrity.ts           deterministic report-integrity hints
lib/radiology/studies.ts             study-specific completeness checks
lib/radiology/associations.ts        curated association engine
lib/references/index.ts              manually verified reference registry
supabase/schema.sql                  Learn + beta feedback database schema
```

## Cost strategy

V1 is intentionally optimized for the expected behavior that most users only want Revisions:

- every report: **1 clinical review call**
- Learn unopened: **0 Learn calls**
- Learn opened + all topics cached: **0 Learn calls**
- Learn opened + cache miss: **1 Learn call for missing topics only**

This makes the canonical knowledge repository increasingly valuable over time.

## Next steps

1. Run locally in mock mode and tighten UI behavior.
2. Connect the real review model and benchmark latency/quality on deidentified reports.
3. Build a golden-case test set.
4. Add verified RadioGraphics references to the registry.
5. Enable Supabase to persist canonical Learn topics and beta usefulness feedback.
6. Collect beta Second Look feedback before using it to influence ranking.
7. Add real auth/saved-topic persistence after the core report-review experience is stable.

## Beta Second Look usefulness loop

Each Second Look suggestion includes compact **↑ Useful** and **↓ Not useful** controls.

The clinical review model also returns stable, generic keys such as:

```text
findingKey: cirrhosis
associationKey: portal_vein_thrombosis
feedbackKey: cirrhosis__portal_vein_thrombosis
```

When the item appears, the app records a `shown` impression in `second_look_feedback`. A vote updates that same row. This provides a real denominator for usefulness rather than counting positive votes alone.

The database therefore supports future analyses such as:

```text
cirrhosis → portal vein thrombosis
shown: 842
useful: 691
not useful: 73
```

The schema also creates the `second_look_feedback_summary` view for quick aggregate inspection.

The current V1 only **collects** this feedback. A future ranking layer can combine clinical importance, study relevance, curated association strength, and historical usefulness rather than allowing popularity alone to define medical priority.

## Golden review evaluation

Run all JSON fixtures in tests/golden once each with the configured production review model at reasoning efforts
low and none (the standard comparison):

```sh
npm run eval:golden
```

The --benchmark flag is accepted for existing commands and uses the same standard
comparison. Select a case with --case=hypotension-negative-pe. Explicitly request
five runs each at medium, low, and none:

```sh
npm run eval:golden -- --repeat=5 --case=hypotension-negative-pe
```

Standard results go to tests/results/benchmark.md and benchmark.json. Repeated
results go to repeat-benchmark.md and repeat-benchmark.json. Prior results are
historical snapshots; old fixture expectations are not rewritten retroactively.
Each run records latency, input/cached/output/reasoning tokens, cost estimates,
full model output, and manual-review expectations. Summaries report median, min,
max, nearest-rank p90 latency, and mean cost. Failed executions are excluded from
latency statistics; unavailable costs are excluded from mean cost with sample
counts reported. With five runs, nearest-rank p90 is the maximum.

Fixtures contain id, report, mustCatch and mustNotDo string arrays, plus these
Second Look group arrays (each group has a concept key and acceptable wording array):

- requiredSecondLookConcepts: every group is expected individually.
- optionalSecondLookConcepts: informative concepts with no inclusion requirement.
- secondLookShouldIncludeAny: when nonempty, at least one listed alternative is expected.

All three group arrays default to empty. IDs must be unique across a fixture's
Second Look groups; case IDs must be unique across fixtures. Golden Case 001
requires both hypotension_hypoperfusion and cirrhosis_portal_system. Expectations
are for manual radiologist review, never model instructions or automatic grading.
The report shows verbatim evidence beside each concept with blank assessment
cells; JSON assessments are null.

Configure OPENAI_API_KEY and OPENAI_REVIEW_MODEL in .env.local. The evaluator always uses the configured real review model,
even with MOCK_AI=true, through the same review service as /api/review, without
changing production settings or prompts. It does not invoke Learn, feedback,
or Supabase. OpenAI requests use store: false. Reports come only from intentional
fixtures; results are saved only locally. Raw SDK errors and credentials are never
written. A nonzero exit means an execution/configuration error, not clinical failure.

Runs are sequential and grouped by effort. Cache hits and service variability
influence timing and cost. Estimates use standard GPT-5.6 Luna rates verified
September 30, 2026: $0.20 input, $0.02 cached input, $1.20 output per million tokens,
with long-context multipliers above 272K input. Reasoning tokens are already
included in output. Estimates exclude special tiers, cache-write fees, and account
adjustments. Update rates in scripts/eval-golden.ts when prices change.
Source: https://developers.openai.com/api/docs/models/gpt-5.6-luna

## Becqi v1

Becqi is a read-only, streaming radiology conversation below Impression on `/revisions`. It works without a report and automatically consumes the reusable active Case Context when present. A new case preserves the chat. Drafts and history are held in user-scoped RAM for the current browser tab across internal navigation; refreshing or closing the tab clears them; clinical case data is never stored in Supabase.

Apply `20261005100000_becqi.sql` and `20261005101000_becqi_console.sql` before deploying this feature. The migrations extend the existing usage ledger, Library, and privileged developer aggregate; they add no conversation tables. Existing `gpt-6.1-sol` centralized pricing is reused.

Configure `OPENAI_BECQI_MODEL` (default `gpt-6.1-sol`), `OPENAI_BECQI_REASONING` (default `medium`), and `BECQI_RATE_LIMIT_PER_MINUTE/HOUR/DAY` (defaults `10/100/500`). The server enforces one generation per user using an atomic database lease. `BECQI_WEB_SEARCH_MODE` defaults to `disabled`; `cache_only` and `live` are reserved and remain disabled until an approved provider is implemented. Changing the setting alone does not enable hosted web search.

Library saves accept canonical topic keys or a public PubMed identifier and resolve metadata on the server. Becqi answers, questions, and report text never enter Library persistence.

Run `npm run test:becqi` for request, context, streaming, privacy, session, Library, and isolated PostgreSQL migration tests. PGlite is a development-only dependency. Run `npm run benchmark:becqi` with the existing `.env.local` OpenAI and pricing-ledger configuration for ten synthetic baseline categories; generated answers remain in memory. Full implementation and validation details are in [the completion report](docs/becqi-v1-implementation.md).
