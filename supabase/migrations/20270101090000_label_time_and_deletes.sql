-- When the person a prescription is for was chosen, by the server's clock. A name
-- that waited on an offline phone must not replace one chosen after it. Null:
-- saved before this was kept, so any choice is newer.
alter table public.prescriptions
  add column if not exists person_chosen_at timestamptz;
