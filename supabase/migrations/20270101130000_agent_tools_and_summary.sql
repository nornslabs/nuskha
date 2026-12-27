-- Agentic tool tables (refill_requests, side_effect_reports, appointments, medicine_prices, readings)
-- and conversation summary columns. Every user-owned table has RLS enforcing auth.uid() = user_id.

create table if not exists public.refill_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scan_id uuid references public.prescriptions(id) on delete set null,
  medicine text not null,
  quantity text,
  status text not null default 'requested',
  created_at timestamptz not null default now()
);

create index if not exists refill_requests_user_idx
  on public.refill_requests (user_id, created_at desc);

alter table public.refill_requests enable row level security;
revoke all on table public.refill_requests from public, anon;
grant select, insert, update, delete on table public.refill_requests to authenticated, service_role;

drop policy if exists refill_requests_own on public.refill_requests;
create policy refill_requests_own on public.refill_requests
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.side_effect_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scan_id uuid references public.prescriptions(id) on delete set null,
  medicine text not null,
  symptom text not null,
  created_at timestamptz not null default now()
);

create index if not exists side_effect_reports_user_idx
  on public.side_effect_reports (user_id, created_at desc);

alter table public.side_effect_reports enable row level security;
revoke all on table public.side_effect_reports from public, anon;
grant select, insert, update, delete on table public.side_effect_reports to authenticated, service_role;

drop policy if exists side_effect_reports_own on public.side_effect_reports;
create policy side_effect_reports_own on public.side_effect_reports
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scan_id uuid references public.prescriptions(id) on delete set null,
  type text not null check (type in ('doctor', 'lab')),
  item text not null,
  appointment_date date not null,
  slot text,
  booked_by text not null check (booked_by in ('patient_call', 'family_app', 'family_call')),
  status text not null default 'booked',
  created_at timestamptz not null default now()
);

create index if not exists appointments_user_idx
  on public.appointments (user_id, appointment_date desc);

alter table public.appointments enable row level security;
revoke all on table public.appointments from public, anon;
grant select, insert, update, delete on table public.appointments to authenticated, service_role;

drop policy if exists appointments_own on public.appointments;
create policy appointments_own on public.appointments
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('bp', 'sugar')),
  value text not null,
  taken_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists readings_user_idx
  on public.readings (user_id, taken_at desc);

alter table public.readings enable row level security;
revoke all on table public.readings from public, anon;
grant select, insert, update, delete on table public.readings to authenticated, service_role;

drop policy if exists readings_own on public.readings;
create policy readings_own on public.readings
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.medicine_prices (
  name text primary key,
  generic text not null,
  brand_price numeric(10, 2) not null,
  generic_price numeric(10, 2) not null,
  source text not null default 'Jan Aushadhi / NPPA'
);

alter table public.medicine_prices enable row level security;
revoke all on table public.medicine_prices from public, anon;
grant select on table public.medicine_prices to authenticated;
grant select, insert, update, delete on table public.medicine_prices to service_role;

drop policy if exists medicine_prices_read on public.medicine_prices;
create policy medicine_prices_read on public.medicine_prices
  for select to authenticated using (true);

insert into public.medicine_prices (name, generic, brand_price, generic_price, source)
values
  ('telma 40', 'Telmisartan 40 mg', 220.00, 28.00, 'Jan Aushadhi / NPPA'),
  ('dolo 650', 'Paracetamol 650 mg', 34.00, 12.00, 'Jan Aushadhi / NPPA'),
  ('crocin 500', 'Paracetamol 500 mg', 20.00, 8.00, 'Jan Aushadhi / NPPA'),
  ('augmentin 625', 'Amoxicillin 500 mg + Clavulanic Acid 125 mg', 204.00, 62.00, 'Jan Aushadhi / NPPA'),
  ('montair lc', 'Montelukast 10 mg + Levocetirizine 5 mg', 210.00, 32.00, 'Jan Aushadhi / NPPA'),
  ('shelcal 500', 'Calcium Carbonate 500 mg + Vitamin D3 250 IU', 144.00, 24.00, 'Jan Aushadhi / NPPA'),
  ('ascoril ls', 'Ambroxol + Levosalbutamol + Guaifenesin', 132.00, 48.00, 'Jan Aushadhi / NPPA'),
  ('pantocid 40', 'Pantoprazole 40 mg', 155.00, 18.00, 'Jan Aushadhi / NPPA'),
  ('pan 40', 'Pantoprazole 40 mg', 155.00, 18.00, 'Jan Aushadhi / NPPA'),
  ('omez 20', 'Omeprazole 20 mg', 62.00, 16.00, 'Jan Aushadhi / NPPA'),
  ('glycomet 500', 'Metformin 500 mg', 24.00, 10.00, 'Jan Aushadhi / NPPA'),
  ('amlong 5', 'Amlodipine 5 mg', 30.00, 8.00, 'Jan Aushadhi / NPPA'),
  ('atorva 10', 'Atorvastatin 10 mg', 92.00, 16.00, 'Jan Aushadhi / NPPA'),
  ('rosuvas 10', 'Rosuvastatin 10 mg', 148.00, 25.00, 'Jan Aushadhi / NPPA'),
  ('ecosprin 75', 'Aspirin 75 mg', 6.00, 4.00, 'Jan Aushadhi / NPPA'),
  ('thyronorm 50', 'Levothyroxine 50 mcg', 110.00, 42.00, 'Jan Aushadhi / NPPA'),
  ('azithral 500', 'Azithromycin 500 mg', 132.00, 45.00, 'Jan Aushadhi / NPPA'),
  ('cetzine 10', 'Cetirizine 10 mg', 21.00, 5.00, 'Jan Aushadhi / NPPA'),
  ('allegra 120', 'Fexofenadine 120 mg', 228.00, 38.00, 'Jan Aushadhi / NPPA'),
  ('zerodol p', 'Aceclofenac 100 mg + Paracetamol 325 mg', 72.00, 18.00, 'Jan Aushadhi / NPPA')
on conflict (name) do update
set generic = excluded.generic,
    brand_price = excluded.brand_price,
    generic_price = excluded.generic_price,
    source = excluded.source;

alter table public.conversations
  add column if not exists summary text,
  add column if not exists summary_generated_at timestamptz;
