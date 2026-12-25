-- Prescriptions, medicines, messages and share links (R1.4).

-- A value read from the paper with how sure we are of it: {"value": ..., "state": ...}.
create domain public.paper_field as jsonb
  check (coalesce(value ? 'value' and value ->> 'state' in ('ok', 'check', 'missing'), false));

create table public.prescriptions (
  id uuid primary key,
  created_at timestamptz not null,
  secret_hash text not null,
  person text,
  language text not null check (language in (
    'en-IN', 'hi-IN', 'bn-IN', 'mr-IN', 'ta-IN', 'te-IN', 'kn-IN', 'gu-IN', 'pa-IN', 'ml-IN', 'od-IN')),
  status text not null check (status in (
    'uploaded', 'checking', 'rejected', 'reading', 'explaining', 'ready', 'failed')),
  summary text,
  safety_line text,
  not_sure_prescription boolean not null,
  photo_path text
);

create table public.medicines (
  prescription_id uuid not null references public.prescriptions (id) on delete cascade,
  position integer not null,
  name public.paper_field not null,
  generic_name public.paper_field not null,
  strength public.paper_field not null,
  form public.paper_field not null,
  dose public.paper_field not null,
  frequency public.paper_field not null,
  times_per_day public.paper_field not null,
  boxes public.paper_field not null,
  when_needed public.paper_field not null,
  food_timing public.paper_field not null,
  days public.paper_field not null,
  other_instructions public.paper_field not null,
  original_line public.paper_field not null,
  spoken_sentence text,
  clip_path text,
  primary key (prescription_id, position)
);

create table public.messages (
  id bigint generated always as identity primary key,
  prescription_id uuid not null references public.prescriptions (id) on delete cascade,
  sender text not null check (sender in ('patient', 'nuskha')),
  text text not null,
  spoken boolean not null,
  grounded boolean not null,
  original_line text,
  clip_path text
);
create index messages_prescription_id on public.messages (prescription_id, id);

create table public.share_links (
  token text primary key,
  prescription_id uuid not null references public.prescriptions (id) on delete cascade,
  audio_path text not null,
  expires_at timestamptz not null
);
create index share_links_prescription_id on public.share_links (prescription_id);

-- R1.6: the browser gets nothing. Row level security is on with no policies, and
-- the browser's roles hold no privileges either. Only the server's key reads and
-- writes, and it needs explicit grants.
alter table public.prescriptions enable row level security;
alter table public.medicines enable row level security;
alter table public.messages enable row level security;
alter table public.share_links enable row level security;

revoke all on table public.prescriptions, public.medicines, public.messages, public.share_links
  from public, anon, authenticated;
grant select, insert, update, delete
  on table public.prescriptions, public.medicines, public.messages, public.share_links
  to service_role;

-- One transaction, so a prescription is never seen with half its medicines.
-- created_at and secret_hash keep their first values.
create function public.save_prescription(p_prescription jsonb, p_medicines jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.prescriptions
  select * from jsonb_populate_record(null::public.prescriptions, p_prescription)
  on conflict (id) do update set
    person = excluded.person,
    language = excluded.language,
    status = excluded.status,
    summary = excluded.summary,
    safety_line = excluded.safety_line,
    not_sure_prescription = excluded.not_sure_prescription,
    photo_path = excluded.photo_path;

  delete from public.medicines where prescription_id = (p_prescription ->> 'id')::uuid;

  insert into public.medicines
  select * from jsonb_populate_recordset(null::public.medicines, p_medicines);
$$;

revoke execute on function public.save_prescription(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.save_prescription(jsonb, jsonb) to service_role;
