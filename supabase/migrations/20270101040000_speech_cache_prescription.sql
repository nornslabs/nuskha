-- Links a clip made for one prescription to it, so that deleting the
-- prescription deletes the row. Shared clips keep a null prescription_id.

alter table public.speech_cache
  add column if not exists prescription_id uuid references public.prescriptions(id) on delete cascade;

create index if not exists speech_cache_prescription_id_idx
  on public.speech_cache (prescription_id);

-- The owner is named only in the path: prescriptions/<id>/speech-<key>.wav.
-- Looked up rather than cast, so a path naming a deleted prescription gives null.
create or replace function public.link_speech_cache()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  select id into new.prescription_id
  from public.prescriptions
  where id::text = substring(new.storage_path from '^prescriptions/([^/]+)/');
  return new;
end;
$$;

revoke execute on function public.link_speech_cache() from public, anon, authenticated;

drop trigger if exists speech_cache_link on public.speech_cache;
create trigger speech_cache_link
  before insert on public.speech_cache
  for each row execute function public.link_speech_cache();

update public.speech_cache c
set prescription_id = p.id
from public.prescriptions p
where p.id::text = substring(c.storage_path from '^prescriptions/([^/]+)/')
  and c.prescription_id is null;
