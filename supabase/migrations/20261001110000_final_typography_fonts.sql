-- Replace retired typography choices without losing user preference records.
-- Presentation preferences only; no report or clinical content is stored here.
alter table public.user_preferences
  drop constraint if exists user_preferences_font_family_check;

update public.user_preferences
set font_family = 'inter', updated_at = now()
where font_family in ('system', 'source_sans_3');

alter table public.user_preferences
  alter column font_family set default 'inter',
  add constraint user_preferences_font_family_check
    check (font_family in ('inter', 'ibm_plex_sans', 'atkinson_hyperlegible', 'neuton'));
