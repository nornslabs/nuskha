-- Tracks purchased medicine quantities against computed prescription totals.
-- Scoped per user + prescription + normalized medicine key with RLS.

create table if not exists public.medicine_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prescription_id uuid not null references public.prescriptions(id) on delete cascade,
  medicine_key text not null,
  medicine_name text not null,
  required_qty numeric,
  bought_qty numeric not null default 0 check (bought_qty >= 0),
  unit text not null default 'doses',
  updated_at timestamptz not null default now(),
  unique (user_id, prescription_id, medicine_key)
);

create index if not exists medicine_purchases_user_idx
  on public.medicine_purchases (user_id, updated_at desc);

alter table public.medicine_purchases enable row level security;
revoke all on table public.medicine_purchases from public, anon;
grant select, insert, update, delete on table public.medicine_purchases to authenticated, service_role;

drop policy if exists medicine_purchases_own on public.medicine_purchases;
create policy medicine_purchases_own on public.medicine_purchases
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
