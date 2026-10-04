-- Canonical applicability taxonomy for the Phase I Second Look corpus.
-- Registries contain derived, PHI-free clinical metadata only.

create table public.second_look_taxonomy_values (
  id uuid primary key default gen_random_uuid(),
  dimension text not null check (dimension in ('modality', 'study_type', 'body_region', 'context_tag')),
  key text not null check (key ~ '^[a-z][a-z0-9_]{1,119}$'),
  display_name text not null check (length(trim(display_name)) between 2 and 180),
  status text not null default 'active' check (status in ('active', 'candidate', 'deprecated')),
  modality_id uuid references public.second_look_taxonomy_values(id) on delete restrict,
  description text check (description is null or length(description) <= 1000),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dimension, key),
  check ((dimension = 'study_type' and modality_id is not null) or (dimension <> 'study_type' and modality_id is null))
);

create table public.second_look_taxonomy_aliases (
  dimension text not null check (dimension in ('modality', 'study_type', 'body_region', 'context_tag')),
  alias_key text not null check (alias_key ~ '^[a-z][a-z0-9_]{1,119}$'),
  taxonomy_value_id uuid not null references public.second_look_taxonomy_values(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (dimension, alias_key)
);

create table public.second_look_concept_applicability (
  second_look_concept_id uuid not null references public.second_look_concepts(id) on delete cascade,
  taxonomy_value_id uuid not null references public.second_look_taxonomy_values(id) on delete restrict,
  rule_type text not null check (rule_type in ('include', 'exclude')),
  created_at timestamptz not null default now(),
  primary key (second_look_concept_id, taxonomy_value_id, rule_type)
);

create table public.second_look_taxonomy_audit (
  id uuid primary key default gen_random_uuid(),
  taxonomy_value_id uuid not null references public.second_look_taxonomy_values(id) on delete restrict,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('activate', 'deprecate', 'edit', 'map', 'alias')),
  target_taxonomy_value_id uuid references public.second_look_taxonomy_values(id) on delete restrict,
  changes jsonb not null default '{}'::jsonb check (jsonb_typeof(changes) = 'object'),
  created_at timestamptz not null default now()
);

create index second_look_taxonomy_dimension_status_idx on public.second_look_taxonomy_values(dimension, status, display_name);
create index second_look_taxonomy_modality_idx on public.second_look_taxonomy_values(modality_id) where modality_id is not null;
create index second_look_taxonomy_alias_value_idx on public.second_look_taxonomy_aliases(taxonomy_value_id);
create index second_look_applicability_concept_idx on public.second_look_concept_applicability(second_look_concept_id, rule_type);
create index second_look_applicability_value_idx on public.second_look_concept_applicability(taxonomy_value_id, rule_type);
create index second_look_taxonomy_audit_value_idx on public.second_look_taxonomy_audit(taxonomy_value_id, created_at desc);

alter table public.second_look_taxonomy_values enable row level security;
alter table public.second_look_taxonomy_aliases enable row level security;
alter table public.second_look_concept_applicability enable row level security;
alter table public.second_look_taxonomy_audit enable row level security;
-- No browser policies: selection, discovery, and curation all use protected server routes.

create or replace function public.validate_second_look_taxonomy_value()
returns trigger language plpgsql set search_path = public as $$
declare referenced_dimension text;
begin
  if new.dimension = 'study_type' then
    select dimension into referenced_dimension from public.second_look_taxonomy_values where id = new.modality_id;
    if referenced_dimension <> 'modality' then raise exception 'Study types must reference a canonical modality'; end if;
  end if;
  if exists (
    select 1 from public.second_look_taxonomy_aliases
    where dimension = new.dimension and alias_key = new.key
  ) then raise exception 'Canonical taxonomy keys cannot duplicate an existing alias'; end if;
  return new;
end;
$$;
create trigger validate_second_look_taxonomy_value_before_write
before insert or update on public.second_look_taxonomy_values
for each row execute function public.validate_second_look_taxonomy_value();

create or replace function public.validate_second_look_taxonomy_alias()
returns trigger language plpgsql set search_path = public as $$
declare target_dimension text;
begin
  select dimension into target_dimension from public.second_look_taxonomy_values where id = new.taxonomy_value_id;
  if target_dimension <> new.dimension then raise exception 'Taxonomy alias dimension must match its canonical value'; end if;
  if exists (
    select 1 from public.second_look_taxonomy_values
    where dimension = new.dimension and key = new.alias_key and status <> 'deprecated'
  ) then raise exception 'Taxonomy aliases cannot duplicate an active or candidate canonical key'; end if;
  return new;
end;
$$;
create trigger validate_second_look_taxonomy_alias_before_write
before insert or update on public.second_look_taxonomy_aliases
for each row execute function public.validate_second_look_taxonomy_alias();

insert into public.second_look_taxonomy_values (dimension, key, display_name, status) values
  ('modality', 'radiograph', 'Radiograph', 'active'),
  ('modality', 'ct', 'CT', 'active'),
  ('modality', 'mri', 'MRI', 'active'),
  ('modality', 'ultrasound', 'Ultrasound', 'active'),
  ('modality', 'pet', 'PET', 'active'),
  ('modality', 'nuclear_medicine', 'Nuclear Medicine', 'active'),
  ('modality', 'fluoroscopy', 'Fluoroscopy', 'active'),
  ('modality', 'mammography', 'Mammography', 'active'),
  ('modality', 'angiography', 'Angiography', 'active'),
  ('modality', 'other', 'Other / Unclassified', 'active'),
  ('body_region', 'head', 'Head', 'active'),
  ('body_region', 'head_neck', 'Head and Neck', 'active'),
  ('body_region', 'neck', 'Neck', 'active'),
  ('body_region', 'chest', 'Chest', 'active'),
  ('body_region', 'abdomen', 'Abdomen', 'active'),
  ('body_region', 'pelvis', 'Pelvis', 'active'),
  ('body_region', 'abdomen_pelvis', 'Abdomen and Pelvis', 'active'),
  ('body_region', 'spine', 'Spine', 'active'),
  ('body_region', 'upper_extremity', 'Upper Extremity', 'active'),
  ('body_region', 'lower_extremity', 'Lower Extremity', 'active'),
  ('body_region', 'breast', 'Breast', 'active'),
  ('body_region', 'multiregion', 'Multiple Regions', 'active'),
  ('body_region', 'whole_body', 'Whole Body', 'active'),
  ('body_region', 'other', 'Other / Unclassified', 'active'),
  ('context_tag', 'cirrhosis', 'Cirrhosis', 'active'),
  ('context_tag', 'hcc', 'Hepatocellular Carcinoma', 'active'),
  ('context_tag', 'pancreatic_adenocarcinoma', 'Pancreatic Adenocarcinoma', 'active'),
  ('context_tag', 'trauma', 'Trauma', 'active'),
  ('context_tag', 'multiple_sclerosis', 'Multiple Sclerosis', 'active'),
  ('context_tag', 'complex_ovarian_cyst', 'Complex Ovarian Cyst', 'active'),
  ('context_tag', 'pulmonary_nodule', 'Pulmonary Nodule', 'active'),
  ('context_tag', 'postoperative', 'Postoperative', 'active'),
  ('context_tag', 'renal_mass', 'Renal Mass', 'active'),
  ('context_tag', 'rectal_cancer', 'Rectal Cancer', 'active')
on conflict (dimension, key) do nothing;

with studies(key, display_name, modality_key, status) as (values
  ('cta_pe', 'CT Pulmonary Embolism', 'ct', 'active'),
  ('ct_abdomen_pelvis', 'CT Abdomen and Pelvis', 'ct', 'active'),
  ('trauma_cap', 'Trauma CT Chest/Abdomen/Pelvis', 'ct', 'active'),
  ('tips_us', 'TIPS Doppler Ultrasound', 'ultrasound', 'active'),
  ('gi_bleed', 'CTA Gastrointestinal Bleeding', 'ct', 'active'),
  ('generic', 'Unclassified Examination', 'other', 'active'),
  ('ct_head_without', 'CT Head Without Contrast', 'ct', 'active'),
  ('ct_abdomen_pelvis_without', 'CT Abdomen/Pelvis Without Contrast', 'ct', 'active'),
  ('ct_abdomen_pelvis_with', 'CT Abdomen/Pelvis With Contrast', 'ct', 'active'),
  ('ct_chest', 'CT Chest', 'ct', 'active'),
  ('cta_head_neck', 'CTA Head and Neck', 'ct', 'active'),
  ('cta_abdomen_pelvis', 'CTA Abdomen and Pelvis', 'ct', 'active'),
  ('mri_brain', 'MRI Brain', 'mri', 'active'),
  ('mri_brain_ms', 'MRI Brain — Multiple Sclerosis', 'mri', 'active'),
  ('mri_brain_tumor', 'MRI Brain — Tumor', 'mri', 'active'),
  ('mri_liver', 'MRI Liver', 'mri', 'active'),
  ('mri_abdomen', 'MRI Abdomen', 'mri', 'active'),
  ('mri_pancreas', 'MRI Pancreas', 'mri', 'active'),
  ('mri_pelvis', 'MRI Pelvis', 'mri', 'active'),
  ('ultrasound_pelvis', 'Pelvic Ultrasound', 'ultrasound', 'active'),
  ('ultrasound_venous_lower_extremity', 'Lower Extremity Venous Ultrasound', 'ultrasound', 'active'),
  ('ultrasound_venous_upper_extremity', 'Upper Extremity Venous Ultrasound', 'ultrasound', 'active'),
  ('ultrasound_ruq', 'Right Upper Quadrant Ultrasound', 'ultrasound', 'active'),
  ('ultrasound_scrotum', 'Scrotal Ultrasound', 'ultrasound', 'active'),
  ('radiograph_chest', 'Chest Radiograph', 'radiograph', 'active')
)
insert into public.second_look_taxonomy_values (dimension, key, display_name, modality_id, status)
select 'study_type', s.key, s.display_name, m.id, s.status
from studies s join public.second_look_taxonomy_values m on m.dimension = 'modality' and m.key = s.modality_key
on conflict (dimension, key) do nothing;

with aliases(dimension, alias_key, canonical_key) as (values
  ('modality', 'computed_tomography', 'ct'),
  ('modality', 'cat_scan', 'ct'),
  ('modality', 'radiography', 'radiograph'),
  ('modality', 'xray', 'radiograph'),
  ('modality', 'mr', 'mri'),
  ('modality', 'us', 'ultrasound'),
  ('study_type', 'ct_pe', 'cta_pe'),
  ('study_type', 'ct_pulmonary_embolism', 'cta_pe'),
  ('study_type', 'ct_trauma_cap', 'trauma_cap'),
  ('study_type', 'lower_extremity_dvt_ultrasound', 'ultrasound_venous_lower_extremity'),
  ('study_type', 'ultrasound_lower_extremity_venous', 'ultrasound_venous_lower_extremity'),
  ('body_region', 'brain', 'head'),
  ('body_region', 'abd_pelvis', 'abdomen_pelvis'),
  ('body_region', 'abdomen_and_pelvis', 'abdomen_pelvis'),
  ('context_tag', 'hepatic_cirrhosis', 'cirrhosis'),
  ('context_tag', 'cirrhotic_liver', 'cirrhosis'),
  ('context_tag', 'complex_adnexal_cyst', 'complex_ovarian_cyst')
)
insert into public.second_look_taxonomy_aliases (dimension, alias_key, taxonomy_value_id)
select a.dimension, a.alias_key, v.id
from aliases a join public.second_look_taxonomy_values v on v.dimension = a.dimension and v.key = a.canonical_key
on conflict (dimension, alias_key) do nothing;

-- Convert every existing JSON applicability value to a registry-backed row.
with legacy_rules as (
  select c.id as concept_id, mapping.dimension, mapping.rule_type, expanded.value as raw_key
  from public.second_look_concepts c
  cross join (values
    ('includeStudyTypes', 'study_type', 'include'),
    ('excludeStudyTypes', 'study_type', 'exclude'),
    ('includeModalities', 'modality', 'include'),
    ('excludeModalities', 'modality', 'exclude'),
    ('includeBodyRegions', 'body_region', 'include'),
    ('excludeBodyRegions', 'body_region', 'exclude'),
    ('includeContextTags', 'context_tag', 'include'),
    ('excludeContextTags', 'context_tag', 'exclude')
  ) as mapping(json_key, dimension, rule_type)
  cross join lateral jsonb_array_elements_text(coalesce(c.context_rules -> mapping.json_key, '[]'::jsonb)) as expanded(value)
  where expanded.value ~ '^[a-z][a-z0-9_]{1,119}$'
),
unknown_values as (
  select distinct r.dimension, r.raw_key
  from legacy_rules r
  left join public.second_look_taxonomy_values direct on direct.dimension = r.dimension and direct.key = r.raw_key
  left join public.second_look_taxonomy_aliases alias on alias.dimension = r.dimension and alias.alias_key = r.raw_key
  where direct.id is null and alias.taxonomy_value_id is null
)
insert into public.second_look_taxonomy_values (dimension, key, display_name, status, modality_id, description)
select u.dimension, u.raw_key, initcap(replace(u.raw_key, '_', ' ')), 'candidate',
  case when u.dimension = 'study_type' then (select id from public.second_look_taxonomy_values where dimension = 'modality' and key = 'other') else null end,
  'Migrated from an existing applicability rule and requires developer normalization.'
from unknown_values u
on conflict (dimension, key) do nothing;

with legacy_rules as (
  select c.id as concept_id, mapping.dimension, mapping.rule_type, expanded.value as raw_key
  from public.second_look_concepts c
  cross join (values
    ('includeStudyTypes', 'study_type', 'include'),
    ('excludeStudyTypes', 'study_type', 'exclude'),
    ('includeModalities', 'modality', 'include'),
    ('excludeModalities', 'modality', 'exclude'),
    ('includeBodyRegions', 'body_region', 'include'),
    ('excludeBodyRegions', 'body_region', 'exclude'),
    ('includeContextTags', 'context_tag', 'include'),
    ('excludeContextTags', 'context_tag', 'exclude')
  ) as mapping(json_key, dimension, rule_type)
  cross join lateral jsonb_array_elements_text(coalesce(c.context_rules -> mapping.json_key, '[]'::jsonb)) as expanded(value)
  where expanded.value ~ '^[a-z][a-z0-9_]{1,119}$'
),
resolved as (
  select r.concept_id, r.rule_type, coalesce(direct.id, alias.taxonomy_value_id) as taxonomy_value_id
  from legacy_rules r
  left join public.second_look_taxonomy_values direct on direct.dimension = r.dimension and direct.key = r.raw_key
  left join public.second_look_taxonomy_aliases alias on alias.dimension = r.dimension and alias.alias_key = r.raw_key
)
insert into public.second_look_concept_applicability (second_look_concept_id, taxonomy_value_id, rule_type)
select concept_id, taxonomy_value_id, rule_type from resolved where taxonomy_value_id is not null
on conflict do nothing;

update public.second_look_concepts set context_rules = '{}'::jsonb where context_rules <> '{}'::jsonb;
alter table public.second_look_concepts add constraint second_look_context_rules_normalized check (context_rules = '{}'::jsonb);
comment on column public.second_look_concepts.context_rules is 'Legacy compatibility field. Canonical applicability is stored in second_look_concept_applicability.';

create or replace function public.validate_second_look_applicability()
returns trigger language plpgsql set search_path = public as $$
declare value_status text;
begin
  select status into value_status from public.second_look_taxonomy_values where id = new.taxonomy_value_id;
  if value_status <> 'active' then raise exception 'Only active canonical taxonomy values may be selected'; end if;
  if exists (
    select 1 from public.second_look_concept_applicability
    where second_look_concept_id = new.second_look_concept_id
      and taxonomy_value_id = new.taxonomy_value_id
      and rule_type <> new.rule_type
  ) then raise exception 'A taxonomy value cannot be both included and excluded'; end if;
  return new;
end;
$$;

create trigger validate_second_look_applicability_before_write
before insert or update on public.second_look_concept_applicability
for each row execute function public.validate_second_look_applicability();

create or replace function public.replace_second_look_applicability(p_concept_id uuid, p_rules jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  mapping record;
  submitted_key text;
  resolved_id uuid;
begin
  if jsonb_typeof(p_rules) <> 'object' then raise exception 'Applicability rules must be an object'; end if;

  for mapping in select * from (values
    ('includeStudyTypes', 'study_type', 'include'), ('excludeStudyTypes', 'study_type', 'exclude'),
    ('includeModalities', 'modality', 'include'), ('excludeModalities', 'modality', 'exclude'),
    ('includeBodyRegions', 'body_region', 'include'), ('excludeBodyRegions', 'body_region', 'exclude'),
    ('includeContextTags', 'context_tag', 'include'), ('excludeContextTags', 'context_tag', 'exclude')
  ) as mappings(json_key, dimension, rule_type)
  loop
    if coalesce(p_rules -> mapping.json_key, '[]'::jsonb) <> '[]'::jsonb
       and jsonb_typeof(p_rules -> mapping.json_key) <> 'array' then
      raise exception 'Applicability rule % must be an array', mapping.json_key;
    end if;
    for submitted_key in select jsonb_array_elements_text(coalesce(p_rules -> mapping.json_key, '[]'::jsonb))
    loop
      select id into resolved_id from public.second_look_taxonomy_values
      where dimension = mapping.dimension and key = submitted_key and status = 'active';
      if resolved_id is null then raise exception 'Unknown or inactive canonical % value: %', mapping.dimension, submitted_key; end if;
      if exists (
        select 1 from jsonb_array_elements_text(coalesce(p_rules ->
          case mapping.json_key
            when 'includeStudyTypes' then 'excludeStudyTypes' when 'excludeStudyTypes' then 'includeStudyTypes'
            when 'includeModalities' then 'excludeModalities' when 'excludeModalities' then 'includeModalities'
            when 'includeBodyRegions' then 'excludeBodyRegions' when 'excludeBodyRegions' then 'includeBodyRegions'
            when 'includeContextTags' then 'excludeContextTags' else 'includeContextTags'
          end, '[]'::jsonb)) opposite(value)
        where opposite.value = submitted_key
      ) then raise exception 'Canonical value % cannot be both included and excluded', submitted_key; end if;
    end loop;
  end loop;

  delete from public.second_look_concept_applicability where second_look_concept_id = p_concept_id;
  for mapping in select * from (values
    ('includeStudyTypes', 'study_type', 'include'), ('excludeStudyTypes', 'study_type', 'exclude'),
    ('includeModalities', 'modality', 'include'), ('excludeModalities', 'modality', 'exclude'),
    ('includeBodyRegions', 'body_region', 'include'), ('excludeBodyRegions', 'body_region', 'exclude'),
    ('includeContextTags', 'context_tag', 'include'), ('excludeContextTags', 'context_tag', 'exclude')
  ) as mappings(json_key, dimension, rule_type)
  loop
    for submitted_key in select distinct value from jsonb_array_elements_text(coalesce(p_rules -> mapping.json_key, '[]'::jsonb)) as expanded(value)
    loop
      select id into resolved_id from public.second_look_taxonomy_values
      where dimension = mapping.dimension and key = submitted_key and status = 'active';
      insert into public.second_look_concept_applicability(second_look_concept_id, taxonomy_value_id, rule_type)
      values (p_concept_id, resolved_id, mapping.rule_type);
    end loop;
  end loop;
end;
$$;

revoke all on function public.replace_second_look_applicability(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_second_look_applicability(uuid, jsonb) to service_role;

create or replace function public.map_second_look_taxonomy_value(
  p_source_id uuid,
  p_target_id uuid,
  p_actor_user_id uuid
) returns void language plpgsql security definer set search_path = public as $$
declare
  source_row public.second_look_taxonomy_values%rowtype;
  target_row public.second_look_taxonomy_values%rowtype;
begin
  if p_source_id = p_target_id then raise exception 'A taxonomy value cannot map to itself'; end if;
  select * into source_row from public.second_look_taxonomy_values where id = p_source_id for update;
  select * into target_row from public.second_look_taxonomy_values where id = p_target_id;
  if source_row.id is null or target_row.id is null then raise exception 'Taxonomy value not found'; end if;
  if source_row.dimension <> target_row.dimension then raise exception 'Taxonomy values must share a dimension'; end if;
  if target_row.status <> 'active' then raise exception 'Taxonomy mapping target must be active'; end if;

  update public.second_look_taxonomy_values
  set status = 'deprecated', updated_by = p_actor_user_id, updated_at = now()
  where id = source_row.id;

  insert into public.second_look_taxonomy_aliases(dimension, alias_key, taxonomy_value_id, created_by)
  values(source_row.dimension, source_row.key, target_row.id, p_actor_user_id)
  on conflict (dimension, alias_key) do update set taxonomy_value_id = excluded.taxonomy_value_id;

  insert into public.second_look_concept_applicability(second_look_concept_id, taxonomy_value_id, rule_type, created_at)
  select second_look_concept_id, target_row.id, rule_type, created_at
  from public.second_look_concept_applicability where taxonomy_value_id = source_row.id
  on conflict do nothing;
  delete from public.second_look_concept_applicability where taxonomy_value_id = source_row.id;

  insert into public.second_look_taxonomy_audit(taxonomy_value_id, actor_user_id, action, target_taxonomy_value_id, changes)
  values(source_row.id, p_actor_user_id, 'map', target_row.id, jsonb_build_object('sourceKey', source_row.key, 'targetKey', target_row.key));
end;
$$;

revoke all on function public.map_second_look_taxonomy_value(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.map_second_look_taxonomy_value(uuid, uuid, uuid) to service_role;

comment on table public.second_look_taxonomy_values is 'Canonical PHI-free modality, study type, body region, and clinical context registry.';
comment on table public.second_look_concept_applicability is 'Foreign-key-backed include/exclude applicability rules for Second Look concepts.';
