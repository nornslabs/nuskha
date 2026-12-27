-- Multi-page prescriptions: scan_pages table and per-medicine conflict/page tracking (6.13).

alter table public.prescriptions
  add column if not exists doc_type text;

alter table public.medicines
  add column if not exists conflict boolean not null default false,
  add column if not exists page_index integer;

create table if not exists public.scan_pages (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.prescriptions(id) on delete cascade,
  page_index integer not null,
  image_url text not null,
  image_hash text not null,
  doc_type text,
  classify_confidence double precision,
  classification_status text,
  status text not null default 'queued'
    check (status in ('queued', 'classified', 'extracted', 'skipped', 'failed')),
  extracted jsonb,
  annotations jsonb,
  error text,
  created_at timestamptz not null default now(),
  unique (scan_id, page_index)
);

alter table public.scan_pages enable row level security;

revoke all on table public.scan_pages from public, anon;
grant select, insert, update, delete on table public.scan_pages to authenticated, service_role;

drop policy if exists scan_pages_select_own on public.scan_pages;
drop policy if exists scan_pages_insert_own on public.scan_pages;
drop policy if exists scan_pages_update_own on public.scan_pages;
drop policy if exists scan_pages_delete_own on public.scan_pages;

create policy scan_pages_select_own on public.scan_pages
  for select to authenticated
  using (exists (
    select 1 from public.prescriptions p
    where p.id = scan_pages.scan_id and p.user_id = auth.uid()
  ));

create policy scan_pages_insert_own on public.scan_pages
  for insert to authenticated
  with check (exists (
    select 1 from public.prescriptions p
    where p.id = scan_pages.scan_id and p.user_id = auth.uid()
  ));

create policy scan_pages_update_own on public.scan_pages
  for update to authenticated
  using (exists (
    select 1 from public.prescriptions p
    where p.id = scan_pages.scan_id and p.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.prescriptions p
    where p.id = scan_pages.scan_id and p.user_id = auth.uid()
  ));

create policy scan_pages_delete_own on public.scan_pages
  for delete to authenticated
  using (exists (
    select 1 from public.prescriptions p
    where p.id = scan_pages.scan_id and p.user_id = auth.uid()
  ));
