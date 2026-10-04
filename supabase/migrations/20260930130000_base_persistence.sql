-- Base persistence schema required by the private-beta authentication migration.
-- Stores account preferences, canonical topic references, and concept-level feedback only.
-- Report text, clinical histories, findings, impressions, accessions, and review output
-- must never be stored in these tables.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key,
  username text not null,
  theme text not null default 'refined-blue',
  track_learning boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.saved_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  topic_key text not null,
  saved_at timestamptz not null default now(),
  unique (user_id, topic_key)
);

-- One row represents one displayed Second Look suggestion. Only stable concept
-- metadata is stored; report text and patient identifiers are prohibited.
create table if not exists public.second_look_feedback (
  id uuid primary key,
  user_id uuid,
  anonymous_user_id uuid,
  surface text not null default 'second_look' check (surface = 'second_look'),
  feedback_key text not null,
  finding_key text not null,
  association_key text not null,
  study_tags text[] not null default '{}',
  priority text not null check (priority in ('high', 'medium', 'low')),
  feedback text check (feedback in ('useful', 'not_useful')),
  shown_at timestamptz not null default now(),
  feedback_at timestamptz
);

create index if not exists second_look_feedback_key_idx
  on public.second_look_feedback(feedback_key);

create index if not exists second_look_feedback_association_idx
  on public.second_look_feedback(finding_key, association_key);

create index if not exists second_look_feedback_feedback_idx
  on public.second_look_feedback(feedback);

