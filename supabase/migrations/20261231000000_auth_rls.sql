-- Supabase Auth: user-owned conversations, prescriptions (scans), scan_turns,
-- call_attempts, and prefs with row-level security (auth.uid() = user_id).

-- 1. Add user_id columns
alter table public.conversations
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

alter table public.prescriptions
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

alter table public.scan_turns
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

alter table public.call_attempts
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

create table if not exists public.prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  language text not null default 'en-IN',
  answer_mode text not null default 'voice',
  updated_at timestamptz not null default now()
);

-- 2. Backfill from parent rows where possible, then delete unowned rows
update public.prescriptions p
set user_id = c.user_id
from public.conversations c
where p.conversation_id = c.id
  and p.user_id is null
  and c.user_id is not null;

update public.scan_turns st
set user_id = p.user_id
from public.prescriptions p
where st.scan_id = p.id
  and st.user_id is null
  and p.user_id is not null;

update public.call_attempts ca
set user_id = p.user_id
from public.prescriptions p
where ca.prescription_id = p.id
  and ca.user_id is null
  and p.user_id is not null;

delete from public.scan_turns where user_id is null;
delete from public.call_attempts where user_id is null;
delete from public.prescriptions where user_id is null;
delete from public.conversations where user_id is null;

alter table public.conversations alter column user_id set not null;
alter table public.prescriptions alter column user_id set not null;
alter table public.scan_turns alter column user_id set not null;
alter table public.call_attempts alter column user_id set not null;

create index if not exists conversations_user_id_created_at_idx
  on public.conversations (user_id, created_at desc);

create index if not exists prescriptions_user_id_created_at_idx
  on public.prescriptions (user_id, created_at desc);

create index if not exists scan_turns_user_id_created_at_idx
  on public.scan_turns (user_id, created_at desc);

create index if not exists call_attempts_user_id_created_at_idx
  on public.call_attempts (user_id, created_at desc);

-- 3. Enable RLS and grant table permissions to authenticated users
alter table public.conversations enable row level security;
alter table public.prescriptions enable row level security;
alter table public.scan_turns enable row level security;
alter table public.call_attempts enable row level security;
alter table public.prefs enable row level security;

revoke all on table public.conversations from public, anon;
revoke all on table public.prescriptions from public, anon;
revoke all on table public.scan_turns from public, anon;
revoke all on table public.call_attempts from public, anon;
revoke all on table public.prefs from public, anon;

grant select, insert, update, delete on table public.conversations to authenticated, service_role;
grant select, insert, update, delete on table public.prescriptions to authenticated, service_role;
grant select, insert, update, delete on table public.scan_turns to authenticated, service_role;
grant select, insert, update, delete on table public.call_attempts to authenticated, service_role;
grant select, insert, update, delete on table public.prefs to authenticated, service_role;

-- 4. Per-table RLS policies (auth.uid() = user_id)
drop policy if exists conversations_select_own on public.conversations;
drop policy if exists conversations_insert_own on public.conversations;
drop policy if exists conversations_update_own on public.conversations;
drop policy if exists conversations_delete_own on public.conversations;
create policy conversations_select_own on public.conversations
  for select to authenticated using (auth.uid() = user_id);
create policy conversations_insert_own on public.conversations
  for insert to authenticated with check (auth.uid() = user_id);
create policy conversations_update_own on public.conversations
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy conversations_delete_own on public.conversations
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists prescriptions_select_own on public.prescriptions;
drop policy if exists prescriptions_insert_own on public.prescriptions;
drop policy if exists prescriptions_update_own on public.prescriptions;
drop policy if exists prescriptions_delete_own on public.prescriptions;
create policy prescriptions_select_own on public.prescriptions
  for select to authenticated using (auth.uid() = user_id);
create policy prescriptions_insert_own on public.prescriptions
  for insert to authenticated with check (auth.uid() = user_id);
create policy prescriptions_update_own on public.prescriptions
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy prescriptions_delete_own on public.prescriptions
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists scan_turns_select_own on public.scan_turns;
drop policy if exists scan_turns_insert_own on public.scan_turns;
drop policy if exists scan_turns_update_own on public.scan_turns;
drop policy if exists scan_turns_delete_own on public.scan_turns;
create policy scan_turns_select_own on public.scan_turns
  for select to authenticated using (auth.uid() = user_id);
create policy scan_turns_insert_own on public.scan_turns
  for insert to authenticated with check (auth.uid() = user_id);
create policy scan_turns_update_own on public.scan_turns
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy scan_turns_delete_own on public.scan_turns
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists call_attempts_select_own on public.call_attempts;
drop policy if exists call_attempts_insert_own on public.call_attempts;
drop policy if exists call_attempts_update_own on public.call_attempts;
drop policy if exists call_attempts_delete_own on public.call_attempts;
create policy call_attempts_select_own on public.call_attempts
  for select to authenticated using (auth.uid() = user_id);
create policy call_attempts_insert_own on public.call_attempts
  for insert to authenticated with check (auth.uid() = user_id);
create policy call_attempts_update_own on public.call_attempts
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy call_attempts_delete_own on public.call_attempts
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists prefs_select_own on public.prefs;
drop policy if exists prefs_insert_own on public.prefs;
drop policy if exists prefs_update_own on public.prefs;
drop policy if exists prefs_delete_own on public.prefs;
create policy prefs_select_own on public.prefs
  for select to authenticated using (auth.uid() = user_id);
create policy prefs_insert_own on public.prefs
  for insert to authenticated with check (auth.uid() = user_id);
create policy prefs_update_own on public.prefs
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy prefs_delete_own on public.prefs
  for delete to authenticated using (auth.uid() = user_id);
