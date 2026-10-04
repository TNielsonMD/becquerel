-- Beta Phase I: contextual, user-owned Second Look utility observations.
-- This schema stores derived concept/context metadata only. It must never store
-- report text, findings, impressions, patient identifiers, or raw model input.

alter table public.allowed_users
  add column if not exists can_manage_second_look_catalog boolean not null default false;

create table public.second_look_concepts (
  id uuid primary key default gen_random_uuid(),
  concept_key text not null unique check (concept_key ~ '^[a-z][a-z0-9_]{1,119}$'),
  display_name text not null check (length(trim(display_name)) between 2 and 180),
  canonical_prompt_text text check (canonical_prompt_text is null or length(trim(canonical_prompt_text)) between 2 and 500),
  lifecycle_status text not null default 'candidate' check (lifecycle_status in ('candidate', 'validated', 'low_utility', 'deprecated')),
  default_severity text not null check (default_severity in ('high', 'medium', 'low')),
  taxonomy_version integer not null default 1 check (taxonomy_version > 0),
  context_rules jsonb not null default '{}'::jsonb check (jsonb_typeof(context_rules) = 'object'),
  merged_into_id uuid references public.second_look_concepts(id) on delete restrict,
  validated_by uuid references auth.users(id) on delete set null,
  validated_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  curation_note text check (curation_note is null or length(curation_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (merged_into_id is null or merged_into_id <> id),
  check ((lifecycle_status = 'validated') = (validated_at is not null and validated_by is not null))
);

create table public.second_look_concept_aliases (
  alias_key text primary key check (alias_key ~ '^[a-z][a-z0-9_]{1,119}$'),
  concept_id uuid not null references public.second_look_concepts(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.review_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id text not null unique check (length(request_id) between 8 and 160),
  canonical_study_type text not null check (canonical_study_type ~ '^[a-z][a-z0-9_]{1,119}$'),
  modality text not null check (modality ~ '^[a-z][a-z0-9_]{1,79}$'),
  body_region text not null check (body_region ~ '^[a-z][a-z0-9_]{1,79}$'),
  context_tags text[] not null default '{}',
  analytics_schema_version integer not null default 1 check (analytics_schema_version > 0),
  created_at timestamptz not null default now()
);

create table public.second_look_exposures (
  id uuid primary key default gen_random_uuid(),
  review_event_id uuid not null references public.review_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  second_look_concept_id uuid not null references public.second_look_concepts(id) on delete restrict,
  context_scope text not null check (context_scope ~ '^[a-z0-9_]+(\|[a-z0-9_]+)*$' and length(context_scope) <= 500),
  feedback_key text not null check (feedback_key ~ '^[a-z][a-z0-9_]{1,119}$'),
  finding_key text not null check (finding_key ~ '^[a-z][a-z0-9_]{1,119}$'),
  canonical_study_type text not null,
  modality text not null,
  body_region text not null,
  context_tags text[] not null default '{}',
  severity text not null check (severity in ('high', 'medium', 'low')),
  confidence text not null check (confidence in ('high', 'possible', 'needs_image_confirmation')),
  model_rank integer not null check (model_rank between 1 and 20),
  display_rank integer not null check (display_rank between 1 and 20),
  source text not null default 'model_generated' check (source in ('model_generated', 'catalog', 'manual')),
  shown_at timestamptz not null default now(),
  unique (review_event_id, second_look_concept_id, context_scope)
);

create table public.second_look_feedback_events (
  id uuid primary key default gen_random_uuid(),
  client_event_id uuid not null unique,
  exposure_id uuid not null references public.second_look_exposures(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  second_look_concept_id uuid not null references public.second_look_concepts(id) on delete restrict,
  context_scope text not null,
  feedback_type text not null check (feedback_type in ('useful', 'not_useful', 'checked', 'missed')),
  created_at timestamptz not null default now()
);

create table public.second_look_user_utility_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  second_look_concept_id uuid not null references public.second_look_concepts(id) on delete restrict,
  context_scope text not null,
  utility_state text not null default 'unrated' check (utility_state in ('unrated', 'useful', 'not_useful')),
  first_seen_at timestamptz not null,
  last_seen_at timestamptz not null,
  first_feedback_at timestamptz,
  last_feedback_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, second_look_concept_id, context_scope)
);

create table public.second_look_catalog_audit (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references public.second_look_concepts(id) on delete restrict,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('validate', 'mark_low_utility', 'deprecate', 'restore', 'edit', 'merge', 'alias')),
  target_concept_id uuid references public.second_look_concepts(id) on delete restrict,
  changes jsonb not null default '{}'::jsonb check (jsonb_typeof(changes) = 'object'),
  created_at timestamptz not null default now()
);

alter table public.second_look_feedback
  add column if not exists exposure_id uuid references public.second_look_exposures(id) on delete set null,
  add column if not exists second_look_concept_id uuid references public.second_look_concepts(id) on delete set null,
  add column if not exists context_scope text;

create index second_look_concepts_lifecycle_idx on public.second_look_concepts(lifecycle_status, created_at desc);
create index second_look_concepts_merged_idx on public.second_look_concepts(merged_into_id) where merged_into_id is not null;
create index review_events_user_created_idx on public.review_events(user_id, created_at desc);
create index review_events_study_idx on public.review_events(canonical_study_type, modality, body_region, created_at desc);
create index second_look_exposures_user_concept_context_idx on public.second_look_exposures(user_id, second_look_concept_id, context_scope, shown_at desc);
create index second_look_exposures_concept_context_idx on public.second_look_exposures(second_look_concept_id, context_scope, shown_at desc);
create index second_look_exposures_review_idx on public.second_look_exposures(review_event_id, display_rank);
create index second_look_feedback_events_user_concept_context_idx on public.second_look_feedback_events(user_id, second_look_concept_id, context_scope, created_at desc);
create index second_look_feedback_events_concept_context_idx on public.second_look_feedback_events(second_look_concept_id, context_scope, created_at desc);
create index second_look_utility_state_concept_context_idx on public.second_look_user_utility_state(second_look_concept_id, context_scope, utility_state);
create index second_look_catalog_audit_concept_idx on public.second_look_catalog_audit(concept_id, created_at desc);

alter table public.second_look_concepts enable row level security;
alter table public.second_look_concept_aliases enable row level security;
alter table public.review_events enable row level security;
alter table public.second_look_exposures enable row level security;
alter table public.second_look_feedback_events enable row level security;
alter table public.second_look_user_utility_state enable row level security;
alter table public.second_look_catalog_audit enable row level security;

create policy "Users read own review events" on public.review_events for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users read own Second Look exposures" on public.second_look_exposures for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users read own Second Look feedback events" on public.second_look_feedback_events for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users read own Second Look utility state" on public.second_look_user_utility_state for select to authenticated using ((select auth.uid()) = user_id);

-- Global catalogs and audit history intentionally have no browser-client policies.
-- Discovery and curation use authenticated server routes with the service role.

create or replace view public.second_look_global_utility as
with eligible as (
  select count(*)::bigint as eligible_beta_user_count
  from public.allowed_users where is_active
),
resolved_exposures as (
  select e.*,
    coalesce(c.merged_into_id, c.id) as resolved_concept_id
  from public.second_look_exposures e
  join public.second_look_concepts c on c.id = e.second_look_concept_id
),
latest_feedback as (
  select distinct on (f.user_id, coalesce(c.merged_into_id, c.id), f.context_scope)
    f.user_id,
    coalesce(c.merged_into_id, c.id) as resolved_concept_id,
    f.context_scope,
    f.feedback_type,
    f.created_at
  from public.second_look_feedback_events f
  join public.second_look_concepts c on c.id = f.second_look_concept_id
  where f.feedback_type in ('useful', 'not_useful')
  order by f.user_id, coalesce(c.merged_into_id, c.id), f.context_scope, f.created_at desc, f.id desc
),
exposure_stats as (
  select resolved_concept_id, context_scope,
    min(canonical_study_type) as canonical_study_type,
    min(modality) as modality,
    min(body_region) as body_region,
    min(severity) as severity,
    count(*)::bigint as total_exposures,
    count(distinct user_id)::bigint as unique_users_shown,
    min(shown_at) as first_seen,
    max(shown_at) as last_seen
  from resolved_exposures
  group by resolved_concept_id, context_scope
),
feedback_stats as (
  select resolved_concept_id, context_scope,
    count(*)::bigint as unique_users_with_feedback,
    count(*) filter (where feedback_type = 'useful')::bigint as unique_users_rating_useful,
    count(*) filter (where feedback_type = 'not_useful')::bigint as unique_users_rating_not_useful
  from latest_feedback
  group by resolved_concept_id, context_scope
)
select c.id as concept_id, c.concept_key, c.display_name, c.canonical_prompt_text,
  c.lifecycle_status, c.default_severity, c.taxonomy_version, c.context_rules,
  es.context_scope, es.canonical_study_type, es.modality, es.body_region, es.severity,
  eligible.eligible_beta_user_count, es.total_exposures, es.unique_users_shown,
  coalesce(fs.unique_users_with_feedback, 0)::bigint as unique_users_with_feedback,
  coalesce(fs.unique_users_rating_useful, 0)::bigint as unique_users_rating_useful,
  coalesce(fs.unique_users_rating_not_useful, 0)::bigint as unique_users_rating_not_useful,
  case when eligible.eligible_beta_user_count = 0 then 0 else es.unique_users_shown::numeric / eligible.eligible_beta_user_count end as coverage_rate,
  case when eligible.eligible_beta_user_count = 0 then 0 else coalesce(fs.unique_users_with_feedback, 0)::numeric / eligible.eligible_beta_user_count end as feedback_coverage_rate,
  case when coalesce(fs.unique_users_with_feedback, 0) = 0 then null else coalesce(fs.unique_users_rating_useful, 0)::numeric / fs.unique_users_with_feedback end as utility_rate,
  es.first_seen, es.last_seen, c.created_at as concept_created_at, c.updated_at as concept_updated_at
from exposure_stats es
join public.second_look_concepts c on c.id = es.resolved_concept_id
cross join eligible
left join feedback_stats fs on fs.resolved_concept_id = es.resolved_concept_id and fs.context_scope = es.context_scope;

revoke all on public.second_look_global_utility from anon, authenticated;

-- One atomic server-only operation records a rating change, updates the compact
-- current state, and keeps the pre-Phase-I feedback table compatible. The event
-- insert is idempotent while a later distinct event can intentionally change a vote.
create or replace function public.record_second_look_feedback(
  p_user_id uuid,
  p_exposure_id uuid,
  p_client_event_id uuid,
  p_feedback_type text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  exposure_row public.second_look_exposures%rowtype;
  concept_key_value text;
  event_inserted integer;
  event_time timestamptz := now();
begin
  if p_feedback_type not in ('useful', 'not_useful') then
    raise exception 'Unsupported Phase I feedback type';
  end if;

  select * into exposure_row
  from public.second_look_exposures
  where id = p_exposure_id and user_id = p_user_id;

  if not found then
    raise exception 'Second Look exposure not found';
  end if;

  insert into public.second_look_feedback_events (
    client_event_id, exposure_id, user_id, second_look_concept_id,
    context_scope, feedback_type, created_at
  ) values (
    p_client_event_id, exposure_row.id, p_user_id,
    exposure_row.second_look_concept_id, exposure_row.context_scope,
    p_feedback_type, event_time
  ) on conflict (client_event_id) do nothing;

  get diagnostics event_inserted = row_count;
  if event_inserted = 0 then return; end if;

  insert into public.second_look_user_utility_state (
    user_id, second_look_concept_id, context_scope, utility_state,
    first_seen_at, last_seen_at, first_feedback_at, last_feedback_at, updated_at
  ) values (
    p_user_id, exposure_row.second_look_concept_id, exposure_row.context_scope,
    p_feedback_type, exposure_row.shown_at, exposure_row.shown_at,
    event_time, event_time, event_time
  )
  on conflict (user_id, second_look_concept_id, context_scope) do update set
    utility_state = excluded.utility_state,
    last_seen_at = greatest(public.second_look_user_utility_state.last_seen_at, excluded.last_seen_at),
    first_feedback_at = coalesce(public.second_look_user_utility_state.first_feedback_at, excluded.first_feedback_at),
    last_feedback_at = excluded.last_feedback_at,
    updated_at = excluded.updated_at;

  select concept_key into concept_key_value
  from public.second_look_concepts where id = exposure_row.second_look_concept_id;

  insert into public.second_look_feedback (
    id, user_id, surface, feedback_key, finding_key, association_key,
    study_tags, priority, feedback, shown_at, feedback_at,
    exposure_id, second_look_concept_id, context_scope
  ) values (
    exposure_row.id, p_user_id, 'second_look', exposure_row.feedback_key,
    exposure_row.finding_key, concept_key_value, exposure_row.context_tags,
    exposure_row.severity, p_feedback_type, exposure_row.shown_at, event_time,
    exposure_row.id, exposure_row.second_look_concept_id, exposure_row.context_scope
  )
  on conflict (id) do update set
    feedback = excluded.feedback,
    feedback_at = excluded.feedback_at,
    exposure_id = excluded.exposure_id,
    second_look_concept_id = excluded.second_look_concept_id,
    context_scope = excluded.context_scope;
end;
$$;

revoke all on function public.record_second_look_feedback(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_second_look_feedback(uuid, uuid, uuid, text) to service_role;

comment on table public.second_look_concepts is 'Global PHI-free Second Look concept catalog; manual lifecycle decisions are authoritative.';
comment on table public.review_events is 'Metadata-only review identity for idempotent Second Look analytics; never report content.';
comment on table public.second_look_exposures is 'Atomic PHI-free record of a Second Look concept selected for display.';
comment on table public.second_look_feedback_events is 'Atomic user-owned Second Look feedback history; checked/missed values are reserved for a future phase.';
comment on table public.second_look_user_utility_state is 'Contextual current Phase I utility state; never a competency or missed-finding record.';
comment on column public.allowed_users.can_manage_second_look_catalog is 'Server-only permission for global Second Look corpus curation.';

-- Explicitly authorize the existing initial global-content curator.
update public.allowed_users
set can_manage_second_look_catalog = true
where lower(trim(first_name)) = 'tanner'
  and lower(trim(last_name)) = 'nielson'
  and is_active = true;
