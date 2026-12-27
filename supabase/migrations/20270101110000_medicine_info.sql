create table if not exists public.medicine_info (
  key text primary key,
  name text not null,
  uses jsonb not null default '[]'::jsonb,
  side_effects jsonb not null default '[]'::jsonb,
  food jsonb not null default '[]'::jsonb,
  patient_info jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
