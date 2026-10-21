-- Additive operation identity. Apply before deploying the shared Phase I adapter.
-- No historical event/exposure IDs or request_id aliases are rewritten.
begin;

alter table public.review_events add column operation_id text;
update public.review_events set operation_id = request_id;
alter table public.review_events
  alter column operation_id set not null,
  add constraint review_events_operation_id_length check (length(operation_id) between 8 and 160),
  add constraint review_events_user_operation_key unique (user_id, operation_id);

-- Existing writers omitting operation_id retain their current insert/upsert contract.
create function public.default_review_operation_id() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.operation_id := coalesce(new.operation_id, new.request_id);
  return new;
end;
$$;
create trigger review_events_default_operation_id before insert on public.review_events
for each row execute function public.default_review_operation_id();

-- Only trusted server code may supply p_user_id. This is not a browser RPC.
-- Keep the old global request_id key for old writers; resolve collisions without
-- changing another user's row or using that row as the caller's event.
create function public.resolve_second_look_review_event(
  p_user_id uuid, p_operation_id text, p_canonical_study_type text,
  p_modality text, p_body_region text, p_context_tags text[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  event_id uuid;
  storage_id text := p_operation_id;
  conflict_constraint text;
begin
  if p_user_id is null or p_operation_id is null
     or length(p_operation_id) not between 8 and 160 then
    raise exception 'Invalid review operation identity' using errcode = '22023';
  end if;
  select id into event_id from public.review_events
    where user_id = p_user_id and operation_id = p_operation_id;
  if found then return event_id; end if;

  for attempt in 1..3 loop
    begin
      insert into public.review_events(user_id, request_id, operation_id,
        canonical_study_type, modality, body_region, context_tags)
      values (p_user_id, storage_id, p_operation_id, p_canonical_study_type,
        p_modality, p_body_region, p_context_tags)
      on conflict (user_id, operation_id) do nothing
      returning id into event_id;
      if event_id is not null then return event_id; end if;
      -- Under READ COMMITTED this statement observes the committed concurrent winner.
      select id into event_id from public.review_events
        where user_id = p_user_id and operation_id = p_operation_id;
      if found then return event_id; end if;
      raise exception 'Review operation could not be resolved';
    exception when unique_violation then
      get stacked diagnostics conflict_constraint = CONSTRAINT_NAME;
      if conflict_constraint <> 'review_events_request_id_key' then raise; end if;
      storage_id := pg_catalog.gen_random_uuid()::text;
    end;
  end loop;
  raise exception 'Review operation identity unavailable';
end;
$$;

revoke all on function public.default_review_operation_id() from public, anon, authenticated;
revoke all on function public.resolve_second_look_review_event(uuid,text,text,text,text,text[]) from public, anon, authenticated;
grant execute on function public.resolve_second_look_review_event(uuid,text,text,text,text,text[]) to service_role;

comment on column public.review_events.operation_id is 'Caller operation identifier scoped by verified user_id. Not authorization evidence or report content.';
commit;
