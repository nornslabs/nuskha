-- Multi-scan conversations: group scans per browser session and backfill existing rows.

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

alter table public.conversations enable row level security;

revoke all on table public.conversations from public, anon, authenticated;
grant select, insert, update, delete on table public.conversations to service_role;

alter table public.prescriptions
  add column if not exists conversation_id uuid references public.conversations(id) on delete set null;

create index if not exists prescriptions_conversation_id_created_at_idx
  on public.prescriptions (conversation_id, created_at desc);

-- Backfill existing prescriptions so each has a conversation row.
insert into public.conversations (id, created_at)
select id, created_at
from public.prescriptions
where conversation_id is null
on conflict (id) do nothing;

update public.prescriptions
set conversation_id = id
where conversation_id is null;
