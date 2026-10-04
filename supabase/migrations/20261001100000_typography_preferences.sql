-- Per-user presentation preferences only. No report or clinical content is stored here.
alter table public.user_preferences
  add column if not exists font_family text not null default 'system'
    check (font_family in ('system', 'inter', 'source_sans_3', 'neuton')),
  add column if not exists font_size text not null default 'default'
    check (font_size in ('small', 'default', 'large'));
