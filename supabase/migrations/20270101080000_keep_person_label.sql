-- Who a prescription is for is saved on its own when the user chooses it
-- (R12.45). Saving the rest of a prescription used to write back the name it had
-- read earlier, so an explanation finishing late could undo a new choice. The
-- name is now written here only when the prescription is first saved.
create or replace function public.save_prescription(p_prescription jsonb, p_medicines jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.prescriptions
  select * from jsonb_populate_record(null::public.prescriptions, p_prescription)
  on conflict (id) do update set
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
