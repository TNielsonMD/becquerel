-- Apply after Task 4C.1 and before deploying the shared Phase I caller.
-- Existing resolver, tables, constraints, RLS and old writer contracts are retained.
begin;
create function public.persist_second_look_review(
  p_user_id uuid, p_operation_id text, p_canonical_study_type text,
  p_modality text, p_body_region text, p_context_tags text[],
  p_exposures jsonb, p_seen_at timestamptz
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  event_id uuid;
  item record;
  result jsonb;
begin
  if jsonb_typeof(p_exposures) is distinct from 'array' or p_seen_at is null then
    raise exception 'Invalid Second Look persistence batch' using errcode = '22023';
  end if;
  if jsonb_array_length(p_exposures) > 4 then
    raise exception 'Invalid Second Look persistence batch' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_exposures) e
      where jsonb_typeof(e) <> 'object') then
    raise exception 'Invalid Second Look persistence batch' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_exposures) e
      where e ?| array['user_id', 'review_event_id']) then
    raise exception 'Second Look ownership violation' using errcode = '42501';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_exposures)
      as x(second_look_concept_id uuid, context_scope text)
      group by x.second_look_concept_id, x.context_scope having count(*) > 1) then
    raise exception 'Duplicate Second Look persistence key' using errcode = '22023';
  end if;

  -- Reuse the established identity policy INSIDE this transaction, never duplicate it.
  event_id := public.resolve_second_look_review_event(p_user_id, p_operation_id,
    p_canonical_study_type, p_modality, p_body_region, p_context_tags);
  perform 1 from public.review_events e
    where e.id = event_id and e.user_id = p_user_id for update;
  if not found or exists (select 1 from public.second_look_exposures e
      where e.review_event_id = event_id and e.user_id <> p_user_id) then
    raise exception 'Second Look ownership violation' using errcode = '42501';
  end if;

  insert into public.second_look_exposures (
    id, review_event_id, user_id, second_look_concept_id, context_scope,
    feedback_key, finding_key, canonical_study_type, modality, body_region,
    context_tags, severity, confidence, model_rank, display_rank, source, shown_at
  ) select x.id, event_id, p_user_id, x.second_look_concept_id, x.context_scope,
    x.feedback_key, x.finding_key, x.canonical_study_type, x.modality, x.body_region,
    x.context_tags, x.severity, x.confidence, x.model_rank, x.display_rank, x.source, x.shown_at
  from jsonb_to_recordset(p_exposures) as x(
    id uuid, second_look_concept_id uuid, context_scope text, feedback_key text,
    finding_key text, canonical_study_type text, modality text, body_region text,
    context_tags text[], severity text, confidence text, model_rank integer,
    display_rank integer, source text, shown_at timestamptz, utility_state text
  ) order by x.second_look_concept_id, x.context_scope
  on conflict (review_event_id, second_look_concept_id, context_scope) do nothing;

  -- Deterministic lock order also across distinct operations sharing utility keys.
  -- Do not overwrite a rating changed by the existing feedback RPC.
  for item in select * from jsonb_to_recordset(p_exposures)
    as x(second_look_concept_id uuid, context_scope text, utility_state text)
    order by x.second_look_concept_id, x.context_scope
  loop
    insert into public.second_look_user_utility_state (
      user_id, second_look_concept_id, context_scope, utility_state,
      first_seen_at, last_seen_at, updated_at
    ) values (p_user_id, item.second_look_concept_id, item.context_scope,
      item.utility_state, p_seen_at, p_seen_at, p_seen_at)
    on conflict (user_id, second_look_concept_id, context_scope) do nothing;
    update public.second_look_user_utility_state
      set last_seen_at = p_seen_at, updated_at = p_seen_at
      where user_id = p_user_id and second_look_concept_id = item.second_look_concept_id
        and context_scope = item.context_scope;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('id', e.id,
    'second_look_concept_id', e.second_look_concept_id, 'context_scope', e.context_scope)
    order by e.second_look_concept_id, e.context_scope), '[]'::jsonb)
    into result from public.second_look_exposures e
    where e.review_event_id = event_id and e.user_id = p_user_id;
  return result;
end;
$$;
revoke all on function public.persist_second_look_review(uuid,text,text,text,text,text[],jsonb,timestamptz) from public, anon, authenticated;
grant execute on function public.persist_second_look_review(uuid,text,text,text,text,text[],jsonb,timestamptz) to service_role;
commit;
