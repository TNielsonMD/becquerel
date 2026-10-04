-- Internal metadata only. No clinical text or arbitrary event payloads.
create table public.member_analytics_config (
  id boolean primary key default true check (id),
  tracking_started_at timestamptz not null default now()
);
insert into public.member_analytics_config(id) values(true);

alter table public.profiles add column first_signed_in_at timestamptz;
-- Existing first sign-ins cannot safely be reconstructed from profile dates.
create table public.model_pricing (
  id uuid primary key default gen_random_uuid(),
  model text not null,
  effective_from timestamptz not null,
  input_usd_per_million numeric not null check (input_usd_per_million >= 0),
  cached_input_usd_per_million numeric not null check (cached_input_usd_per_million >= 0),
  output_usd_per_million numeric not null check (output_usd_per_million >= 0),
  unique(model,effective_from)
);
create table public.member_api_requests (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null check(feature in ('review','impression','learn')),
  started_at timestamptz not null,
  finished_at timestamptz,
  outcome text not null check(outcome in ('pending','success','failed')),
  model_calls integer not null default 0 check(model_calls >= 0),
  duration_ms integer not null check(duration_ms >= 0),
  is_mock boolean not null default false,
  sdk_retries integer not null default 0 check(sdk_retries >= 0)
);
create table public.member_model_usage (
  id uuid primary key,
  request_id uuid not null references public.member_api_requests(id) on delete cascade,
  model text not null,
  provider_response_id text,
  input_tokens bigint check(input_tokens >= 0),
  cached_input_tokens bigint check(cached_input_tokens >= 0),
  output_tokens bigint check(output_tokens >= 0),
  reasoning_tokens bigint check(reasoning_tokens >= 0),
  pricing_id uuid references public.model_pricing(id),
  estimated_cost_usd numeric check(estimated_cost_usd >= 0),
  check(cached_input_tokens <= input_tokens)
);
create table public.member_interactions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check(action in ('learn_open','edits_view','impression_view','impression_copy','mode_full','mode_impression','second_look_rating_edit','edit_apply','impression_apply')),
  exposure_id uuid references public.second_look_exposures(id) on delete cascade,
  topic_key text check(topic_key ~ '^[a-z][a-z0-9_]{1,119}$'),
  created_at timestamptz not null default now()
);
create index member_requests_user_time on public.member_api_requests(user_id, started_at desc);
create unique index member_usage_provider_response on public.member_model_usage(provider_response_id) where provider_response_id is not null;
create index member_usage_request on public.member_model_usage(request_id);
create index member_interactions_user_time on public.member_interactions(user_id,created_at desc);
alter table public.member_analytics_config enable row level security;
alter table public.model_pricing enable row level security;
alter table public.member_api_requests enable row level security;
alter table public.member_model_usage enable row level security;
alter table public.member_interactions enable row level security;
revoke all on public.member_analytics_config, public.model_pricing, public.member_api_requests, public.member_model_usage, public.member_interactions from anon, authenticated;
-- Reads/writes are exclusively through authorized server routes with service role.

grant all on public.member_analytics_config, public.model_pricing, public.member_api_requests, public.member_model_usage, public.member_interactions to service_role;
