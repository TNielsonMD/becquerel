# Developer Database console

## Navigation and routes

Tools: Member Management (existing `/developer/members`) and Analytics (`/developer/analytics`).
Database: `/developer/database/{overview,second-look,concepts,radiopaedia,radiographics,classifications,learn,references}`.
Operations: Costs (`/developer/costs`) and System (`/developer/system`).
`/developer` and `/developer/database` open Database Overview. The old `/developer/second-look` route redirects to Database → Second Look. Its corpus, applicability editor, taxonomy candidate controls and existing API are preserved. Candidate labels are clearer; deprecation, merge and remapping now require confirmation.

## Existing data reused

- `radiographics_concepts`, `radiographics_concept_synonyms`, `radiographics_articles`, `radiographics_article_concepts`
- `second_look_concepts`, `second_look_concept_aliases`, `second_look_concept_applicability`, `second_look_taxonomy_values`, `second_look_taxonomy_aliases`, existing catalog/taxonomy audit tables
- `radiopaedia_topic_mappings`
- `knowledge_topics`, and the existing built-in Learn topic registry

No schema additions, migrations, RLS changes, ingestion changes, clinical prompts, models, reasoning settings or clinical output changes.

Literature and Second Look are separate existing vocabularies, not a newly merged ontology. The browser labels their sources. Cross-references use exact normalized stored keys/names/aliases; Learn keys additionally use the existing topic-key normalization. These are catalog connections, not the ranked clinical retrieval result. Literature concepts have no lifecycle column: the UI says Curated, and Active means validated Second Look concepts. Clinical prompt text is not treated as an editable concept description.

## Pages and controls

Overview shows current counts and clickable coverage gaps. No historical values are invented. Missing descriptions are counted only for the literature vocabulary, which supports descriptions.

Radiopaedia shows exact stored slugs and URLs, including rejected mappings in a separate filter. Each mapping row offers Mark verified and an inline Edit URL form; already verified rows show Verified. URL edits accept HTTPS Radiopaedia article links and persist a matching canonical URL and slug. Verification persists the existing `status`, `verified_at`, `verified_by` and update fields. Editing a verified mapping requires confirmation and resets verification. Removing a mapping marks it rejected instead of deleting it, preserving the existing lookup behavior that prevents automatic candidate recreation. Rejected mappings can be corrected. Article titles are not stored separately, so the interface asks the developer to open the exact article to verify its clinical match. No crawler or link-health claims.

Clinical Concepts supports name/key/alias search, relationship filters, details, stored descriptions, synonyms, references, Second Look and taxonomy connections, label/description edits where supported, and alias add/remove. Second Look concepts can be deprecated or returned to candidate review; merged concepts cannot be reactivated through this view. No concept hard delete.

RadioGraphics supports title/DOI/PubMed/concept search, abstract/PubMed/review/concept filters, citation and abstract detail, external DOI/PubMed links and stored article-to-concept associations. `needs_review = false` is shown as No review flag, not proof of a human review. The schema stores article-to-concept associations, not a separate set of clinical relation triples. No raw ingestion errors, metadata JSON or vectors are displayed.

Study Classifications uses the existing modality/body-region/study-type/context taxonomy. It shows canonical keys, aliases, status, modality links and applicability counts. Display details, aliases and active/deprecated status can be edited; matching candidates remains in Second Look's existing workflow. Counts refer to applicability rules, not patient-study usage. No patient/request activity is queried.

Learn shows built-in and durable generated entries, current generic cached content, concept/reference links and timestamps when recorded. No access/reuse metrics are fabricated.

Reference Mapping is a click-through hub. Complete requires a matching Second Look concept, a non-rejected Radiopaedia link, at least one RadioGraphics article and a Learn topic. Partial has some connections; Missing references has no article references; Unmapped has none of those connections. Classification is shown separately and is not required for Complete. Verification status is displayed separately from mere mapping presence.

## Reduced/deferred

- Cache delete/regenerate: intentionally unavailable. The current repository has per-worker process-memory copies and saved-topic foreign-key relationships. Deleting only the durable row cannot guarantee regeneration on the next request across workers. No built-in topic can be deleted. A coordinated invalidation design is required before exposing this action.
- Universal search: deferred; each database browser has its own search.
- Historical activity, link checking, study last-used/usage metrics, ontology merges and a new audit platform: not added.
- Literature concept lifecycle/deprecation: no field exists, so none is fabricated.
- Exact catalog connections may be absent where clinical retrieval uses ranking rather than a stored relationship; the UI explains this limitation.

## Security and performance

The existing protected Developer layout plus per-page/data authorization checks run before service-role reads. The mutation endpoint repeats authenticated Developer authorization. Radiopaedia actions additionally retain the existing independent Radiopaedia-management privilege. Cross-origin mutation requests are rejected. Write schemas reject unknown fields and arbitrary SQL/JSON editing. Destructive changes require confirmation; optimistic timestamp checks prevent stale label/status/mapping writes. Browser components contain no service-role client.

Only knowledge tables are read. No reports, findings, impressions, patient identifiers, request payloads, user saved records or patient-specific activity are loaded into Database.

Reads use explicit metadata projections and 500-row server batches to avoid Supabase's row cap. Relationships are indexed/grouped in server memory; there are no per-concept relationship queries. Tables return 25 filtered rows; abstracts and generated cache content are fetched only for the selected detail. Related article lists show a bounded preview with a filtered page link. Catalog snapshot reads have an explicit 100,000-row safety limit and fail with a readable unavailable state instead of returning misleading partial counts. No admin query is added to a clinical request path.

## Validation

Run `npm run typecheck`, `npm run build`, `npm run test:developer-database` and the existing Second Look, RadioGraphics, Learn/cache, analytics, auth, Radiopaedia and clinical regression checks.

New tests cover cross-reference reconciliation, alias search and filters, pagination, navigation/legacy routes, metadata paging without abstract/cache payloads, errors, authorization ordering, anonymous/normal-user mutation denial, independent mapping permission, CSRF, confirmation, stale verification, exact mapping persistence, aliases and safe concept/classification edits. Existing RLS assertions remain intact.

Local UI rendering uses synthetic, generic knowledge fixtures. Live Developer verification still requires an authenticated Developer session on the deployed preview; unit tests do not establish live database persistence or live RLS behavior.
