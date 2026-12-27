-- When the person a prescription is for was chosen, by the server's clock. A name
-- that waited on an offline phone must not replace one chosen after it. Null:
-- saved before this was kept, so any choice is newer.
alter table public.prescriptions
  add column if not exists person_chosen_at timestamptz;

-- Set when a scan is to be deleted whole, before any of its files go. From then
-- on it is in no list and its paper is not recognised, so that nothing new is
-- put in a record about to disappear. The row stays until every file has gone.
alter table public.prescriptions
  add column if not exists delete_requested_at timestamptz;

-- When each user last asked for everything to be deleted. An upload that was
-- still being stored then has no record yet for the delete to find, so it looks
-- here once it has one. Only the server reads and writes it.
create table if not exists public.delete_everything_requests (
  user_id uuid primary key references auth.users (id) on delete cascade,
  up_to timestamptz not null
);

alter table public.delete_everything_requests enable row level security;
revoke all on table public.delete_everything_requests from public, anon, authenticated;
grant select, insert, update, delete on table public.delete_everything_requests to service_role;
