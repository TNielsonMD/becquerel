# Becquerel private-beta authentication

Becquerel uses Supabase Auth with Google OAuth. Authentication proves identity;
`allowed_users` controls authorization. Every protected page and API revalidates
the user and checks that the normalized email is active in the allowlist.

## Required environment

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

Older Supabase projects may set `NEXT_PUBLIC_SUPABASE_ANON_KEY` instead of the
publishable key. The service-role key is server-only and must never use a
`NEXT_PUBLIC_` prefix.

## Supabase dashboard setup

1. Apply `supabase/migrations/20260930140000_private_beta_auth.sql`.
2. In Authentication → Providers, enable Google and configure the Google client
   ID and secret.
3. In Authentication → URL Configuration, set the Site URL for the deployment.
4. Add `http://localhost:3000/auth/callback` for local development and
   `https://YOUR_DOMAIN/auth/callback` for production to Redirect URLs.
5. Developers with Second Look catalog-management permission can add, deactivate,
   and reactivate approved users at `/developer/members`. The protected API uses
   the server-only service role; `allowed_users` remains unavailable to normal
   browser clients. The SQL below remains available as an administrative fallback.

```sql
insert into public.allowed_users (email, first_name, last_name)
values ('approved@example.com', 'Tanner', 'Nielson')
on conflict (email) do update
set first_name = excluded.first_name,
    last_name = excluded.last_name,
    is_active = true;
```

Disable access without deleting history:

```sql
update public.allowed_users
set is_active = false
where email = 'approved@example.com';
```

The next protected request rejects a disabled user. An unapproved OAuth callback
is signed out and redirected to `/access-denied`.

## Data model and RLS

- `allowed_users`: server/service-role access only; no normal-client policy.
- `profiles`: one row per `auth.users` ID; users can select only their own row.
- `user_preferences`: one row per user; users can select/insert/update only their
  own row. The protected server API performs current writes.
- `saved_topics`: canonical topic keys per user; users can read/insert/delete only
  their own rows. Educational content is not duplicated.
- `second_look_feedback`: concept-level feedback tied to `user_id`; users can read
  only their own rows. The server writes it after authorization.

The service role provisions profiles and defaults idempotently using unique
`user_id` constraints. Display names come from the allowlist as first initial plus
last name, such as `T. Nielson`.

## Request protection and privacy

`/revisions`, `/api/review`, `/api/learn`, `/api/feedback`,
`/api/preferences`, and `/api/saved-topics` require an authenticated, active
allowlisted user. The current Learn experience remains a tab under `/revisions`.

OAuth cookies are refreshed in the Next.js 16 `proxy.ts`. Server authorization
uses a fresh Supabase Auth user lookup and never trusts a client-provided user ID.

Accounts store access, display, preferences, saved canonical topic keys, and
concept-level feedback. Becquerel still has no cases, report history, recent reports,
or user-report table. Pasted reports and review output remain only in browser,
request, and transient server memory and are cleared by full-page sign-out.
