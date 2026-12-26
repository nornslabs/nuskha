-- Add multi-time uniqueness and duration columns to existing reminders table.
alter table public.reminders
  add column if not exists days integer,
  add column if not exists ends_at timestamptz;

alter table public.reminders
  drop constraint if exists reminders_user_id_scan_id_key,
  drop constraint if exists reminders_user_id_scan_id_time_of_day_key;

alter table public.reminders
  add constraint reminders_user_id_scan_id_time_of_day_key
  unique (user_id, scan_id, time_of_day);
