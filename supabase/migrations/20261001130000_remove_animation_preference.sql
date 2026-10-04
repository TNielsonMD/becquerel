-- Remove the retired UI-only animation preference added by the preceding migration.
-- No account, clinical, or other preference data is affected.
alter table public.user_preferences
  drop column if exists animations_enabled;
