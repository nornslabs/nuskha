-- What American medicine labels (openFDA) say, kept so that each is asked for once
-- a month. Phrases the app has checked, never the label itself. `label_id` is null
-- when there is no label. A row says nothing of who asked.
create table if not exists public.medicine_info (
  -- The ingredients as American labels name them, sorted: "amlodipine + telmisartan".
  name text primary key,
  label_id text,
  uses text[] not null default '{}',
  side_effects text[] not null default '{}',
  fetched_at timestamptz not null
);

-- No policies: only the server reads and writes it.
alter table public.medicine_info enable row level security;
revoke all on table public.medicine_info from public, anon, authenticated;
grant select, insert, update, delete on table public.medicine_info to service_role;
