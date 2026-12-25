-- Durable scan progress. Each status poll claims and advances at most one step.
create table public.scan_workflows (
  prescription_id uuid primary key references public.prescriptions (id) on delete cascade,
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  lease_token uuid,
  lease_until timestamptz
);

alter table public.scan_workflows enable row level security;
revoke all on table public.scan_workflows from public, anon, authenticated;
grant select, insert, update, delete on table public.scan_workflows to service_role;

create or replace function public.claim_scan_step(
  p_prescription_id uuid,
  p_lease_token uuid,
  p_lease_seconds integer
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_lease_seconds < 1 or p_lease_seconds > 120 then
    raise exception 'invalid lease length' using errcode = '22023';
  end if;

  update public.scan_workflows
  set lease_token = p_lease_token,
      lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds)
  where prescription_id = p_prescription_id
    and (lease_until is null or lease_until <= clock_timestamp());
  return found;
end;
$$;

create or replace function public.finish_scan_step(
  p_prescription_id uuid,
  p_lease_token uuid,
  p_state jsonb,
  p_prescription jsonb,
  p_medicines jsonb
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform 1
  from public.scan_workflows
  where prescription_id = p_prescription_id and lease_token = p_lease_token
  for update;
  if not found then
    return false;
  end if;

  perform public.save_prescription(p_prescription, p_medicines);
  update public.scan_workflows
  set state = p_state, lease_token = null, lease_until = null
  where prescription_id = p_prescription_id and lease_token = p_lease_token;
  return found;
end;
$$;

revoke execute on function public.claim_scan_step(uuid, uuid, integer) from public, anon, authenticated;
revoke execute on function public.finish_scan_step(uuid, uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.claim_scan_step(uuid, uuid, integer) to service_role;
grant execute on function public.finish_scan_step(uuid, uuid, jsonb, jsonb, jsonb) to service_role;
