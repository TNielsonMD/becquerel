-- Extend the existing privileged aggregate RPC with Becqi operational metrics.
create or replace function public.developer_console_snapshot(
  p_scope text default 'beta', p_range text default '30', p_grain text default 'daily',
  p_page integer default 1, p_sort text default 'month', p_workflow text default 'all'
) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  clock timestamptz := now();
  tracking timestamptz;
  since_date timestamptz;
  requested_since timestamptz;
  grain text;
  result jsonb;
begin
  if p_scope not in ('beta','all') or p_range not in ('24h','7','30','90','183','365','all')
    or p_grain not in ('daily','weekly','monthly') or p_page < 1 or p_page > 100000
    or p_sort not in ('month','lifetime','unit','reviews') or p_workflow not in ('all','review','impression','learn','becqi') then
    raise exception 'Invalid console filter';
  end if;
  select tracking_started_at into tracking from public.member_analytics_config where id;
  requested_since := case p_range
    when '24h' then clock-interval '24 hours' when '7' then ((clock at time zone 'America/Chicago')::date-6)::timestamp at time zone 'America/Chicago'
    when '30' then ((clock at time zone 'America/Chicago')::date-29)::timestamp at time zone 'America/Chicago'
    when '90' then ((clock at time zone 'America/Chicago')::date-89)::timestamp at time zone 'America/Chicago'
    when '183' then clock-interval '6 months' when '365' then clock-interval '12 months' else coalesce((select min(created_at) from public.allowed_users),tracking) end;
  since_date := greatest(tracking,requested_since);
  grain := case when p_range='24h' then 'hour' when p_grain='weekly' then 'week' when p_grain='monthly' then 'month' else 'day' end;
  -- All-history charts have a bounded monthly resolution; lifetime totals remain exact.
  if p_range='all' then grain := 'month'; end if;
  with
  members as materialized (
    select a.id,a.first_name||' '||a.last_name as name,a.created_at,a.is_active,a.can_manage_second_look_catalog as developer,
      u.id as user_id,u.created_at as account_created_at,u.last_sign_in_at,p.first_signed_in_at
    from public.allowed_users a left join auth.users u on lower(trim(u.email))=a.email
    left join public.profiles p on p.user_id=u.id
  ),
  selected_members as (select * from members where p_scope='all' or not developer),
  beta as (select * from members where not developer),
  usage as materialized (
    select request_id,count(*) as calls,count(*) filter(where estimated_cost_usd is null) as unpriced,
      coalesce(sum(estimated_cost_usd),0) as cost from public.member_model_usage group by request_id
  ),
  ledger as materialized (
    select r.*, coalesce(u.cost,0) as cost,
      coalesce(u.unpriced,0)+case when r.is_mock then 0 when r.outcome='pending' then 1 else greatest(0,r.model_calls-coalesce(u.calls,0))+r.sdk_retries end as unknown,
      r.outcome='success' and not r.is_mock and r.feature in ('review','impression') as review,
      date_trunc('day',r.started_at at time zone 'America/Chicago') as local_day
    from public.member_api_requests r left join usage u on u.request_id=r.id where r.started_at<=clock
  ),
  requests as materialized (select * from ledger where p_scope='all' or user_id in(select user_id from selected_members)),
  activity as materialized (
    select user_id,started_at as at,feature as feature from ledger where outcome='success' and not is_mock
    union all select user_id,created_at,case when action='learn_open' then 'learn' else 'second_look' end from public.member_interactions where action in ('learn_open','second_look_rating_edit')
    union all select user_id,created_at,'second_look' from public.second_look_feedback_events
  ),
  selected_activity as materialized (select * from activity where user_id in(select user_id from selected_members) and at<=clock),
  exposures as materialized (select * from public.second_look_exposures where user_id in(select user_id from selected_members)),
  touched as (select exposure_id from public.second_look_feedback_events union select exposure_id from public.member_interactions where exposure_id is not null),
  rated as (select distinct on(exposure_id) exposure_id,feedback_type from public.second_look_feedback_events where feedback_type in ('useful','not_useful') order by exposure_id,created_at desc,id desc),
  suggestion_stats as materialized (
    select e.id,e.user_id,e.second_look_concept_id,e.shown_at,(t.exposure_id is not null) as touched,r.feedback_type
    from exposures e left join touched t on t.exposure_id=e.id left join rated r on r.exposure_id=e.id
  ),
  per_user as materialized (
    select m.*,
      coalesce(r.reviews,0) as reviews,coalesce(r.recent,0) as recent,coalesce(r.days,0) as days,coalesce(a.days,0) as product_days,
      coalesce(r.full_count,0) as full_count,coalesce(r.impression_count,0) as impression_count,
      coalesce(r.cost,0) as cost,coalesce(r.month_cost,0) as month_cost,coalesce(r.unknown,0) as unknown,coalesce(r.month_unknown,0) as month_unknown,
      coalesce(s.exposures,0) as exposures,coalesce(s.interactions,0) as interactions,
      s.interactions::numeric/nullif(s.exposures,0) as engagement
    from selected_members m
    left join (select user_id,count(*) filter(where review) as reviews,count(*) filter(where review and started_at>=clock-interval '30 days') as recent,
      count(distinct local_day) filter(where review) as days,count(*) filter(where review and feature='review') as full_count,count(*) filter(where review and feature='impression') as impression_count,
      sum(cost) as cost,sum(unknown) as unknown,sum(cost) filter(where local_day>=date_trunc('month',clock at time zone 'America/Chicago')) as month_cost,
      sum(unknown) filter(where local_day>=date_trunc('month',clock at time zone 'America/Chicago')) as month_unknown from requests group by user_id) r on r.user_id=m.user_id
    left join (select user_id,count(distinct (at at time zone 'America/Chicago')::date) as days from selected_activity group by user_id) a on a.user_id=m.user_id
    left join (select user_id,count(*) as exposures,count(*) filter(where touched) as interactions from suggestion_stats group by user_id) s on s.user_id=m.user_id
  ),
  buckets as (select generate_series(date_trunc(grain,since_date at time zone 'America/Chicago'),date_trunc(grain,clock at time zone 'America/Chicago'),('1 '||grain)::interval) as bucket),
  growth_buckets as (select generate_series(date_trunc(grain,requested_since at time zone 'America/Chicago'),date_trunc(grain,clock at time zone 'America/Chicago'),('1 '||grain)::interval) as bucket),
  series_requests as (
    select date_trunc(grain,started_at at time zone 'America/Chicago') as bucket,
      count(*) filter(where review and feature='review') as full_count,count(*) filter(where review and feature='impression') as impression_count,
      count(distinct user_id) filter(where review and feature='review') as full_users,count(distinct user_id) filter(where review and feature='impression') as impression_users,
      count(*) filter(where feature='becqi' and not is_mock) as becqi_requests,count(distinct user_id) filter(where feature='becqi' and outcome='success' and not is_mock) as becqi_users,
      count(*) as requests,count(*) filter(where review) as reviews,sum(cost) as cost,sum(unknown) as unknown,
      avg(duration_ms) filter(where outcome<>'pending') as average_latency,
      percentile_cont(.9) within group(order by duration_ms) filter(where outcome<>'pending') as p90_latency
    from requests where started_at>=since_date and (p_workflow='all' or feature=p_workflow) group by 1
  ),
  series_activity as (select date_trunc(grain,at at time zone 'America/Chicago') as bucket,count(distinct user_id) as active_users from selected_activity where at>=since_date group by 1),
  chart as (select b.bucket,coalesce(r.full_count,0) as full_count,coalesce(r.impression_count,0) as impression_count,
    coalesce(r.full_users,0) as full_users,coalesce(r.impression_users,0) as impression_users,coalesce(a.active_users,0) as active_users,
    coalesce(r.becqi_requests,0) as becqi_requests,coalesce(r.becqi_users,0) as becqi_users,
    coalesce(r.requests,0) as requests,coalesce(r.reviews,0) as reviews,coalesce(r.cost,0) as cost,coalesce(r.unknown,0) as unknown,r.average_latency,r.p90_latency
    from buckets b left join series_requests r using(bucket) left join series_activity a using(bucket) order by b.bucket),
  study_reviews as (select distinct on(user_id,review_event_id) user_id,review_event_id,modality,body_region,canonical_study_type,context_tags from exposures order by user_id,review_event_id,shown_at,id),
  study as (
    select 'Modality' as dimension,modality as label,count(*) as count from study_reviews group by modality
    union all select 'Body Region',body_region,count(*) from study_reviews group by body_region
    union all select 'Study Type',canonical_study_type,count(*) from study_reviews group by canonical_study_type
    union all select 'Context',tag,count(*) from study_reviews cross join lateral unnest(context_tags) tag group by tag
  ),
  concepts as (select s.second_look_concept_id as id,c.display_name as name,count(*) as exposures,count(*) filter(where touched) as interactions,
    count(*) filter(where feedback_type='useful') as useful,count(*) filter(where feedback_type='not_useful') as negative,
    count(*) filter(where touched)::numeric/nullif(count(*),0) as rate from suggestion_stats s join public.second_look_concepts c on c.id=s.second_look_concept_id group by 1,2),
  windows as (select label,start_at from (values
    ('Today',date_trunc('day',clock at time zone 'America/Chicago') at time zone 'America/Chicago'),
    ('This week',date_trunc('week',clock at time zone 'America/Chicago') at time zone 'America/Chicago'),
    ('This month',date_trunc('month',clock at time zone 'America/Chicago') at time zone 'America/Chicago'),
    ('Last 30 days',clock-interval '30 days'),('Last 90 days',clock-interval '90 days'),('Recorded lifetime',tracking)) w(label,start_at)),
  costs as (select w.label,count(r.id) as requests,count(r.id) filter(where r.review) as reviews,(select count(distinct a.user_id) from activity a where a.at between w.start_at and clock and (p_scope='all' or a.user_id in(select user_id from selected_members))) as active_users,
    coalesce(sum(r.cost),0) as cost,coalesce(sum(r.unknown),0) as unknown from windows w left join requests r on r.started_at>=w.start_at group by w.label,w.start_at order by w.start_at desc),
  workflows as (select f.feature,count(r.id) as requests,coalesce(sum(r.cost),0) as cost,coalesce(sum(r.unknown),0) as unknown,
    count(r.id) filter(where r.outcome='success') as success,count(r.id) filter(where r.outcome='failed') as failed,count(r.id) filter(where r.outcome='pending') as pending,
    avg(r.duration_ms) filter(where r.outcome<>'pending') as average_latency,
    percentile_cont(.5) within group(order by r.duration_ms) filter(where r.outcome<>'pending') as p50_latency,
    percentile_cont(.9) within group(order by r.duration_ms) filter(where r.outcome<>'pending') as p90_latency,
    percentile_cont(.95) within group(order by r.duration_ms) filter(where r.outcome<>'pending') as p95_latency,
    max(r.duration_ms) filter(where r.outcome<>'pending') as max_latency
    from (values('review'),('impression'),('learn'),('becqi')) f(feature) left join requests r on r.feature=f.feature and r.started_at>=since_date group by f.feature),
  model_rows as (select u.model,count(distinct r.id) as requests,sum(u.input_tokens) as input_tokens,sum(u.cached_input_tokens) as cached_input_tokens,sum(u.output_tokens) as output_tokens,
    bool_or(u.input_tokens is null or u.cached_input_tokens is null or u.output_tokens is null) as tokens_incomplete,
    coalesce(sum(u.estimated_cost_usd),0) as cost,count(*) filter(where u.estimated_cost_usd is null) as unknown,
    count(distinct r.id) filter(where r.outcome='success') as success,avg(r.duration_ms) as average_latency,
    percentile_cont(.9) within group(order by r.duration_ms) as p90_latency
    from public.member_model_usage u join requests r on r.id=u.request_id where r.started_at>=since_date group by u.model order by cost desc limit 50),
  recent_failures as (select r.started_at,r.feature,r.http_status,coalesce(r.failure_category,'unknown') as category,r.duration_ms,
    (select string_agg(distinct u.model,', ') from public.member_model_usage u where u.request_id=r.id) as model
    from requests r where outcome='failed' and started_at>=since_date and (p_workflow='all' or feature=p_workflow) order by r.started_at desc limit 30),
  health as (select count(*) as requests,count(*) filter(where outcome='success') as success,count(*) filter(where outcome='failed') as failed,count(*) filter(where outcome='pending') as pending,
    avg(duration_ms) filter(where outcome<>'pending') as average_latency,
    percentile_cont(.5) within group(order by duration_ms) filter(where outcome<>'pending') as p50_latency,
    percentile_cont(.9) within group(order by duration_ms) filter(where outcome<>'pending') as p90_latency,
    percentile_cont(.95) within group(order by duration_ms) filter(where outcome<>'pending') as p95_latency from requests where started_at>=clock-interval '24 hours'),
  beta_activity as (select * from activity where user_id in(select user_id from beta) and at between clock-interval '30 days' and clock),
  beta_cost as (select coalesce(sum(cost),0) as cost,coalesce(sum(unknown),0) as unknown from ledger where user_id in(select user_id from beta) and started_at>=clock-interval '30 days'),
  growth as (select date_trunc(grain,created_at at time zone 'America/Chicago') as bucket,count(*) as approvals,0::bigint as first_logins from selected_members where created_at>=requested_since group by 1
    union all select date_trunc(grain,first_signed_in_at at time zone 'America/Chicago'),0,count(*) from selected_members where first_signed_in_at>=since_date group by 1),
  adoption as (select feature,count(distinct user_id) as users from selected_activity where at>=clock-interval '30 days' group by feature
    union all select 'saved_learn',count(distinct t.user_id) from public.saved_topics t where t.user_id in(select distinct user_id from selected_activity where at>=clock-interval '30 days') and t.saved_at>=clock-interval '30 days'),
  top_users as (select metric,jsonb_agg(to_jsonb(v)-'metric') as users from (
    select 'total' as metric,id,name,reviews::numeric as value from (select * from per_user order by reviews desc,id limit 5) x
    union all select 'recent',id,name,recent from (select * from per_user order by recent desc,id limit 5) x
    union all select 'days',id,name,product_days from (select * from per_user order by product_days desc,id limit 5) x
    union all select 'engagement',id,name,engagement from (select * from per_user where exposures>0 order by engagement desc,id limit 5) x) v group by metric),
  becqi_requests as materialized (select * from requests where feature='becqi' and not is_mock and started_at>=since_date),
  becqi_usage as (select u.* from public.member_model_usage u join becqi_requests r on r.id=u.request_id),
  becqi_sessions as (select conversation_session_id,count(*) as turns from becqi_requests where outcome='success' and conversation_session_id is not null group by 1),
  becqi_month as (select * from requests where feature='becqi' and not is_mock and started_at>=clock-interval '30 days'),
  becqi_series as (
    select date_trunc(grain,r.started_at at time zone 'America/Chicago') as bucket,count(*) as requests,
      count(distinct r.user_id) filter(where r.outcome='success') as users,coalesce(sum(r.cost),0) as cost,sum(r.unknown) as unknown,
      avg(r.duration_ms) filter(where r.outcome<>'pending') as latency
    from becqi_requests r group by 1 order by 1
  ),
  concentration as (select count(*) as users,coalesce(sum(reviews),0) as reviews,avg(reviews) as mean,
    percentile_cont(array[.25,.5,.75,.9]) within group(order by reviews) as quantiles from per_user where user_id in(select user_id from selected_activity)),
  ranked as (select reviews,row_number() over(order by reviews desc) as rank from per_user where user_id in(select user_id from selected_activity))
  select jsonb_build_object(
    'meta',jsonb_build_object('now',clock,'tracking',tracking,'since',since_date,'grain',grain,'scope',p_scope,'members',(select count(*) from selected_members),'signed_up',(select count(*) from selected_members where user_id is not null),'member_pages',greatest(1,ceil((select count(*) from per_user)/25.0)),'highest_cost_member',(select jsonb_build_object('id',id,'name',name,'cost',month_cost,'unknown',month_unknown) from per_user where month_cost>0 order by month_cost desc,id limit 1)),
    'kpis',jsonb_build_object('dau',(select count(distinct user_id) from selected_activity where (at at time zone 'America/Chicago')::date=(clock at time zone 'America/Chicago')::date),
      'wau',(select count(distinct user_id) from selected_activity where at>=clock-interval '7 days'),'mau',(select count(distinct user_id) from selected_activity where at>=clock-interval '30 days'),
      'reviews',(select count(*) from requests where review),'reviews7',(select count(*) from requests where review and started_at>=clock-interval '7 days'),'reviews30',(select count(*) from requests where review and started_at>=clock-interval '30 days'),
      'full_count',(select count(*) from requests where review and feature='review'),'impression_count',(select count(*) from requests where review and feature='impression'),
      'review_users',(select count(distinct user_id) from requests where review)),
    'series',(select coalesce(jsonb_agg(to_jsonb(chart)),'[]') from chart),
    'costs',(select jsonb_agg(to_jsonb(costs)) from costs),'workflows',(select jsonb_agg(to_jsonb(workflows)) from workflows),
    'models',(select coalesce(jsonb_agg(to_jsonb(model_rows)),'[]') from model_rows),
    'members',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select * from per_user order by
      case when p_sort='month' then month_cost when p_sort='lifetime' then cost when p_sort='reviews' then reviews when unknown=0 and reviews>0 then cost/reviews else null end desc nulls last,id limit 25 offset (p_page-1)*25) x),
    'leaders',(select coalesce(jsonb_object_agg(metric,users),'{}') from top_users),
    'distribution',(select to_jsonb(concentration)||jsonb_build_object('top10',case when users>=10 and reviews>0 then (select sum(r.reviews) from ranked r where rank<=ceil(users*.1))/reviews::numeric end,
      'top25',case when users>=10 and reviews>0 then (select sum(r.reviews) from ranked r where rank<=ceil(users*.25))/reviews::numeric end) from concentration),
    'study',jsonb_build_object('reviews',(select count(*) from study_reviews),'mix',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select * from study order by count desc,dimension,label limit 200) x)),
    'second_look',jsonb_build_object('exposures',(select count(*) from suggestion_stats),'interactions',(select count(*) from suggestion_stats where touched),'useful',(select count(*) from suggestion_stats where feedback_type='useful'),'negative',(select count(*) from suggestion_stats where feedback_type='not_useful'),
      'concepts',(select coalesce(jsonb_agg(to_jsonb(x)-'re'-'ri'-'rr'-'ru'-'rn'),'[]') from (select * from (select *,row_number() over(order by exposures desc,id) re,row_number() over(order by interactions desc,id) ri,row_number() over(order by rate desc,id) rr,row_number() over(order by useful desc,id) ru,row_number() over(order by negative desc,id) rn from concepts) ranks where re<=5 or ri<=5 or rr<=5 or ru<=5 or rn<=5) x)),
    'adoption',(select coalesce(jsonb_agg(to_jsonb(adoption)),'[]') from adoption),
    'growth',jsonb_build_object('series',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select b.bucket,coalesce(sum(g.approvals),0) as approvals,case when b.bucket+('1 '||grain)::interval<=tracking at time zone 'America/Chicago' then null else coalesce(sum(g.first_logins),0) end as first_logins,
      (select count(*) from selected_members m where m.created_at at time zone 'America/Chicago'<b.bucket+('1 '||grain)::interval) as cumulative from growth_buckets b left join growth g using(bucket) group by b.bucket order by b.bucket) x),
      'confirmed_logins',(select count(*) from selected_members where last_sign_in_at is not null),'observed_first_logins',(select count(*) from selected_members where first_signed_in_at is not null),
      'average_hours',(select avg(extract(epoch from(first_signed_in_at-created_at))/3600) from selected_members where account_created_at>=tracking and first_signed_in_at>=created_at)),
    'becqi',jsonb_build_object(
      'requests',(select count(*) from becqi_requests),'users',(select count(distinct user_id) from becqi_requests),
      'active_users',(select count(distinct user_id) from becqi_requests where outcome='success'),
      'sessions',(select count(*) from becqi_sessions),'average_turns_per_session',(select avg(turns) from becqi_sessions),
      'average_turn_depth',(select avg(conversation_turn_number) from becqi_requests),
      'context_requests',(select count(*) from becqi_requests where has_case_context),
      'general_requests',(select count(*) from becqi_requests where not has_case_context),
      'search_requests',(select count(*) from becqi_requests where web_search_used),
      'rate_limited',(select count(*) from becqi_requests where failure_category='rate_limit'),
      'success',(select count(*) from becqi_requests where outcome='success'),'failed',(select count(*) from becqi_requests where outcome='failed'),
      'pending',(select count(*) from becqi_requests where outcome='pending'),
      'input_tokens',(select sum(input_tokens) from becqi_usage),'cached_input_tokens',(select sum(cached_input_tokens) from becqi_usage),
      'output_tokens',(select sum(output_tokens) from becqi_usage),'reasoning_tokens',(select sum(reasoning_tokens) from becqi_usage),
      'usage_requests',(select count(distinct request_id) from becqi_usage),
      'tokens_incomplete',(select exists(select 1 from becqi_requests r where r.model_calls>(select count(*) from becqi_usage u where u.request_id=r.id) or r.outcome='pending') or exists(select 1 from becqi_usage where input_tokens is null or output_tokens is null)),
      'cost',(select coalesce(sum(cost),0) from becqi_requests),'unknown',(select coalesce(sum(unknown),0) from becqi_requests),
      'spend_share',(select sum(cost) from becqi_requests)/nullif((select sum(cost) from requests where started_at>=since_date),0),
      'monthly_cost_per_user',case when clock-tracking>=interval '30 days' and (select coalesce(sum(unknown),0) from becqi_month)=0 then
        (select sum(cost) from becqi_month)/nullif((select count(distinct user_id) from becqi_month where outcome='success'),0) else null end,
      'average_latency',(select avg(duration_ms) from becqi_requests where outcome<>'pending'),
      'p50_latency',(select percentile_cont(.5) within group(order by duration_ms) from becqi_requests where outcome<>'pending'),
      'p90_latency',(select percentile_cont(.9) within group(order by duration_ms) from becqi_requests where outcome<>'pending'),
      'p95_latency',(select percentile_cont(.95) within group(order by duration_ms) from becqi_requests where outcome<>'pending'),
      'series',(select coalesce(jsonb_agg(to_jsonb(becqi_series)),'[]') from becqi_series)),
    'snapshot',jsonb_build_object('signed_up',(select count(*) from beta where user_id is not null),'active_users',(select count(distinct user_id) from beta_activity),
      'cost30',(select cost from beta_cost),'unknown',(select unknown from beta_cost),'observed_days',greatest(0,least(30,extract(epoch from(clock-tracking))/86400))),
    'health',(select to_jsonb(health) from health),'failures',(select coalesce(jsonb_agg(to_jsonb(recent_failures)),'[]') from recent_failures),
    'unattributed_cost',(select coalesce(sum(cost),0) from requests where user_id not in(select user_id from selected_members where user_id is not null))
  ) into result;
  return result;
end;
$$;
revoke all on function public.developer_console_snapshot(text,text,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.developer_console_snapshot(text,text,text,integer,text,text) to service_role;
