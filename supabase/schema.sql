-- Base schema. Apply all files in supabase/migrations afterward.
-- No report text belongs in these tables.

create table if not exists knowledge_topics (
  topic_key text primary key,
  title text not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists profiles (
  user_id uuid primary key,
  username text not null,
  theme text not null default 'refined-blue',
  track_learning boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists saved_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  topic_key text not null references knowledge_topics(topic_key),
  saved_at timestamptz not null default now(),
  unique(user_id, topic_key)
);

create table if not exists learning_stats (
  user_id uuid not null,
  topic_key text not null,
  encounter_count integer not null default 0,
  second_look_count integer not null default 0,
  accepted_edit_count integer not null default 0,
  last_seen_at timestamptz,
  primary key(user_id, topic_key)
);

-- Beta usefulness feedback for Second Look suggestions.
-- One row represents one displayed suggestion. It contains concept metadata only;
-- report text and patient identifiers must never be written here.
create table if not exists second_look_feedback (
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
  on second_look_feedback(feedback_key);

create index if not exists second_look_feedback_association_idx
  on second_look_feedback(finding_key, association_key);

create index if not exists second_look_feedback_feedback_idx
  on second_look_feedback(feedback);

-- Convenient aggregate for future ranking work. The application does not yet
-- automatically change clinical ranking from these values; beta data is collected first.
create or replace view second_look_feedback_summary as
select
  feedback_key,
  finding_key,
  association_key,
  count(*) as shown_count,
  count(*) filter (where feedback = 'useful') as useful_count,
  count(*) filter (where feedback = 'not_useful') as not_useful_count,
  case
    when count(*) filter (where feedback is not null) = 0 then null
    else round(
      100.0 * count(*) filter (where feedback = 'useful')
      / count(*) filter (where feedback is not null),
      1
    )
  end as useful_vote_percent
from second_look_feedback
group by feedback_key, finding_key, association_key;
