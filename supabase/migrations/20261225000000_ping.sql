-- The health check calls this to prove the database answers our service key.
create or replace function public.ping()
returns boolean
language sql
security invoker
set search_path = ''
as $$ select true $$;

-- R1.6: functions are executable by everyone unless that is taken away.
revoke execute on function public.ping() from public, anon, authenticated;
grant execute on function public.ping() to service_role;
