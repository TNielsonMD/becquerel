# RadioGraphics knowledge database design

Version: 1.0.0 (2026-10-02)

## Scope and separation

This subsystem ingests public metadata and publicly available abstracts from the RadioGraphics RG TEAM Top 10 lists. It is an internal, service-role-only ingestion and retrieval foundation. It does not call or alter the production Review or Learn services, accept patient reports, persist PHI, expose a crawl endpoint, or integrate with the production UI.

The existing `knowledge_topics` table stores generated Learn topic content and is coupled to the current Learn repository. It has no article, provenance, normalized concept, or vector model. Reusing it would change an existing production boundary, so the RadioGraphics catalog uses dedicated `radiographics_*` tables.

## Source model

`radiographics_articles` stores one canonical bibliographic record per article. DOI is the preferred identity and canonical RSNA URL is the fallback. It stores public bibliographic metadata, a public abstract when available, the generated original-language summary, processing state, content hashes, pipeline versions, and safe errors.

`radiographics_source_entries` stores every source-list occurrence separately. An article may occur in several subspecialty or training-level lists without duplication. `source_list_label` is provenance only and is excluded from the ranking function.

`radiographics_concepts` stores canonical human-readable clinical concepts. `radiographics_concept_synonyms` provides explicit aliases. `radiographics_article_concepts` stores auditable article-to-concept relationships with importance, scores, confidence, version, and `model` or future `manual` provenance.

`radiographics_article_embeddings` keeps the vector and embedding metadata separate from bibliographic content so a later embedding model can be added or replaced independently. Version 1 uses `text-embedding-3-small` at its documented default 1536 dimensions.

`radiographics_ingestion_runs` and `radiographics_ingestion_failures` record reproducible run counts and bounded, sanitized failures. Complete HTML and model responses are not stored.

### Trusted local seed manifests

Discovery can use a versioned local JSON manifest instead of crawling RSNA. Run `npm run radiographics:ingest -- --manifest=/absolute/path/seed.json`. Manifest entries contain curated RG TEAM provenance and public article metadata. The manifest is validated strictly, accepts only `pubs.rsna.org` article URLs, and cannot contain PDF or full-text fields. When a manifest is used, index, category, and article pages are not fetched; missing abstracts remain metadata-only rather than triggering a crawl.

The manifest format is:

```json
{
  "version": "radiographics-seed-v1",
  "sourceCollection": "RG TEAM Top 10",
  "articles": [{
    "title": "Article title",
    "rsnaUrl": "https://pubs.rsna.org/doi/10.1148/rg.example",
    "sourceSubspecialty": "Gastrointestinal",
    "sourceListLabel": "Resident Year 2 - Intermediate",
    "sourcePageUrl": "https://pubs.rsna.org/page/radiographics/rgteam/top10_gastrointestinal",
    "doi": "10.1148/rg.example",
    "authors": ["First Author"],
    "publicationDate": "2024-01-01",
    "abstract": "Publicly available abstract text.",
    "keywords": ["pancreas", "MRI"]
  }]
}
```

Only `title`, `rsnaUrl`, and `sourceSubspecialty` are required. Optional metadata is used as supplied. Repeated article URLs with different list labels remain separate provenance entries while resolving to one canonical article during database upsert.

## Security

All tables enable RLS. Authenticated users can read the global catalog, provenance, canonical concepts, relationships, and embeddings for future server-mediated retrieval. No browser role receives insert, update, or delete policies. Run/failure tables have no client policies. The service role performs ingestion. The catalog view uses `security_invoker` so table RLS remains effective.

## Retrieval

`search_radiographics_articles` implements transparent hybrid scoring:

- primary exact concept overlap: 0.30 each
- major exact concept overlap: 0.20 each
- supporting exact concept overlap: 0.08 each
- semantic cosine similarity: 0.30
- requested subspecialty compatibility: 0.08
- requested modality compatibility: 0.04

Concept inputs are normalized through canonical keys or explicit synonyms. Training level is never scored. Results expose component scores and matched concepts. The server-side `searchRadiographicsArticles` function creates the query embedding and calls this RPC.

## Idempotency and versioning

Metadata is normalized before SHA-256 hashing. Unchanged hash plus matching enrichment version skips enrichment; unchanged semantic input plus matching embedding version/model skips embedding. Database upserts use DOI first, canonical URL second, then a deterministic normalized-title/year identity. Unique constraints prevent duplicate articles, source occurrences, concepts, synonyms, relationships, and model/version embeddings.

Current versions:

- parser: `radiographics-parser-v1`
- taxonomy: `radiographics-taxonomy-v1`
- enrichment prompt/schema: `radiographics-enrichment-v1`
- embedding representation: `radiographics-embedding-v1`

## Future full text

`content_source` and `enrichment_source` distinguish `metadata`, `abstract`, and future `full_text`. A later user-authorized local-PDF process can match the stable DOI/article ID and replace enrichment without storing the PDF or requiring schema reconstruction. V1 does not implement or claim full-text reading.
