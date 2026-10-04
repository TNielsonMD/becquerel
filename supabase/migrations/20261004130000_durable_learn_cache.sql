-- Restore the existing canonical Learn cache defined in supabase/schema.sql.
-- Generic learning topics only; never reports or patient-specific output.
create table if not exists public.knowledge_topics (
  topic_key text primary key,
  title text not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.knowledge_topics enable row level security;
-- The existing repository reads/writes with the server service-role key.
-- No browser policies are added and no existing policies are changed.
revoke all on public.knowledge_topics from public, anon, authenticated;
grant all on public.knowledge_topics to service_role;
