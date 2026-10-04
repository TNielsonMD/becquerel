# Becquerel V1 architecture

## Critical path

```text
report text
  → /api/review
  → deterministic integrity + study + association context
  → one structured review-model call
  → Second Look (≤4) + edits + impression + learn topic descriptors
```

The report is not persisted by the app.

## Impression Only path

Impression Only is a separate, smaller inference workflow. It does not invoke the
Full Review service or generate Second Look, Edits, or Learn topics.

```text
report text
  → /api/impression
  → one independently configured Impression model call
  → proposed impression + up to two material contradiction alerts
```

Its model and reasoning effort are configured with `OPENAI_IMPRESSION_MODEL` and
`OPENAI_IMPRESSION_REASONING`. The default is `gpt-6.1-sol` with `medium`
reasoning. The response remains ephemeral and is never persisted.

## Beta Second Look feedback

Every Second Look item carries generic, PHI-free concept metadata:

- `feedbackKey` — stable combined concept key
- `findingKey` — finding/context that triggered the prompt
- `associationKey` — primary associated finding/check
- `feedbackId` — random UUID for this one displayed suggestion

When a review renders, `/api/feedback` records that the suggestion was shown. The user can then mark it **Useful** or **Not useful** with the compact up/down controls.

```text
Second Look rendered
  → shown row written to second_look_feedback

User clicks Useful / Not useful
  → same row updated with vote
```

No report text, impression text, patient identifier, accession number, or case history is sent to the feedback endpoint. The only persistent client identifier before auth is a random anonymous UUID stored in localStorage.

The beta data is collected for future ranking. V1 does **not** automatically lower the clinical importance of a suggestion solely because it receives negative votes.

## Learn path

Learn is deliberately excluded from the review critical path.

```text
user opens Learn
  → send canonical topic keys only (not the report)
  → canonicalize topic keys
  → seed/memory/Supabase repository lookup
  → generate only missing generic topics
  → persist/cache missing topics
  → adapt canonical associations for display (no case statuses)
  → attach reference-registry links
```

## Repository tiers

1. `lib/learn/seedRepository.ts` — bundled canonical topics.
2. Process memory — caches new topics during a running local/server process.
3. Optional Supabase `knowledge_topics` table — durable cross-session/deployment cache.

The long-term goal is for common Learn topics to become repository hits, reducing Learn inference toward zero for mature topic coverage.

## Persistent data

Supabase can store only PHI-free product data:

- canonical Learn topics
- profiles/preferences
- saved topic references
- aggregate learning stats
- Second Look usefulness feedback

Report text is never written to these tables.

## V1 deliberately excludes

- special revision-of-revision workflow
- report history
- report persistence
- automatic Learn generation on every review
- model-generated citations
- image/DICOM review

## Lightweight Review contract

```ts
type LearnTopicDescriptor = { topicKey: string; title: string };
type ReviewResponse = {
  secondLook: SecondLookItem[]; // 0–4; stable feedback keys and display UUIDs
  edits: ReportEdit[]; // Findings + meaningful integrity edits; no Impression edits
  impression: string[];
  learnTopics: LearnTopicDescriptor[]; // 0–4; no relevance or teaching content
  studyTags: string[]; // deterministic metadata for feedback
};
```

`lib/review/service.ts` is shared by the API and golden evaluator. Its deterministic
integrity/study/association preprocessing is unchanged. `lib/ai/review.ts` performs
one structured model invocation with `store: false`. Production model and reasoning
settings remain unchanged; benchmark overrides are explicit and isolated.

Learn's request is `{ topicKeys: string[] }`, issued only when the user opens Learn.
The strict request schema rejects extra fields, including a report. The resolver
normalizes/deduplicates keys, checks memory/seed/Supabase topics, and invokes the
separate Learn model once per missing topic. Concurrent requests for the same key
share generation. Generic titles are derived from keys, not client case prose.
Validated canonical objects are saved; links come only from the existing reference
registry. Registry entries still require the existing manual source verification
process; this refactor adds no links or web search. Supabase outages retain the
existing memory-cache fallback and do not guarantee durable cross-process reuse.

The UI receives the existing educational fields and registry references, but no
case-specific relevance or reported-present/absent association labels. Associations
are generic and marked review-if-relevant. No report is needed for Learn.

Reports and case outputs remain in browser/request/transient server memory only.
No Review or Learn resolver logs or persists a report. Canonical keys/content and
existing concept-only feedback remain the only persistence paths involved.
Model-generated canonical prose is schema-validated and receives no report input;
this is an input isolation boundary, not an automated proof of all semantic PHI.

## Refactor validation

```sh
npm run typecheck
npm run test:architecture
npm run eval:golden -- --effort=low --label=review-after
```

`--effort=low` isolates LOW review benchmarking, without changing production
settings. `--label` selects a local result basename. Before/after outputs are kept
under tests/results/review-before.* and review-after.* for manual comparison.
No clinical equivalence is automatically assigned.
