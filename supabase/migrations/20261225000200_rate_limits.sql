-- Rate limits shared by every server instance: R1.11 (Sarvam account limits)
-- and R1.12 (per visitor). One row per slot in use, so the limit holds in any
-- window, not just in clock-aligned ones.
create table public.rate_limit_slots (
  key text not null,
  expires_at timestamptz not null
);

create index rate_limit_slots_key on public.rate_limit_slots (key, expires_at);
create index rate_limit_slots_expiry on public.rate_limit_slots (expires_at);

-- R1.6: no policies, so anon and authenticated get nothing.
alter table public.rate_limit_slots enable row level security;
revoke all on table public.rate_limit_slots from anon, authenticated;
grant select, insert, update, delete on table public.rate_limit_slots to service_role;

-- Takes a slot under p_key if fewer than p_limit are held, and returns 0.
-- Otherwise takes nothing and returns the milliseconds until one frees up.
create or replace function public.take_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns integer
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_now timestamptz;
  v_held int;
  v_frees_at timestamptz;
begin
  if p_limit < 1 or p_window_seconds < 1 then
    raise exception 'limit and window must be positive' using errcode = '22023';
  end if;

  -- One caller per key at a time, so two cannot both take the last slot.
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));
  -- Read after the lock: the wait for it must not count against the window.
  v_now := clock_timestamp();

  -- Clears out every key, including visitors who never come back. Skipping
  -- locked rows keeps callers of different keys from deadlocking.
  delete from public.rate_limit_slots
  where ctid = any (array(
    select ctid from public.rate_limit_slots
    where expires_at <= v_now
    for update skip locked
  ));

  select count(*), min(expires_at) into v_held, v_frees_at
  from public.rate_limit_slots
  where key = p_key and expires_at > v_now;

  if v_held < p_limit then
    insert into public.rate_limit_slots (key, expires_at)
    values (p_key, v_now + make_interval(secs => p_window_seconds));
    return 0;
  end if;

  return greatest(1, ceil(extract(epoch from (v_frees_at - v_now)) * 1000))::integer;
end;
$$;

revoke execute on function public.take_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.take_rate_limit(text, int, int) to service_role;
