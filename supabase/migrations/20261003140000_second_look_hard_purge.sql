-- Developer-only hard purge for erroneous Phase I review observations.
-- This stores no purge tombstone or clinical payload. The operation is exposed
-- only to the service role and runs atomically inside one database function.

create or replace function public.second_look_concept_is_purge_orphan(
  p_concept_id uuid,
  p_review_event_id uuid
) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.second_look_concepts c
    where c.id = p_concept_id
      and c.lifecycle_status = 'candidate'
      and c.merged_into_id is null
      and c.updated_by is null
      and c.curation_note is null
      and not exists (
        select 1 from public.second_look_exposures e
        where e.second_look_concept_id = c.id
          and e.review_event_id <> p_review_event_id
      )
      and not exists (
        select 1 from public.second_look_feedback sf
        where sf.second_look_concept_id = c.id
          and (
            sf.exposure_id is null
            or not exists (
              select 1 from public.second_look_exposures e
              where e.id = sf.exposure_id and e.review_event_id = p_review_event_id
            )
          )
      )
      and not exists (
        select 1 from public.second_look_user_utility_state s
        where s.second_look_concept_id = c.id
          and not exists (
            select 1 from public.second_look_exposures e
            where e.review_event_id = p_review_event_id
              and e.user_id = s.user_id
              and e.second_look_concept_id = s.second_look_concept_id
              and e.context_scope = s.context_scope
          )
      )
      and not exists (select 1 from public.second_look_concept_aliases a where a.concept_id = c.id)
      and not exists (select 1 from public.second_look_concept_applicability a where a.second_look_concept_id = c.id)
      and not exists (
        select 1 from public.second_look_catalog_audit a
        where a.concept_id = c.id or a.target_concept_id = c.id
      )
      and not exists (select 1 from public.second_look_concepts child where child.merged_into_id = c.id)
  );
$$;

create or replace function public.second_look_taxonomy_is_purge_orphan(
  p_taxonomy_value_id uuid,
  p_review_event_id uuid
) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.second_look_taxonomy_values v
    where v.id = p_taxonomy_value_id
      and v.status = 'candidate'
      and v.created_by is null
      and v.updated_by is null
      and not exists (select 1 from public.second_look_concept_applicability a where a.taxonomy_value_id = v.id)
      and not exists (select 1 from public.second_look_taxonomy_aliases a where a.taxonomy_value_id = v.id)
      and not exists (
        select 1 from public.second_look_taxonomy_audit a
        where a.taxonomy_value_id = v.id or a.target_taxonomy_value_id = v.id
      )
      and not exists (select 1 from public.second_look_taxonomy_values child where child.modality_id = v.id)
      and not exists (
        select 1 from public.review_events r
        where r.id <> p_review_event_id
          and (
            (v.dimension = 'study_type' and r.canonical_study_type = v.key)
            or (v.dimension = 'modality' and r.modality = v.key)
            or (v.dimension = 'body_region' and r.body_region = v.key)
            or (v.dimension = 'context_tag' and v.key = any(r.context_tags))
          )
      )
      and not exists (
        select 1 from public.second_look_exposures e
        where e.review_event_id <> p_review_event_id
          and (
            (v.dimension = 'study_type' and e.canonical_study_type = v.key)
            or (v.dimension = 'modality' and e.modality = v.key)
            or (v.dimension = 'body_region' and e.body_region = v.key)
            or (v.dimension = 'context_tag' and v.key = any(e.context_tags))
          )
      )
  );
$$;

create or replace function public.preview_second_look_review_purge(p_review_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  event_row public.review_events%rowtype;
  exposure_count bigint;
  feedback_event_count bigint;
  legacy_feedback_count bigint;
  feedbackless_exposure_count bigint;
  utility_state_count bigint;
  affected_concept_count bigint;
  safe_concept_count bigint;
  affected_taxonomy_count bigint;
  safe_taxonomy_count bigint;
begin
  select * into event_row from public.review_events where id = p_review_event_id;
  if not found then raise exception 'Review event not found or already purged'; end if;

  select count(*) into exposure_count
  from public.second_look_exposures where review_event_id = event_row.id;

  select count(*) into feedback_event_count
  from public.second_look_feedback_events f
  where exists (
    select 1 from public.second_look_exposures e
    where e.id = f.exposure_id and e.review_event_id = event_row.id
  );

  select count(*) into legacy_feedback_count
  from public.second_look_feedback f
  where exists (
    select 1 from public.second_look_exposures e
    where e.id = f.exposure_id and e.review_event_id = event_row.id
  );

  select count(*) into feedbackless_exposure_count
  from public.second_look_exposures e
  where e.review_event_id = event_row.id
    and not exists (select 1 from public.second_look_feedback_events f where f.exposure_id = e.id);

  select count(*) into utility_state_count
  from (
    select distinct e.user_id, e.second_look_concept_id, e.context_scope
    from public.second_look_exposures e where e.review_event_id = event_row.id
  ) affected
  join public.second_look_user_utility_state s
    on s.user_id = affected.user_id
    and s.second_look_concept_id = affected.second_look_concept_id
    and s.context_scope = affected.context_scope;

  select count(distinct second_look_concept_id) into affected_concept_count
  from public.second_look_exposures where review_event_id = event_row.id;

  select count(*) into safe_concept_count
  from (
    select distinct second_look_concept_id
    from public.second_look_exposures where review_event_id = event_row.id
  ) affected
  where public.second_look_concept_is_purge_orphan(affected.second_look_concept_id, event_row.id);

  select count(*) into affected_taxonomy_count
  from public.second_look_taxonomy_values v
  where v.status = 'candidate'
    and (
      (v.dimension = 'study_type' and v.key = event_row.canonical_study_type)
      or (v.dimension = 'modality' and v.key = event_row.modality)
      or (v.dimension = 'body_region' and v.key = event_row.body_region)
      or (v.dimension = 'context_tag' and v.key = any(event_row.context_tags))
    );

  select count(*) into safe_taxonomy_count
  from public.second_look_taxonomy_values v
  where v.status = 'candidate'
    and (
      (v.dimension = 'study_type' and v.key = event_row.canonical_study_type)
      or (v.dimension = 'modality' and v.key = event_row.modality)
      or (v.dimension = 'body_region' and v.key = event_row.body_region)
      or (v.dimension = 'context_tag' and v.key = any(event_row.context_tags))
    )
    and public.second_look_taxonomy_is_purge_orphan(v.id, event_row.id);

  return jsonb_build_object(
    'reviewEventId', event_row.id,
    'requestId', event_row.request_id,
    'createdAt', event_row.created_at,
    'exposureCount', exposure_count,
    'feedbackEventCount', feedback_event_count,
    'legacyFeedbackCount', legacy_feedback_count,
    'feedbacklessExposureCount', feedbackless_exposure_count,
    'utilityStateCount', utility_state_count,
    'affectedConceptCount', affected_concept_count,
    'safeCandidateConceptCount', safe_concept_count,
    'retainedConceptCount', affected_concept_count - safe_concept_count,
    'affectedTaxonomyCandidateCount', affected_taxonomy_count,
    'safeCandidateTaxonomyCount', safe_taxonomy_count,
    'retainedTaxonomyCount', affected_taxonomy_count - safe_taxonomy_count
  );
end;
$$;

create or replace function public.purge_second_look_review(p_review_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  event_row public.review_events%rowtype;
  preview jsonb;
  affected_states jsonb;
  affected_concept_ids uuid[];
  affected_taxonomy_ids uuid[];
  affected record;
  remaining_exposures bigint;
  first_seen timestamptz;
  last_seen timestamptz;
  first_feedback timestamptz;
  last_feedback timestamptz;
  latest_feedback text;
  deleted_concepts bigint := 0;
  deleted_taxonomy bigint := 0;
begin
  select * into event_row from public.review_events where id = p_review_event_id for update;
  if not found then raise exception 'Review event not found or already purged'; end if;

  preview := public.preview_second_look_review_purge(event_row.id);

  select coalesce(jsonb_agg(to_jsonb(keys)), '[]'::jsonb) into affected_states
  from (
    select distinct e.user_id, e.second_look_concept_id as concept_id, e.context_scope
    from public.second_look_exposures e where e.review_event_id = event_row.id
  ) keys;

  select coalesce(array_agg(distinct e.second_look_concept_id), '{}'::uuid[]) into affected_concept_ids
  from public.second_look_exposures e where e.review_event_id = event_row.id;

  select coalesce(array_agg(v.id), '{}'::uuid[]) into affected_taxonomy_ids
  from public.second_look_taxonomy_values v
  where v.status = 'candidate'
    and (
      (v.dimension = 'study_type' and v.key = event_row.canonical_study_type)
      or (v.dimension = 'modality' and v.key = event_row.modality)
      or (v.dimension = 'body_region' and v.key = event_row.body_region)
      or (v.dimension = 'context_tag' and v.key = any(event_row.context_tags))
    );

  delete from public.second_look_feedback f
  where exists (
    select 1 from public.second_look_exposures e
    where e.id = f.exposure_id and e.review_event_id = event_row.id
  );

  -- Cascades remove every exposure and immutable feedback event for this review.
  delete from public.review_events where id = event_row.id;

  for affected in
    select * from jsonb_to_recordset(affected_states)
      as state_keys(user_id uuid, concept_id uuid, context_scope text)
  loop
    select count(*), min(shown_at), max(shown_at)
      into remaining_exposures, first_seen, last_seen
    from public.second_look_exposures
    where user_id = affected.user_id
      and second_look_concept_id = affected.concept_id
      and context_scope = affected.context_scope;

    if remaining_exposures = 0 then
      delete from public.second_look_user_utility_state
      where user_id = affected.user_id
        and second_look_concept_id = affected.concept_id
        and context_scope = affected.context_scope;
    else
      latest_feedback := null;
      first_feedback := null;
      last_feedback := null;
      select f.feedback_type into latest_feedback
      from public.second_look_feedback_events f
      where f.user_id = affected.user_id
        and f.second_look_concept_id = affected.concept_id
        and f.context_scope = affected.context_scope
        and f.feedback_type in ('useful', 'not_useful')
      order by f.created_at desc, f.id desc
      limit 1;

      select min(f.created_at), max(f.created_at)
        into first_feedback, last_feedback
      from public.second_look_feedback_events f
      where f.user_id = affected.user_id
        and f.second_look_concept_id = affected.concept_id
        and f.context_scope = affected.context_scope
        and f.feedback_type in ('useful', 'not_useful');

      insert into public.second_look_user_utility_state (
        user_id, second_look_concept_id, context_scope, utility_state,
        first_seen_at, last_seen_at, first_feedback_at, last_feedback_at, updated_at
      ) values (
        affected.user_id, affected.concept_id, affected.context_scope,
        coalesce(latest_feedback, 'unrated'), first_seen, last_seen,
        first_feedback, last_feedback, now()
      )
      on conflict (user_id, second_look_concept_id, context_scope) do update set
        utility_state = excluded.utility_state,
        first_seen_at = excluded.first_seen_at,
        last_seen_at = excluded.last_seen_at,
        first_feedback_at = excluded.first_feedback_at,
        last_feedback_at = excluded.last_feedback_at,
        updated_at = excluded.updated_at;
    end if;
  end loop;

  delete from public.second_look_concepts c
  where c.id = any(affected_concept_ids)
    and public.second_look_concept_is_purge_orphan(c.id, event_row.id);
  get diagnostics deleted_concepts = row_count;

  delete from public.second_look_taxonomy_values v
  where v.id = any(affected_taxonomy_ids)
    and public.second_look_taxonomy_is_purge_orphan(v.id, event_row.id);
  get diagnostics deleted_taxonomy = row_count;

  return preview || jsonb_build_object(
    'purged', true,
    'deletedCandidateConceptCount', deleted_concepts,
    'deletedCandidateTaxonomyCount', deleted_taxonomy
  );
end;
$$;

revoke all on function public.second_look_concept_is_purge_orphan(uuid, uuid) from public, anon, authenticated;
revoke all on function public.second_look_taxonomy_is_purge_orphan(uuid, uuid) from public, anon, authenticated;
revoke all on function public.preview_second_look_review_purge(uuid) from public, anon, authenticated;
revoke all on function public.purge_second_look_review(uuid) from public, anon, authenticated;

grant execute on function public.second_look_concept_is_purge_orphan(uuid, uuid) to service_role;
grant execute on function public.second_look_taxonomy_is_purge_orphan(uuid, uuid) to service_role;
grant execute on function public.preview_second_look_review_purge(uuid) to service_role;
grant execute on function public.purge_second_look_review(uuid) to service_role;

comment on function public.purge_second_look_review(uuid) is
  'Atomically hard-deletes one erroneous Phase I review and removes only uncurated candidate records that become orphaned.';
