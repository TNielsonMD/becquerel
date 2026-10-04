-- Complete owner-only RLS for idempotent Library upserts.
create policy "Users update own saved topics" on public.saved_topics
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users update own saved articles" on public.saved_articles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
