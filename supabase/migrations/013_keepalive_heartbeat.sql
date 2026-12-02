-- ============================================================
-- 013_keepalive_heartbeat.sql  —  A real database write for the keep-alive
--
-- ADDITIVE: one new single-row table and one function. Nothing existing
-- changes. Idempotent. Atomic (begin/commit). Run in the Supabase SQL editor.
-- Verified by calling keepalive_ping() with the anon key (see CURRENT_STATE).
--
-- Why: on 2026-12-02 Supabase paused the Free-plan project for "7 days of
-- inactivity" even though .github/workflows/keepalive.yml had read the
-- `boards` table with HTTP 200 every 2 days. An anon read that RLS filters
-- evidently doesn't count. This gives the keep-alive something that does:
-- an UPDATE that commits a transaction.
--
-- Safety: the anon key is public (it ships in the app), so anyone can call
-- keepalive_ping(). All it can ever do is move one timestamp and one counter
-- on one row. It writes at most once a minute; calls in between only read.
-- Clients can't touch the table directly: RLS is on with no policies, and
-- only this SECURITY DEFINER function writes to it.
--
-- Rollback:
--   drop function if exists public.keepalive_ping();
--   drop table if exists public.keepalive_heartbeat;
-- ============================================================

begin;

create table if not exists public.keepalive_heartbeat (
  id         integer primary key default 1 check (id = 1),
  pinged_at  timestamptz not null default now(),
  ping_count bigint      not null default 0
);

alter table public.keepalive_heartbeat enable row level security;
-- No policies on purpose: anon/authenticated get nothing directly.
revoke all on public.keepalive_heartbeat from anon, authenticated;

insert into public.keepalive_heartbeat (id) values (1) on conflict (id) do nothing;

create or replace function public.keepalive_ping()
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  t timestamptz;
begin
  -- Upsert, so it heals itself if the row is ever deleted.
  insert into keepalive_heartbeat as h (id, pinged_at, ping_count)
  values (1, now(), 1)
  on conflict (id) do update
     set pinged_at  = now(),
         ping_count = h.ping_count + 1
   where h.pinged_at < now() - interval '1 minute'
  returning h.pinged_at into t;

  if t is null then
    select pinged_at into t from keepalive_heartbeat where id = 1;
  end if;
  return t;
end;
$$;

revoke all on function public.keepalive_ping() from public;
grant execute on function public.keepalive_ping() to anon, authenticated;

commit;
