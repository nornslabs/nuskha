-- Scheduled daily reminder calls per user, scan (prescription), and dose time.
-- Note: if the Vercel plan blocks 5-minute crons in vercel.json, schedule a
-- Supabase pg_cron + pg_net job every 5 minutes hitting GET /api/cron/reminders
-- with `Authorization: Bearer <CRON_SECRET>`.

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scan_id uuid not null references public.prescriptions(id) on delete cascade,
  time_of_day text not null check (time_of_day ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  timezone text not null default 'Asia/Kolkata',
  days integer,
  ends_at timestamptz,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, scan_id, time_of_day)
);

create index if not exists reminders_enabled_time_idx
  on public.reminders (enabled, time_of_day);

create index if not exists reminders_user_scan_idx
  on public.reminders (user_id, scan_id);

alter table public.reminders enable row level security;

revoke all on table public.reminders from public, anon;
grant select, insert, update, delete on table public.reminders to authenticated, service_role;

drop policy if exists reminders_select_own on public.reminders;
drop policy if exists reminders_insert_own on public.reminders;
drop policy if exists reminders_update_own on public.reminders;
drop policy if exists reminders_delete_own on public.reminders;

create policy reminders_select_own on public.reminders
  for select to authenticated using (auth.uid() = user_id);
create policy reminders_insert_own on public.reminders
  for insert to authenticated with check (auth.uid() = user_id);
create policy reminders_update_own on public.reminders
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy reminders_delete_own on public.reminders
  for delete to authenticated using (auth.uid() = user_id);
