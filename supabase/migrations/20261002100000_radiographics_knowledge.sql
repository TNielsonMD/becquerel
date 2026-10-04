-- RadioGraphics RG TEAM public-metadata knowledge catalog.
-- This schema contains no patient reports, PHI, PDFs, or full article text.

create extension if not exists vector with schema extensions;

create table public.radiographics_articles (
  id uuid primary key default gen_random_uuid(),
  identity_key text not null unique,
  title text not null,
  journal text not null default 'RadioGraphics',
  authors text[] not null default '{}',
  publication_date date,
  publication_year integer check (publication_year between 1900 and 2200),
  volume text,
  issue text,
  pages text,
  doi text,
  rsna_url text not null,
  abstract text,
  author_keywords text[] not null default '{}',
  generated_summary text,
  source_collection text not null default 'RG TEAM Top 10',
  source_subspecialty text,
  source_page_url text,
  content_source text not null default 'metadata' check (content_source in ('metadata', 'abstract', 'full_text')),
  metadata_source text not null default 'rsna' check (metadata_source in ('rsna', 'crossref', 'pubmed', 'combined')),
  metadata_status text not null default 'pending' check (metadata_status in ('pending', 'complete', 'failed')),
  enrichment_status text not null default 'pending' check (enrichment_status in ('pending', 'complete', 'failed', 'skipped')),
  embedding_status text not null default 'pending' check (embedding_status in ('pending', 'complete', 'failed', 'skipped')),
  enrichment_source text check (enrichment_source in ('metadata', 'abstract', 'full_text')),
  ingestion_version text not null,
  parser_version text not null,
  taxonomy_version text,
  enrichment_version text,
  enrichment_model text,
  enrichment_input_hash text,
  embedding_model text,
  embedding_version text,
  embedding_input_hash text,
  needs_review boolean not null default false,
  raw_metadata jsonb not null default '{}'::jsonb,
  last_error_code text,
  last_error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_ingested_at timestamptz not null default now()
);

create unique index radiographics_articles_doi_unique
  on public.radiographics_articles (doi) where doi is not null;
create unique index radiographics_articles_rsna_url_unique
  on public.radiographics_articles (rsna_url);
create index radiographics_articles_year_idx on public.radiographics_articles (publication_year);
create index radiographics_articles_subspecialty_idx on public.radiographics_articles (source_subspecialty);

create table public.radiographics_source_entries (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.radiographics_articles(id) on delete cascade,
  source_collection text not null default 'RG TEAM Top 10',
  source_subspecialty text not null,
  source_list_label text,
  source_page_url text not null,
  source_article_url text not null,
  source_title text not null,
  source_position integer,
  parser_version text not null,
  discovered_at timestamptz not null default now(),
  unique nulls not distinct (article_id, source_page_url, source_list_label)
);
create index radiographics_source_entries_article_idx on public.radiographics_source_entries (article_id);
create index radiographics_source_entries_subspecialty_idx on public.radiographics_source_entries (source_subspecialty);

create table public.radiographics_concepts (
  id uuid primary key default gen_random_uuid(),
  canonical_name text not null,
  normalized_key text not null unique,
  concept_type text not null check (concept_type in (
    'subspecialty', 'anatomy', 'pathology', 'imaging_finding', 'modality', 'technique',
    'procedure', 'clinical_scenario', 'differential', 'staging', 'treatment_response', 'complication'
  )),
  description text,
  taxonomy_version text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index radiographics_concepts_name_idx on public.radiographics_concepts (canonical_name);
create index radiographics_concepts_type_idx on public.radiographics_concepts (concept_type);

create table public.radiographics_concept_synonyms (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references public.radiographics_concepts(id) on delete cascade,
  synonym text not null,
  normalized_synonym text not null unique,
  created_at timestamptz not null default now()
);
create index radiographics_concept_synonyms_concept_idx on public.radiographics_concept_synonyms (concept_id);

create table public.radiographics_article_concepts (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.radiographics_articles(id) on delete cascade,
  concept_id uuid not null references public.radiographics_concepts(id) on delete cascade,
  importance text not null check (importance in ('primary', 'major', 'supporting')),
  relevance_score real not null check (relevance_score between 0 and 1),
  confidence real not null check (confidence between 0 and 1),
  relationship_source text not null default 'model' check (relationship_source in ('model', 'manual')),
  enrichment_version text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (article_id, concept_id)
);
create index radiographics_article_concepts_article_idx on public.radiographics_article_concepts (article_id);
create index radiographics_article_concepts_concept_idx on public.radiographics_article_concepts (concept_id);

create table public.radiographics_article_embeddings (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.radiographics_articles(id) on delete cascade,
  embedding extensions.vector(1536) not null,
  embedding_model text not null,
  embedding_version text not null,
  input_hash text not null,
  embedding_created_at timestamptz not null default now(),
  unique (article_id, embedding_model, embedding_version)
);
create index radiographics_article_embeddings_article_idx on public.radiographics_article_embeddings (article_id);
create index radiographics_article_embeddings_hnsw_idx
  on public.radiographics_article_embeddings using hnsw (embedding extensions.vector_cosine_ops);

create table public.radiographics_ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  mode text not null,
  dry_run boolean not null default false,
  status text not null default 'running' check (status in ('running', 'complete', 'failed')),
  parser_version text not null,
  taxonomy_version text not null,
  enrichment_version text not null,
  embedding_version text not null,
  enrichment_model text,
  embedding_model text,
  metrics jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.radiographics_ingestion_failures (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.radiographics_ingestion_runs(id) on delete cascade,
  article_id uuid references public.radiographics_articles(id) on delete set null,
  source_url text,
  stage text not null,
  error_code text not null,
  error_message text not null,
  created_at timestamptz not null default now()
);
create index radiographics_ingestion_failures_run_idx on public.radiographics_ingestion_failures (run_id);

alter table public.radiographics_articles enable row level security;
alter table public.radiographics_source_entries enable row level security;
alter table public.radiographics_concepts enable row level security;
alter table public.radiographics_concept_synonyms enable row level security;
alter table public.radiographics_article_concepts enable row level security;
alter table public.radiographics_article_embeddings enable row level security;
alter table public.radiographics_ingestion_runs enable row level security;
alter table public.radiographics_ingestion_failures enable row level security;

create policy "Authenticated users read RadioGraphics articles"
  on public.radiographics_articles for select to authenticated using (true);
create policy "Authenticated users read RadioGraphics provenance"
  on public.radiographics_source_entries for select to authenticated using (true);
create policy "Authenticated users read RadioGraphics concepts"
  on public.radiographics_concepts for select to authenticated using (true);
create policy "Authenticated users read RadioGraphics synonyms"
  on public.radiographics_concept_synonyms for select to authenticated using (true);
create policy "Authenticated users read RadioGraphics article concepts"
  on public.radiographics_article_concepts for select to authenticated using (true);
create policy "Authenticated users read RadioGraphics embeddings"
  on public.radiographics_article_embeddings for select to authenticated using (true);

create or replace view public.radiographics_article_catalog
with (security_invoker = true) as
select
  a.id,
  a.title,
  a.authors,
  a.publication_date,
  a.publication_year,
  a.doi,
  a.rsna_url,
  a.generated_summary,
  a.source_subspecialty,
  a.content_source,
  a.enrichment_source,
  a.enrichment_status,
  a.embedding_status,
  a.needs_review,
  coalesce(array_agg(c.canonical_name order by ac.relevance_score desc)
    filter (where ac.importance = 'primary'), '{}') as primary_concepts,
  coalesce(array_agg(c.canonical_name order by ac.relevance_score desc)
    filter (where ac.importance = 'major'), '{}') as major_concepts,
  coalesce(array_agg(c.canonical_name order by ac.relevance_score desc)
    filter (where ac.importance = 'supporting'), '{}') as supporting_concepts
from public.radiographics_articles a
left join public.radiographics_article_concepts ac on ac.article_id = a.id
left join public.radiographics_concepts c on c.id = ac.concept_id
group by a.id;

create or replace function public.search_radiographics_articles(
  query_embedding extensions.vector(1536),
  query_concepts text[] default '{}',
  query_subspecialty text default null,
  query_modality text default null,
  result_limit integer default 10
)
returns table (
  article_id uuid, title text, authors text[], publication_date date, doi text, rsna_url text,
  summary text, matched_concepts text[], relevance_score real, semantic_score real, concept_score real
)
language sql stable security invoker set search_path = public, extensions as $$
  with normalized as (
    select distinct coalesce(s.concept_id, c.id) as concept_id
    from unnest(query_concepts) q(value)
    left join radiographics_concepts c on c.normalized_key = lower(regexp_replace(trim(q.value), '[^a-z0-9]+', '_', 'g'))
    left join radiographics_concept_synonyms s on s.normalized_synonym = lower(regexp_replace(trim(q.value), '[^a-z0-9]+', '_', 'g'))
    where coalesce(s.concept_id, c.id) is not null
  ), scored as (
    select a.id, a.title, a.authors, a.publication_date, a.doi, a.rsna_url, a.generated_summary,
      greatest(0, 1 - (e.embedding <=> query_embedding))::real as semantic,
      coalesce(sum(case ac.importance when 'primary' then .30 when 'major' then .20 else .08 end)
        filter (where n.concept_id is not null), 0)::real as concepts,
      coalesce(array_agg(distinct c.canonical_name) filter (where n.concept_id is not null), '{}') as matches,
      case when query_subspecialty is not null and exists (
        select 1 from radiographics_article_concepts x join radiographics_concepts sx on sx.id=x.concept_id
        where x.article_id=a.id and sx.concept_type='subspecialty' and sx.normalized_key=lower(regexp_replace(trim(query_subspecialty), '[^a-z0-9]+', '_', 'g'))
      ) then .08 else 0 end as subspecialty_bonus,
      case when query_modality is not null and exists (
        select 1 from radiographics_article_concepts x join radiographics_concepts mx on mx.id=x.concept_id
        where x.article_id=a.id and mx.concept_type='modality' and mx.normalized_key=lower(regexp_replace(trim(query_modality), '[^a-z0-9]+', '_', 'g'))
      ) then .04 else 0 end as modality_bonus
    from radiographics_articles a
    join radiographics_article_embeddings e on e.article_id=a.id and e.embedding_model=a.embedding_model and e.embedding_version=a.embedding_version
    left join radiographics_article_concepts ac on ac.article_id=a.id
    left join radiographics_concepts c on c.id=ac.concept_id
    left join normalized n on n.concept_id=ac.concept_id
    where a.enrichment_status='complete' and a.embedding_status='complete'
    group by a.id, e.embedding
  )
  select id, title, authors, publication_date, doi, rsna_url, generated_summary, matches,
    (concepts + semantic * .30 + subspecialty_bonus + modality_bonus)::real,
    semantic, concepts
  from scored
  order by (concepts + semantic * .30 + subspecialty_bonus + modality_bonus) desc, publication_date desc nulls last
  limit greatest(1, least(result_limit, 50));
$$;

revoke all on public.radiographics_ingestion_runs from anon, authenticated;
revoke all on public.radiographics_ingestion_failures from anon, authenticated;
revoke execute on function public.search_radiographics_articles(extensions.vector, text[], text, text, integer) from public, anon;
grant execute on function public.search_radiographics_articles(extensions.vector, text[], text, text, integer) to authenticated, service_role;
grant select on public.radiographics_article_catalog to authenticated, service_role;

comment on table public.radiographics_articles is 'Public RadioGraphics metadata/abstract catalog; never patient data or full article text.';
comment on column public.radiographics_source_entries.source_list_label is 'RG TEAM training-level provenance only; excluded from clinical ranking.';
