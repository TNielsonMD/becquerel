-- Extend existing operational ledgers. Never persist clinical inputs or outputs.
alter table public.member_api_requests drop constraint member_api_requests_feature_check;
alter table public.member_api_requests add constraint member_api_requests_feature_check check(feature in ('review','impression','learn','becqi'));
alter table public.member_api_requests drop constraint member_api_requests_failure_category_check;
alter table public.member_api_requests add constraint member_api_requests_failure_category_check check(failure_category in ('authentication','authorization','rate_limit','unknown','malformed_request','oversized_context','timeout','model_error','interrupted','unavailable'));
alter table public.member_api_requests
  add column model text,
  add column reasoning_effort text check(reasoning_effort in ('low','medium','high','xhigh','max')),
  add column review_mode text check(review_mode in ('full','impression_only')),
  add column has_case_context boolean,
  add column case_context_version integer check(case_context_version>0),
  add column conversation_session_id uuid,
  add column conversation_turn_number integer check(conversation_turn_number>0),
  add column web_search_used boolean;
-- Total tokens derive from input + output; reasoning and cached tokens are subsets.
create index member_becqi_user_time on public.member_api_requests(user_id,started_at desc) where feature='becqi';

-- One row/user, a rolling 24h timestamp window, and a crash-recoverable 5 minute lease.
create table public.becqi_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active_request_id uuid,
  lease_until timestamptz,
  request_times timestamptz[] not null default '{}'
);
alter table public.becqi_rate_limits enable row level security;
revoke all on public.becqi_rate_limits from anon,authenticated;
grant all on public.becqi_rate_limits to service_role;
create function public.acquire_becqi_generation(p_user_id uuid,p_request_id uuid,p_minute integer,p_hour integer,p_day integer)
returns jsonb language plpgsql security definer set search_path=public as $$
declare row public.becqi_rate_limits; clock timestamptz := clock_timestamp(); times timestamptz[]; cutoff timestamptz; retry integer;
begin
  if least(p_minute,p_hour,p_day)<1 or greatest(p_minute,p_hour,p_day)>100000 then raise exception 'Invalid limit'; end if;
  insert into public.becqi_rate_limits(user_id) values(p_user_id) on conflict do nothing;
  select * into row from public.becqi_rate_limits where user_id=p_user_id for update;
  if row.active_request_id is not null and row.lease_until>clock then
    return jsonb_build_object('allowed',false,'concurrent',true,'retry_after',greatest(1,ceil(extract(epoch from(row.lease_until-clock)))));
  end if;
  select coalesce(array_agg(t order by t),'{}') into times from unnest(row.request_times) t where t>clock-interval '1 day';
  if cardinality(times)>=p_day then cutoff := times[cardinality(times)-p_day+1]+interval '1 day'; end if;
  if (select count(*) from unnest(times) t where t>clock-interval '1 hour')>=p_hour then
    cutoff := greatest(cutoff,(select t+interval '1 hour' from unnest(times) t where t>clock-interval '1 hour' order by t desc offset p_hour-1 limit 1));
  end if;
  if (select count(*) from unnest(times) t where t>clock-interval '1 minute')>=p_minute then
    cutoff := greatest(cutoff,(select t+interval '1 minute' from unnest(times) t where t>clock-interval '1 minute' order by t desc offset p_minute-1 limit 1));
  end if;
  if cutoff is not null then
    return jsonb_build_object('allowed',false,'concurrent',false,'retry_after',greatest(1,ceil(extract(epoch from(cutoff-clock)))));
  end if;
  update public.becqi_rate_limits set active_request_id=p_request_id,lease_until=clock+interval '5 minutes',request_times=array_append(times,clock) where user_id=p_user_id;
  return jsonb_build_object('allowed',true,'concurrent',false,'retry_after',0);
end; $$;
create function public.release_becqi_generation(p_user_id uuid,p_request_id uuid) returns void
language sql security definer set search_path=public as $$
  update public.becqi_rate_limits set active_request_id=null,lease_until=null where user_id=p_user_id and active_request_id=p_request_id;
$$;
revoke all on function public.acquire_becqi_generation(uuid,uuid,integer,integer,integer),public.release_becqi_generation(uuid,uuid) from public,anon,authenticated;
grant execute on function public.acquire_becqi_generation(uuid,uuid,integer,integer,integer),public.release_becqi_generation(uuid,uuid) to service_role;

-- Public paper metadata reuses the existing Library. No answer/case summary column.
alter table public.saved_articles drop constraint saved_articles_source_type_check;
alter table public.saved_articles add constraint saved_articles_source_type_check check(source_type in ('radiographics','radiopaedia','acr','paper'));

alter table public.saved_articles add column external_doi text check(length(external_doi)<=200),add column external_journal text check(length(external_journal)<=500);
