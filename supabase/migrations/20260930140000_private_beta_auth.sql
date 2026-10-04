-- Private beta authentication, authorization, profiles, and preferences.
-- Report text and case outputs must never be stored in these tables.

create extension if not exists pgcrypto;

create table if not exists public.allowed_users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null check (email = lower(trim(email))),
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text not null check (length(trim(last_name)) > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists first_name text;
alter table public.profiles add column if not exists last_name text;
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();
alter table public.profiles alter column username drop not null;
update public.profiles p
set email = a.email,
    first_name = a.first_name,
    last_name = a.last_name,
    display_name = upper(left(a.first_name, 1)) || '. ' || a.last_name
from auth.users u
join public.allowed_users a on a.email = lower(trim(u.email)) and a.is_active
where p.user_id = u.id
  and (p.email is null or p.first_name is null or p.last_name is null or p.display_name is null);
do $$
begin
  if exists (
    select 1 from public.profiles
    where email is null or first_name is null or last_name is null or display_name is null
  ) then
    raise exception 'Legacy profiles must be added to allowed_users before applying this migration.';
  end if;
end $$;
alter table public.profiles alter column email set not null;
alter table public.profiles alter column first_name set not null;
alter table public.profiles alter column last_name set not null;
alter table public.profiles alter column display_name set not null;
alter table public.profiles add constraint profiles_email_normalized_check check (email = lower(trim(email))) not valid;
alter table public.profiles validate constraint profiles_email_normalized_check;
alter table public.profiles add constraint profiles_user_id_auth_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.profiles validate constraint profiles_user_id_auth_fkey;
create unique index if not exists profiles_user_id_key on public.profiles(user_id);

create table if not exists public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references auth.users(id) on delete cascade,
  theme text not null default 'refined-blue' check (theme in ('light', 'refined-blue', 'monochromatic', 'warm')),
  second_look_enabled boolean not null default true,
  major_edits_only boolean not null default true,
  learn_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.saved_topics add constraint saved_topics_user_id_auth_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.saved_topics validate constraint saved_topics_user_id_auth_fkey;
-- Bundled canonical topics may not have a knowledge_topics row yet; the stable key is the reference.
alter table public.saved_topics drop constraint if exists saved_topics_topic_key_fkey;
alter table public.second_look_feedback add constraint second_look_feedback_user_id_auth_fkey foreign key (user_id) references auth.users(id) on delete cascade not valid;
alter table public.second_look_feedback validate constraint second_look_feedback_user_id_auth_fkey;

alter table public.allowed_users enable row level security;
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.saved_topics enable row level security;
alter table public.second_look_feedback enable row level security;

-- No allowed_users policies: normal clients cannot enumerate it. Service role bypasses RLS.
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users read own preferences" on public.user_preferences;
create policy "Users read own preferences" on public.user_preferences for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users insert own preferences" on public.user_preferences;
create policy "Users insert own preferences" on public.user_preferences for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users update own preferences" on public.user_preferences;
create policy "Users update own preferences" on public.user_preferences for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users read own saved topics" on public.saved_topics;
create policy "Users read own saved topics" on public.saved_topics for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users insert own saved topics" on public.saved_topics;
create policy "Users insert own saved topics" on public.saved_topics for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users delete own saved topics" on public.saved_topics;
create policy "Users delete own saved topics" on public.saved_topics for delete to authenticated using ((select auth.uid()) = user_id);

-- Feedback is written by protected server routes with the service role. Users may read only their own rows.
drop policy if exists "Users read own feedback" on public.second_look_feedback;
create policy "Users read own feedback" on public.second_look_feedback for select to authenticated using ((select auth.uid()) = user_id);

create index if not exists allowed_users_active_email_idx on public.allowed_users(email) where is_active;
create index if not exists saved_topics_user_id_idx on public.saved_topics(user_id);
create index if not exists second_look_feedback_user_id_idx on public.second_look_feedback(user_id);

comment on table public.allowed_users is 'Server-only private-beta allowlist; never expose to normal clients.';
comment on table public.user_preferences is 'Cross-device UI preferences only; never report content.';
