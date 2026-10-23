-- TENANT-ONLY CANDIDATE. Hosted application NOT authorized. Candidate additive migration:
-- 20261023040000_public_application_privileges.sql
-- External preflight MUST verify fwlbqusscirtungcgowi, strict TLS, original23
-- SHA256s and migration ledger; Data API/signup OFF. Never run on production.
-- No role-membership edits, CASCADE, managed-schema or function-default changes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $preflight$
declare names text[]; target text; who text;
begin
  if current_setting('server_version_num')::int / 10000 <> 17 then
    raise exception 'Expected PostgreSQL17; stop';
  end if;
  select array_agg(c.relname::text order by c.relname) into names
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind in('r','p','v','m','S','f');
  if names is distinct from array['allowed_users', 'becqi_rate_limits', 'knowledge_topics', 'member_analytics_config', 'member_api_requests', 'member_interactions', 'member_model_usage', 'model_pricing', 'profiles', 'radiographics_article_catalog', 'radiographics_article_concepts', 'radiographics_article_embeddings', 'radiographics_articles', 'radiographics_concept_synonyms', 'radiographics_concepts', 'radiographics_ingestion_failures', 'radiographics_ingestion_runs', 'radiographics_source_entries', 'radiopaedia_topic_mappings', 'review_events', 'saved_articles', 'saved_topics', 'second_look_catalog_audit', 'second_look_concept_aliases', 'second_look_concept_applicability', 'second_look_concepts', 'second_look_exposures', 'second_look_feedback', 'second_look_feedback_events', 'second_look_global_utility', 'second_look_taxonomy_aliases', 'second_look_taxonomy_audit', 'second_look_taxonomy_values', 'second_look_user_utility_state', 'user_preferences']::text[] then
    raise exception 'Application relation inventory changed; stop';
  end if;
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in('r','v')
    and pg_get_userbyid(c.relowner)<>'postgres') then
    raise exception 'Unexpected relation owner; stop';
  end if;
  foreach target in array array['postgres'] loop
    if current_user<>target and not pg_has_role(current_user,target,'MEMBER')
      and not (select rolsuper from pg_roles where rolname=current_user) then
      raise exception 'No authority for defaults of %; stop without changes',target;
    end if;
  end loop;
  foreach who in array array['anon','authenticated'] loop
    if (select rolsuper or rolbypassrls or rolcanlogin from pg_roles where rolname=who) then
      raise exception 'Unexpected client role attributes: %',who;
    end if;
    foreach target in array array['postgres','supabase_admin','service_role',
      'pg_read_all_data','pg_write_all_data','pg_maintain'] loop
      if pg_has_role(who,target,'USAGE') or pg_has_role(who,target,'SET') then
        raise exception 'Unexpected inherited/SET role path % -> %; stop',who,target;
      end if;
    end loop;
  end loop;
  -- Schema revokes cannot cancel global default grants. Do not widen this patch.
  if exists(select 1 from pg_default_acl d
    cross join lateral aclexplode(d.defaclacl) a
    where d.defaclnamespace=0 and d.defaclobjtype in('r','S')
      and d.defaclrole = 'postgres'::regrole
      and a.grantee in (0,'anon'::regrole,'authenticated'::regrole)) then
    raise exception 'Global table/sequence default grant requires separate review';
  end if;
end;
$preflight$;

-- Explicit application relations ONLY; owner and service_role are not revoked.
-- Table-level REVOKE also removes corresponding direct column privileges.
revoke all privileges on table
  public.allowed_users,
  public.becqi_rate_limits,
  public.knowledge_topics,
  public.member_analytics_config,
  public.member_api_requests,
  public.member_interactions,
  public.member_model_usage,
  public.model_pricing,
  public.profiles,
  public.radiographics_article_concepts,
  public.radiographics_article_embeddings,
  public.radiographics_articles,
  public.radiographics_concept_synonyms,
  public.radiographics_concepts,
  public.radiographics_ingestion_failures,
  public.radiographics_ingestion_runs,
  public.radiographics_source_entries,
  public.radiopaedia_topic_mappings,
  public.review_events,
  public.saved_articles,
  public.saved_topics,
  public.second_look_catalog_audit,
  public.second_look_concept_aliases,
  public.second_look_concept_applicability,
  public.second_look_concepts,
  public.second_look_exposures,
  public.second_look_feedback,
  public.second_look_feedback_events,
  public.second_look_taxonomy_aliases,
  public.second_look_taxonomy_audit,
  public.second_look_taxonomy_values,
  public.second_look_user_utility_state,
  public.user_preferences,
  public.radiographics_article_catalog,
  public.second_look_global_utility
from public, anon, authenticated restrict;

-- Preserve the existing authenticated RLS contract, not broad ALL grants.
grant select on table
  public.profiles, public.radiographics_article_concepts, public.radiographics_article_embeddings, public.radiographics_articles, public.radiographics_concept_synonyms, public.radiographics_concepts, public.radiographics_source_entries, public.radiopaedia_topic_mappings, public.review_events, public.saved_articles, public.saved_topics, public.second_look_exposures, public.second_look_feedback, public.second_look_feedback_events, public.second_look_user_utility_state, public.user_preferences,
  public.radiographics_article_catalog
to authenticated;
grant insert, update, delete on table public.saved_topics, public.saved_articles
to authenticated;
grant insert, update on table public.user_preferences to authenticated;

-- Only future public-schema tables/views/sequences created by tenant postgres.
-- Provider-owned supabase_admin defaults are explicitly outside this migration.
-- Preserve all existing owner, postgres and service_role default privileges.
alter default privileges for role postgres in schema public
  revoke all privileges on tables from public, anon, authenticated restrict;
alter default privileges for role postgres in schema public
  revoke all privileges on sequences from public, anon, authenticated restrict;

-- Abort atomically on residual PUBLIC, inherited, column or grant-option access.
do $postflight$
declare rel record; who text; privilege text; allowed boolean; fn record;
begin
  for rel in select c.oid,c.relname,c.relkind,c.relrowsecurity
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in('r','v') loop
    if rel.relkind='r' and not rel.relrowsecurity then
      raise exception 'RLS missing on %',rel.relname;
    end if;
    foreach who in array array['anon','authenticated'] loop
      foreach privilege in array array['SELECT','INSERT','UPDATE','DELETE',
        'TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
        allowed := who='authenticated' and (
          (privilege='SELECT' and rel.relname=any(array['profiles', 'radiographics_article_concepts', 'radiographics_article_embeddings', 'radiographics_articles', 'radiographics_concept_synonyms', 'radiographics_concepts', 'radiographics_source_entries', 'radiopaedia_topic_mappings', 'review_events', 'saved_articles', 'saved_topics', 'second_look_exposures', 'second_look_feedback', 'second_look_feedback_events', 'second_look_user_utility_state', 'user_preferences', 'radiographics_article_catalog']::text[])) or
          (privilege in('INSERT','UPDATE','DELETE') and rel.relname=any(array['saved_topics','saved_articles'])) or
          (privilege in('INSERT','UPDATE') and rel.relname='user_preferences'));
        if has_table_privilege(who,rel.oid,privilege) is distinct from allowed then
          raise exception 'Unexpected effective privilege % % %',who,rel.relname,privilege;
        end if;
        if has_table_privilege(who,rel.oid,privilege||' WITH GRANT OPTION') then
          raise exception 'Unexpected grant option % % %',who,rel.relname,privilege;
        end if;
        if privilege in('SELECT','INSERT','UPDATE','REFERENCES')
          and has_any_column_privilege(who,rel.oid,privilege) is distinct from allowed then
          raise exception 'Unexpected effective column privilege % % %',who,rel.relname,privilege;
        end if;
      end loop;
    end loop;
    foreach privilege in array array['SELECT','INSERT','UPDATE','DELETE',
      'TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
      if not has_table_privilege('service_role',rel.oid,privilege) then
        raise exception 'service_role access lost on %: %',rel.relname,privilege;
      end if;
    end loop;
  end loop;
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    cross join lateral aclexplode(c.relacl) a
    where n.nspname='public' and c.relkind in('r','v') and a.grantee=0) then
    raise exception 'PUBLIC relation grant remains';
  end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prokind='f' and not exists
      (select 1 from pg_depend d where d.classid='pg_proc'::regclass
        and d.objid=p.oid and d.deptype='e'))<>17 then
    raise exception 'Application routine inventory changed';
  end if;
  for fn in select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname=any(array['acquire_becqi_generation', 'default_review_operation_id', 'developer_console_snapshot', 'map_second_look_taxonomy_value', 'persist_second_look_review', 'preview_second_look_review_purge', 'purge_second_look_review', 'record_second_look_feedback', 'release_becqi_generation', 'replace_second_look_applicability', 'resolve_second_look_review_event', 'second_look_concept_is_purge_orphan', 'second_look_taxonomy_is_purge_orphan']::text[]) loop
    if has_function_privilege('anon',fn.oid,'EXECUTE') or
       has_function_privilege('authenticated',fn.oid,'EXECUTE') or
       not has_function_privilege('service_role',fn.oid,'EXECUTE') then
      raise exception 'Protected routine permission changed: %',fn.proname;
    end if;
  end loop;
  if exists(select 1 from pg_default_acl d cross join lateral aclexplode(d.defaclacl) a
    where d.defaclrole = 'postgres'::regrole
      and d.defaclnamespace='public'::regnamespace and d.defaclobjtype in('r','S')
      and a.grantee in(0,'anon'::regrole,'authenticated'::regrole)) then
    raise exception 'Future table/sequence client default grant remains';
  end if;
end;
$postflight$;
commit;
