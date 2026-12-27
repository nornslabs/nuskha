-- Enable memory by default for new and existing users.
alter table public.user_prefs
  add column if not exists memory_enabled boolean not null default true;

alter table public.user_prefs
  alter column memory_enabled set default true;

update public.user_prefs
  set memory_enabled = true
  where memory_enabled = false;
