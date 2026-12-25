alter table public.prescriptions add column explanation_summary text;

create or replace function public.save_prescription(p_prescription jsonb, p_medicines jsonb)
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
    explanation_summary = excluded.explanation_summary,
    safety_line = excluded.safety_line,
    not_sure_prescription = excluded.not_sure_prescription,
    photo_path = excluded.photo_path;

  delete from public.medicines where prescription_id = (p_prescription ->> 'id')::uuid;

  insert into public.medicines
  select * from jsonb_populate_recordset(null::public.medicines, p_medicines);
$$;

create table public.speech_cache (
  cache_key text primary key check (cache_key ~ '^[a-f0-9]{64}$'),
  storage_path text not null unique,
  ready boolean not null default false,
  lease_token uuid,
  lease_until timestamptz
);

alter table public.speech_cache enable row level security;
revoke all on table public.speech_cache from public, anon, authenticated;
grant select, insert, update, delete on table public.speech_cache to service_role;

create function public.claim_speech_cache(
  p_cache_key text,
  p_storage_path text,
  p_lease_token uuid,
  p_lease_seconds integer
) returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cache public.speech_cache%rowtype;
begin
  if p_lease_seconds < 1 or p_lease_seconds > 120 then
    raise exception 'invalid lease length' using errcode = '22023';
  end if;

  insert into public.speech_cache (cache_key, storage_path, lease_token, lease_until)
  values (p_cache_key, p_storage_path, p_lease_token, clock_timestamp() + make_interval(secs => p_lease_seconds))
  on conflict (cache_key) do nothing;

  select * into v_cache
  from public.speech_cache
  where cache_key = p_cache_key
  for update;

  if v_cache.storage_path <> p_storage_path then
    raise exception 'speech cache path mismatch' using errcode = '22023';
  end if;
  if v_cache.ready then
    return 'ready';
  end if;
  if v_cache.lease_until > clock_timestamp() and v_cache.lease_token <> p_lease_token then
    return 'pending';
  end if;

  update public.speech_cache
  set lease_token = p_lease_token,
      lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds)
  where cache_key = p_cache_key;
  return 'claimed';
end;
$$;

create function public.complete_speech_cache(p_cache_key text, p_lease_token uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.speech_cache
  set ready = true, lease_token = null, lease_until = null
  where cache_key = p_cache_key and lease_token = p_lease_token;
  return found;
end;
$$;

create function public.release_speech_cache(p_cache_key text, p_lease_token uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.speech_cache
  set lease_token = null, lease_until = null
  where cache_key = p_cache_key and lease_token = p_lease_token and not ready;
$$;

revoke execute on function public.claim_speech_cache(text, text, uuid, integer) from public, anon, authenticated;
revoke execute on function public.complete_speech_cache(text, uuid) from public, anon, authenticated;
revoke execute on function public.release_speech_cache(text, uuid) from public, anon, authenticated;
grant execute on function public.claim_speech_cache(text, text, uuid, integer) to service_role;
grant execute on function public.complete_speech_cache(text, uuid) to service_role;
grant execute on function public.release_speech_cache(text, uuid) to service_role;
