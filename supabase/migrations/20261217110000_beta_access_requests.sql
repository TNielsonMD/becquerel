-- Requests are independent of allowed_users. Only manual approval grants access.
create table public.beta_access_requests (
  email text primary key check (email = lower(btrim(email)) and length(email) between 3 and 254),
  requested_at timestamptz not null default now()
);

create table public.beta_access_limits (
  bucket text primary key,
  started_at timestamptz not null,
  attempts integer not null
);

alter table public.beta_access_requests enable row level security;
alter table public.beta_access_limits enable row level security;
revoke all on public.beta_access_requests, public.beta_access_limits from public, anon, authenticated;

-- A single transaction serializes requests from the same source across workers.
-- Return the same result for a new email and a duplicate. False means throttled.
create function public.request_beta_access(p_email text, p_bucket text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  ts timestamptz := now();
begin
  delete from public.beta_access_limits where started_at <= ts - interval '1 minute';
  insert into public.beta_access_limits as limits (bucket, started_at, attempts)
    values (p_bucket, ts, 1)
    on conflict (bucket) do update set attempts = limits.attempts + 1
    where limits.attempts < case when p_bucket = 'shared' then 30 else 6 end;
  if not found then return false; end if;

  insert into public.beta_access_requests (email) values (p_email)
    on conflict (email) do nothing;
  return true;
end;
$$;

revoke all on function public.request_beta_access(text, text) from public, anon, authenticated;
grant execute on function public.request_beta_access(text, text) to service_role;
