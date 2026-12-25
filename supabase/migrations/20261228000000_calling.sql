-- Phase 9: Calling (consent, encrypted phone numbers, attempt deduplication, daily alerts).

create table if not exists public.call_consents (
  prescription_id uuid primary key references public.prescriptions(id) on delete cascade,
  patient_phone_encrypted text,
  patient_consented boolean not null default false,
  family_phone_encrypted text,
  family_consented boolean not null default false,
  daily_times jsonb not null default '[]'::jsonb,
  timezone_offset_minutes integer not null default 330,
  updated_at timestamptz not null default now()
);

create table if not exists public.call_attempts (
  attempt_id text primary key,
  prescription_id uuid not null references public.prescriptions(id) on delete cascade,
  kind text not null,
  webhook_secret text not null,
  retry_count integer not null default 0,
  status text not null default 'placed',
  duration integer,
  transcript jsonb,
  variables jsonb,
  taken text,
  medicine text,
  side_effect boolean not null default false,
  wants_callback boolean not null default false,
  scheduled_for timestamptz,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.daily_family_alerts (
  prescription_id uuid not null references public.prescriptions(id) on delete cascade,
  medicine text not null,
  day_key text not null,
  created_at timestamptz not null default now(),
  primary key (prescription_id, medicine, day_key)
);

alter table public.call_consents enable row level security;
alter table public.call_attempts enable row level security;
alter table public.daily_family_alerts enable row level security;

revoke all on public.call_consents from public, anon, authenticated;
revoke all on public.call_attempts from public, anon, authenticated;
revoke all on public.daily_family_alerts from public, anon, authenticated;
grant all on public.call_consents, public.call_attempts, public.daily_family_alerts to service_role;
