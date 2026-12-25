-- Persisted follow-up Q&A turns per scan, ordered by created_at.

create table if not exists public.scan_turns (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.prescriptions(id) on delete cascade,
  created_at timestamptz not null default now(),
  question_text text not null,
  answer_text text not null,
  answer_audio_url text,
  grounded boolean not null default true
);

create index if not exists scan_turns_scan_id_created_at_idx
  on public.scan_turns (scan_id, created_at asc);

alter table public.scan_turns enable row level security;

revoke all on table public.scan_turns from public, anon, authenticated;
grant select, insert, update, delete on table public.scan_turns to service_role;
