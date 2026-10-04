-- User-specific, PHI-free educational Library persistence.
-- No report text, patient identifiers, or case-specific content belongs here.

alter table public.saved_topics add column if not exists title text;
alter table public.saved_topics add column if not exists description text;
alter table public.saved_topics add column if not exists icon_key text;
alter table public.saved_topics add column if not exists source text not null default 'learn';
alter table public.saved_topics add column if not exists updated_at timestamptz not null default now();

update public.saved_topics
set title = initcap(replace(topic_key, '_', ' ')),
    description = 'Saved radiology learning topic.'
where title is null or description is null;

alter table public.saved_topics alter column title set not null;
alter table public.saved_topics alter column description set not null;
alter table public.saved_topics add constraint saved_topics_title_length_check check (length(title) between 2 and 160) not valid;
alter table public.saved_topics validate constraint saved_topics_title_length_check;
alter table public.saved_topics add constraint saved_topics_description_length_check check (length(description) between 2 and 600) not valid;
alter table public.saved_topics validate constraint saved_topics_description_length_check;
create index if not exists saved_topics_recent_idx on public.saved_topics(user_id, saved_at desc);

create table if not exists public.saved_articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_type text not null check (source_type in ('radiographics', 'radiopaedia', 'acr')),
  source_id text not null,
  radiographics_article_id uuid references public.radiographics_articles(id) on delete cascade,
  external_title text,
  external_summary text,
  external_publication_year integer check (external_publication_year between 1900 and 2200),
  external_url text,
  created_at timestamptz not null default now(),
  unique (user_id, source_type, source_id),
  check (
    (source_type = 'radiographics' and radiographics_article_id is not null and external_title is null and external_url is null)
    or
    (source_type <> 'radiographics' and radiographics_article_id is null and external_title is not null and external_url is not null)
  )
);

create index if not exists saved_articles_recent_idx on public.saved_articles(user_id, created_at desc);
create index if not exists saved_articles_radiographics_idx on public.saved_articles(radiographics_article_id) where radiographics_article_id is not null;

alter table public.saved_articles enable row level security;
create policy "Users read own saved articles" on public.saved_articles for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own saved articles" on public.saved_articles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users delete own saved articles" on public.saved_articles for delete to authenticated using ((select auth.uid()) = user_id);

comment on table public.saved_topics is 'User-owned PHI-free canonical educational topics; never report or patient text.';
comment on table public.saved_articles is 'User-owned references to global or external educational articles; never report or patient text.';
comment on column public.saved_articles.radiographics_article_id is 'References the global RadioGraphics catalog; metadata is not duplicated per user.';
