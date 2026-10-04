-- Persistent UI motion preference only; no report or clinical content is stored here.
alter table public.user_preferences
  add column if not exists animations_enabled boolean not null default true;
