# Task 4G.4B — targeted security hardening

## 1. Scope and starting checkpoint

Repository `TNielsonMD/becquerel`; branch `codex/azure-migration-auth-boundary`; fetched remote and clean local starting SHA `52cbf2a1bda710e112e0d9e46bda082652323f8c`. Work uses the existing `task4g2-resume` migration checkout. The unrelated top-level main checkout is preserved. Scope is F003, F005 and F009 only. No deployment, main merge, route retirement or 4G.4C implementation.

Before implementation, the existing 79-case audit/navigation run passed while reproducing F003 external query forwarding, F005 raw Second Look logging and F009 four unreadable shutdown paths. Sanitized reproduction artifacts are retained in `audit-4g4b/baseline-{browser,deterministic,http}.json`. The 4G.4A source checker passed before edits and remains unchanged.

## 2. F003 root cause and corrected policy

Scheme-only Markdown validation and direct saved-resource hrefs accepted arbitrary external hosts/queries. `noreferrer` cannot remove context already embedded in a destination URL. The new small shared `lib/security/resource-link.ts` returns a canonical reviewed resource URL or null. It never fetches, redirects, resolves DNS, classifies clinical prose or automatically navigates.

Resource provenance comes from the existing catalog/provider/source-specific resource contracts. A source label in model prose does not establish it. Arbitrary model Markdown links are now nonclickable citation text, including apparently valid DOI/medical-host links. Registered resource cards and verified paper references retain explicit article buttons. No generic security framework or dependency was introduced.

## 3. Source-specific URL patterns

| Contract/source | Accepted identity and canonical destination |
| --- | --- |
| Radiopaedia mapping/reference | Exact `radiopaedia.org` or `www.radiopaedia.org`; `/articles/<bounded alphanumeric-hyphen slug>`; canonical apex host/lowercase slug |
| PubMed paper | Exact `pubmed.ncbi.nlm.nih.gov`; 1–9 digit PMID; canonical trailing slash; when a source ID is available it must match the PMID |
| Catalog DOI | Exact `doi.org` or `dx.doi.org`; bounded `10.<4–9 digits>/<supported ASCII DOI suffix>`; canonical `doi.org` with the same identifier |
| RadioGraphics/RSNA | Exact `pubs.rsna.org`; existing `/doi/`, `/doi/abs/`, `/doi/full/`, `/doi/epdf/` publication forms; canonical `/doi/<same DOI>`; existing RSNA numeric/legacy DOI forms only |
| RadioGraphics DOI fallback | `doi.org`/`dx.doi.org` with the same RSNA publication-ID policy, not arbitrary model-supplied DOI text |
| ACR Appropriateness Criteria | Exact `acsearch.acr.org/docs/<numeric document ID>/Narrative/`; or `/list/TopicNarrativePdf?topicId=<single numeric topic ID>` |
| ACR registered reference pages | Exact `acr.org`/`www.acr.org`; reviewed LI-RADS, PI-RADS, BI-RADS pages, RADS parent and Appropriateness Criteria page under `/Clinical-Resources/Clinical-Tools-and-Reference/`; canonical `www.acr.org` |

All destination queries/fragments are discarded **except the necessary numeric ACR `topicId`**, which is rebuilt with exactly one value. Topic IDs are never converted into document IDs. Unknown hosts, executable/non-HTTPS schemes, embedded credentials, unexpected ports, controls/whitespace, traversal, malformed/nested encodings, unsupported paths and overlong URLs fail closed. URL input is bounded to 2,000 characters; DOI and Radiopaedia identities have narrower bounds. Display labels never select a host.

Repository evidence: `lib/radiopaedia/normalize.ts`, `lib/radiographics/normalize.ts`, `lib/becqi/resources.ts`, `lib/learn/suggestedReading.ts`, saved-resource contracts and the shipped RG TEAM manifest. A new test validates all 1,102 shipped RadioGraphics publication URLs, including older `radiographics.*`, `rg.*si*`, electronic and Radiology DOI forms.

There was an ACR source enum but no real production ACR URL fixture; its old `/synthetic` test URL was not evidence for an article shape. Supported ACR shapes were verified against primary public references: [ACR citation guidance](https://www.acr.org/clinical-resources/clinical-tools-and-reference/appropriateness-criteria), [numeric topic PDF](https://acsearch.acr.org/list/TopicNarrativePdf?topicId=72), [LI-RADS](https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems/LI-RADS), [PI-RADS](https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems/PI-RADS), [BI-RADS](https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems/BI-RADS). Additional source shapes require explicit review rather than a suffix-based host allowance.

## 4. Active link surfaces and untrusted Markdown

Becqi cards/provider sources, Learn reading rows/Board Pearl links, Profile Library and DeveloperDatabase external references share the policy. New-tab resource links retain explicit `noopener noreferrer`. Invalid stored resources remain visible/removable, with no navigable unsafe article button. Valid Save/Remove operations retain their existing API/ownership flow. Both independent and retained legacy saved-article handlers canonicalize noncatalog URL fields before writing; catalog and PubMed identity resolution is unchanged.

Intentional interaction differences: unsupported/untrusted citations render as text, unsupported legacy URLs have no article button, nonessential URL tracking/fragment state is lost, and unsafe new saves fail with the existing safe error. Valid publication IDs are not stripped or replaced with unrelated home pages. No automatic external navigation was added.

## 5. F005 diagnostic strategy

The Second Look fallback now emits only `second_look_persistence_failed`. The error recovery boundary, ownership-error rethrow, cancellation checks, persistence order/atomicity, output and sanitized backend callback remain unchanged.

OpenAI initialization retains its key/configuration, log level, retry/timeout defaults, request options and client caching. Error/warn logger entries emit only `openai_sdk_error` / `openai_sdk_warning`; arbitrary SDK values and extra arguments are never forwarded. Debug remains discarded. String info messages still feed the unchanged coarse latency retry/timeout classifier, which stores only counters and fixed reason values. Existing token accounting and `store:false` generation behavior are unchanged. Actual provider request failures still reject; sanitizing logging does not turn them into success.

Tests inject report/case/token/refresh-token/SQL/provider-body/operational-ID sentinels into error message/stack/cause fields. Console/structured outputs contain no sentinel, and fixed codes remain observable. The installed SDK's real rejection path invokes its info/debug callbacks and remains a rejected 400 request; direct warning/error callback tests separately verify their fixed output. No raw synthetic error objects are saved in evidence.

## 6. Legacy response contracts and mutation uncertainty

Only application-created finite validation categories can expose their fixed messages. JSON/schema validation is converted to a trusted fixed category **before database work**. Submitted canonical keys are omitted from validation prose. Unexpected read-only preview failure is a fixed 503. Unexpected mutation/purge/mapping failure is a fixed 503 plus `code: mutation_uncertain`, instructing the user to refresh current data before another explicit action.

A purge's exact known PostgreSQL `P0001` missing/already-purged rejection retains a fixed 404. Substring matches and arbitrary `error.message`/stack/cause are not echoed. An acknowledgement/parsing failure after a mutation is not treated as pre-mutation validation. Tests execute a real legacy handler with a successful concept update followed by a failed audit write: the update remains committed and the response reports uncertainty without leaking the error. There is no automatic mutation replay.

These payload/status changes are intentional legacy security differences. Existing exports, authorization, schemas, DB selections/mutations/RPC arguments and endpoint availability remain intact. The independent corpus/mapping backend contracts and permission rules were not rewritten. Legacy clients may need explicit refresh; stale-client behavior remains a 4G.4C concern.

## 7. F009 shutdown/CORS ordering

The dispatcher identifies the four Learn/resource paths and applies their **existing** CORS helpers before `stopping`. Approved nonpreflight requests still stop at a no-store 503, now with exact Access-Control-Allow-Origin and Vary: Origin. Disallowed origins receive 403 without reflected access. No wildcard/credentialed allowance was added. No-Origin requests remain server-client requests and still receive 503 while stopping.

Valid preflights now receive the route family's normal effect-free 204 while stopping; invalid methods/headers, duplicate requested headers and private-network preflights retain rejection semantics. A nonpreflight wrong method while stopping still hits the 503 guard. Active method/body/auth validation, request budgets, CORS lists/helpers and all unrelated route groups remain unchanged. Passing CORS cannot bypass stopping or admit new clinical work.

## 8. Actual HTTP/browser evidence

`tests/migration/audit4g4b/http.ts` listens on ephemeral loopback ports and exercises each affected endpoint active/stopping, approved/disallowed/missing Origin, valid bearer, valid/invalid OPTIONS, wrong methods, unknown/duplicate headers and private-network requests. It starts an operation before stopping, rejects new admissions, cancels/drains the pending operation and verifies zero pending work/unhandled rejections. Auth/DB/provider counters cannot increase from rejected stopping requests.

Installed Chrome fetches the actual stopping backend from a separate controlled frontend origin and reads all four 503 JSON bodies. It does not intercept/fake those backend responses. The separate rendered reference test uses real production LearnPane, BecqiPanel, ProfileLibrary and Markdown with controlled identity/backend/provider-boundary fixtures. It clicks legitimate references, rejects unsafe navigation, checks zero automatic external requests and exercises Save/Remove.

The unchanged production Next/Chrome 4G.4A harness is also rerun on current bytes in a disposable source copy, writing new evidence here rather than overwriting old artifacts. It protects F001/F002, actual Flight/prefetch, ownership, workspace preservation and developer controls. Existing source/compiled standalone backend suites remain active. Required local execution permission was used; outbound-blocking test preloads were not weakened.

## 9. Source integrity and file inventory

The exact approved non-documentation path/hash inventory is `audit-4g4b/source-checkpoint.json`: fourteen production paths, three tooling paths and eighteen test paths. Production changes are confined to five resource-rendering components, two URL-save adapters, the shared resource policy, SDK logger, Second Look fallback diagnostic, two legacy error adapters/shared finite error helper, and shutdown dispatch ordering.

New focused tests/fixtures cover links, logging, installed SDK behavior, actual HTTP/Chrome shutdown and source guards. Existing unsafe-behavior expectations are narrowly updated. Immutable clinical-function comparisons reverse only the reviewed href/rel/form and single logging-literal substitutions; historical manifests/fixtures are not regenerated. Historical checkers run unchanged in their original Git archives, and the additive current guard rejects unrelated drift or widened exceptions. Original finding fields and prior closure entries are preserved when appending 4G.4B status.

## 10. Clinical and functional preservation

Review/Impression/Second Look ranking, Learn generation, Becqi generation/streaming, schemas, SQL, auth, membership/developer permissions, ownership, pricing formulas and token accounting remain protected. The complete Second Look module still matches its historical source after reversing exactly the safe fallback log substitution and prior approved transport deltas. No CSS or layout redesign occurred. All nineteen sensitive browser API destinations remain backend-direct, with no new API destination, proxy or Vercel fallback.

F004 remains demonstrable: bounded titles/descriptions/summaries can still retain sensitive prose. Its persistence test now uses a real allowed ACR resource URL while retaining its original free-text assertion. URL policy is not de-identification.

## 11. Known limits

Canonical URL shape validation does not prove publication existence, make a catalog/topic slug anonymous, or de-identify titles/identifiers. Registered catalog/provider provenance remains important; untrusted Markdown is denied entirely. Unsupported source shapes fail closed pending review. Publisher-side redirects, deployed APM/CDN/request logging and observability settings were not certified by controlled fixtures. No clinical or synthetic case marker was sent to a live external service; only public ACR documentation was inspected online.

## 12. Remaining findings and roadmap

F001/F002 remain locally closed for the corrected new-client pathway; their explicit old-URL receipt limitation remains. F004 belongs to Phase 2 PHI safeguards; F006 requires a static-content policy decision; F007/F008 and legacy URL/client/deployment handling belong to 4G.4C. The thirteen legacy sensitive Vercel APIs remain available. Reporting Signature, private-beta/HIPAA readiness and later clinical validation are separate gates. None was implemented or silently approved here.

## 13. Staging verification

Verify actual Azure ingress/CORS headers and graceful stopping, Vercel and historic deployment controls, real Supabase/OAuth/permissions, CSP/connect-src, canonical publication redirects, log/token redaction and production observability. Local source closure does not establish E6 deployed behavior, authorize cutover or permit removal of clinical credentials before retirement.

## 14. Final execution record

Final source SHA, exact command results, both complete offline runs and individual finding decisions are recorded in `audit-4g4b/validation.json` and the completion record below. The final documentation commit/independently verified remote SHA is returned directly in the development chat to avoid a self-referential hash.


Validated source commit: `1585e4826e25947c56c5ef0f5225f87c30422544`. WIP commit `316885a75a9161c96db7c795fafaccb4f0047896` was pushed before extended validation. No production source changes follow the final runs; the final commit adds documentation/evidence only.

| Executed command/check | Actual result |
| --- | --- |
| `npm run test:backend` | PASS — 643, including copied compiled standalone modes |
| `npm run test:migration` | PASS — 1,313 (670 migration + 643 backend) |
| `npm run test:offline -- --results /tmp/4g4b-offline-final-1.json` | PASS — 1,572 numbered tests + four assertion scripts |
| `npm run test:offline -- --results /tmp/4g4b-offline-final-2.json` | PASS — 1,572 numbered tests + four assertion scripts |
| Focused audit/navigation/security run (exact command in validation JSON) | PASS — 123 (79 existing + 44 added) |
| `npm run typecheck -- --incremental false` | PASS |
| `node node_modules/typescript/bin/tsc -p backend/tsconfig.json` | PASS |
| `npm run backend:build` | PASS |
| `node scripts/migration-frontend-build.mjs` | PASS — existing isolated production build |
| `node --import tsx scripts/migration-destinations.ts` | PASS — ten known sites, zero new/changed; nineteen sensitive API paths retained |
| `node scripts/audit4g4b/checkpoint.mjs` | PASS — 515 baseline paths, 35 exact approved paths, 43 historical artifacts including eighteen fingerprint manifests |
| `node scripts/audit4g4b/historical.mjs` | PASS — unchanged historical navigation/audit/pricing checkers at intended archives |
| `node scripts/audit4g4b/navigation.mjs` | PASS on unchanged rerun — actual production Next/Chrome |
| `git diff --check` | PASS |

All numbered suites above have zero failures/skips/TODOs in their final executions. Both complete runs expanded to 670 migration + 643 backend + 259 other numbered tests plus four scripts. Browser tests used the existing `BECQUEREL_BROWSER_TEST_MODULE` override documented in the machine record; no dependency was installed. Missing Chrome/tooling fails the tests, rather than skipping.

The final production Next run built 36 routes/62 client assets and inspected 30 HTML/Flight responses: twenty safe-route responses had zero markers, while ten explicit legacy query responses retained the already-documented old-URL exposure. Its Chrome run passed 35 scenario groups with 910 sanitized request records; 603 new-client Next records (including 186 prefetches) had zero URL/body/header/response markers. Zero unexpected destinations, page errors or sensitive storage writes were observed. Trace counts can vary with cancellation/prefetch scheduling. Companion transport evidence observes all nineteen sensitive direct-backend paths. The rendered resource run observed nine explicit publication opens, zero automatic/unsafe external navigation, and working Save/Remove. Actual HTTP/Chrome read all four shutdown 503 bodies; new stopping admissions, pending work at end and unhandled rejections were zero.

Diagnostic iterations are retained in `validation.json`: a fixture brand-image response, old unsafe-behavior expectations and the installed SDK callback expectation were corrected. One production Next fixture run timed out when an asynchronous Learn navigation hid the report editor during a fill. Production navigation and the historical fixture were unchanged; rerun passed all 35 groups, including pending-response invalidation. This is a known timing sensitivity in the test fixture, not hidden by a skip or a widened source exception.

| Finding | Decision and evidence boundary |
| --- | --- |
| F003 | **PASS locally** — source-aware canonical references, text-only untrusted Markdown, marker-free controlled Chrome publication clicks |
| F005 | **PASS locally** — fixed safe diagnostics/client responses, installed SDK rejection preserved, partial mutation remains uncertain |
| F009 | **PASS locally** — all four actual HTTP/Chrome stopping responses readable, no new work, exact CORS/preflight denials preserved |

Deployed E6 is **NOT VERIFIED** for all three. F004/F006/F007/F008 remain open. Task 4G.4C can proceed as a separately scoped legacy retirement/stale-client task using the retained inventory; it has not begun. These local results do not authorize deployment, cutover, main merge or clinical credential removal.


## Appendix — complete changed-file inventory

Each path is relative to the migration checkout. The source checkpoint freezes all 35 non-documentation paths exactly; the documentation/evidence list includes this report and the additive findings update.

Production paths:

- `app/api/developer/second-look/route.ts`
- `app/api/radiopaedia-mappings/route.ts`
- `app/api/saved-articles/route.ts`
- `backend/src/app.ts`
- `components/BecqiMarkdown.tsx`
- `components/BecqiPanel.tsx`
- `components/DeveloperDatabase.tsx`
- `components/LearnPane.tsx`
- `components/ProfileLibrary.tsx`
- `lib/ai/client.ts`
- `lib/library/saved-resources.ts`
- `lib/second-look/phase1.ts`
- `lib/security/legacy-errors.ts`
- `lib/security/resource-link.ts`

Tooling paths:

- `scripts/audit4g4b/checkpoint.mjs`
- `scripts/audit4g4b/historical.mjs`
- `scripts/audit4g4b/navigation.mjs`

Test paths:

- `tests/becqi/resources.test.ts`
- `tests/migration/audit4g3/http.ts`
- `tests/migration/audit4g4b/browser-entry.tsx`
- `tests/migration/audit4g4b/http.ts`
- `tests/migration/auxiliary-routes.test.ts`
- `tests/migration/becqi-parity.test.ts`
- `tests/migration/boundary-audit-browser.test.ts`
- `tests/migration/boundary-audit.test.ts`
- `tests/migration/boundary-guard.test.ts`
- `tests/migration/primary-routes.test.ts`
- `tests/migration/review-backend.test.ts`
- `tests/migration/saved-resources-backend.test.ts`
- `tests/migration/security-hardening-browser.test.ts`
- `tests/migration/security-hardening.test.ts`
- `tests/migration/supporting-source.test.ts`
- `tests/second-look/purge.test.ts`
- `tests/second-look/taxonomy.test.ts`
- `tests/ui/revisions.test.tsx`

Documentation and evidence paths:

- `docs/azure-migration/TASK4G4B_SECURITY_HARDENING.md`
- `docs/azure-migration/CLINICAL_DATA_BOUNDARY.md`
- `docs/azure-migration/MIGRATION_ACCEPTANCE.md`
- `docs/azure-migration/TEST_RESULTS.md`
- `docs/azure-migration/audit-4g3/findings.json`
- `docs/azure-migration/audit-4g4b/baseline-browser.json`
- `docs/azure-migration/audit-4g4b/baseline-deterministic.json`
- `docs/azure-migration/audit-4g4b/baseline-http.json`
- `docs/azure-migration/audit-4g4b/source-checkpoint.json`
- `docs/azure-migration/audit-4g4b/navigation-browser-evidence.json`
- `docs/azure-migration/audit-4g4b/navigation-runtime-evidence.json`
- `docs/azure-migration/audit-4g4b/browser-evidence.json`
- `docs/azure-migration/audit-4g4b/http-evidence.json`
- `docs/azure-migration/audit-4g4b/logging-evidence.json`
- `docs/azure-migration/audit-4g4b/transport-regression-evidence.json`
- `docs/azure-migration/audit-4g4b/validation.json`
- `docs/azure-migration/audit-4g4b/evidence-index.json`
