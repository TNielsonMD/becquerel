-- Human-verified, global topic-to-Radiopaedia URL mappings.
-- Stores links only: never article text, report text, patient data, or PHI.

alter table public.allowed_users
  add column if not exists can_manage_radiopaedia boolean not null default false;

create table public.radiopaedia_topic_mappings (
  id uuid primary key default gen_random_uuid(),
  canonical_topic text not null check (length(trim(canonical_topic)) between 2 and 180),
  normalized_topic text not null unique check (normalized_topic = lower(trim(normalized_topic)) and length(normalized_topic) between 2 and 180),
  radiopaedia_slug text not null check (radiopaedia_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  radiopaedia_url text not null check (radiopaedia_url ~ '^https://radiopaedia\.org/articles/[a-z0-9]+(?:-[a-z0-9]+)*$'),
  status text not null default 'candidate' check (status in ('candidate', 'verified', 'rejected')),
  source text not null default 'deterministic_candidate' check (source in ('deterministic_candidate', 'human_corrected')),
  verified_at timestamptz,
  verified_by uuid references auth.users(id) on delete set null,
  rejected_at timestamptz,
  rejected_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'verified') = (verified_at is not null and verified_by is not null)),
  check ((status = 'rejected') = (rejected_at is not null and rejected_by is not null))
);

create index radiopaedia_topic_mappings_status_idx on public.radiopaedia_topic_mappings(status, normalized_topic);

alter table public.radiopaedia_topic_mappings enable row level security;
create policy "Authenticated users read Radiopaedia mappings"
  on public.radiopaedia_topic_mappings for select to authenticated using (true);

-- Candidate creation and human-review mutations use authenticated server routes.
-- No INSERT/UPDATE/DELETE policy is intentionally granted to browser clients.
comment on table public.radiopaedia_topic_mappings is 'Global human-reviewed topic-to-Radiopaedia article URL mapping; URLs only, never article or report content.';
comment on column public.allowed_users.can_manage_radiopaedia is 'Server-only authorization for global Radiopaedia mapping verification, correction, and rejection.';
