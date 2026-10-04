-- Persist the selected review workflow without altering saved Full Review feature preferences.
-- This table remains preference-only and contains no report or generated clinical content.

alter table public.user_preferences
  add column if not exists review_mode text not null default 'full';

alter table public.user_preferences
  drop constraint if exists user_preferences_review_mode_check;

alter table public.user_preferences
  add constraint user_preferences_review_mode_check
  check (review_mode in ('full', 'impression_only'));

comment on column public.user_preferences.review_mode is
  'Persistent workflow selection only: full or impression_only. Never report content.';
