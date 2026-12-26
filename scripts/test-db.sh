#!/bin/sh
# Runs tests/db against a throwaway Postgres and PostgREST in Docker, with
# Supabase's browser and server roles recreated. Nothing outside is touched.
#
# Twice over: Supabase projects used to grant new tables to the browser roles by
# default and newer ones grant nothing, and the migrations must be right on both.
set -eu
cd "$(dirname "$0")/.."

name="nuskha-testdb-$$"
secret="local-test-secret-not-used-anywhere-else"
user_id="00000000-0000-4000-8000-000000000001"
session_id="00000000-0000-4000-8000-000000000002"

cleanup() {
  docker rm -f "$name-rest" "$name-db" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

sql() {
  docker exec -i "$name-db" psql -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1 -qtA "$@"
}

run() {
  cleanup
  docker network create "$name" >/dev/null
  docker run -d --name "$name-db" --network "$name" -e POSTGRES_PASSWORD=postgres \
    postgres:17-alpine >/dev/null

  # Over TCP: during first start the server listens only on its socket.
  tries=0
  until docker exec "$name-db" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do
    tries=$((tries + 1))
    [ "$tries" -lt 60 ] || { echo "Postgres did not start" >&2; exit 1; }
    sleep 1
  done

  sql <<SQL
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator login noinherit password 'authenticator';
grant anon, authenticated, service_role to authenticator;
grant usage on schema public to anon, authenticated, service_role;

-- What the migrations use of Supabase Auth, which a bare Postgres does not have.
create schema auth;
create table auth.users (id uuid primary key);
create table auth.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade
);
create function auth.uid() returns uuid language sql stable as
  \$\$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid \$\$;
grant usage on schema auth to anon, authenticated, service_role;
insert into auth.users values ('$user_id');
insert into auth.sessions values ('$session_id', '$user_id');
SQL
  if [ "$1" = "open-defaults" ]; then
    sql <<SQL
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
SQL
  fi
  for migration in supabase/migrations/*.sql; do
    sql <"$migration"
  done

  docker run -d --name "$name-rest" --network "$name" -p 127.0.0.1::3000 \
    -e PGRST_DB_URI="postgres://authenticator:authenticator@$name-db:5432/postgres" \
    -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$secret" \
    postgrest/postgrest:v12.2.3 >/dev/null
  url="http://$(docker port "$name-rest" 3000/tcp | head -n 1)"

  tries=0
  until curl -fsS -o /dev/null "$url/" 2>/dev/null; do
    tries=$((tries + 1))
    [ "$tries" -lt 60 ] || { echo "PostgREST did not start" >&2; exit 1; }
    sleep 1
  done

  echo "== migrations on a database with $1"
  NUSKHA_TEST_POSTGREST_URL="$url" NUSKHA_TEST_JWT_SECRET="$secret" \
    NUSKHA_TEST_USER_ID="$user_id" NUSKHA_TEST_SESSION_ID="$session_id" pnpm exec vitest run tests/db

  # Logging out removes the session row. The conversation stays, unlinked.
  sql <<SQL
do \$\$
declare kept int;
begin
  delete from auth.sessions where id = '$session_id';
  select count(*) into kept from public.conversations where user_id = '$user_id' and session_id is null;
  if kept = 0 then
    raise exception 'deleting a session did not leave its conversation behind';
  end if;
end \$\$;
SQL
  echo "a conversation outlives its login session"

  # A clip made for one prescription goes with it. A shared clip has no parent.
  sql <<SQL
do \$\$
declare
  rx uuid := gen_random_uuid();
  gone uuid := gen_random_uuid();
begin
  insert into public.prescriptions (id, created_at, secret_hash, language, status, not_sure_prescription, user_id)
  values (rx, now(), 'h', 'en-IN', 'ready', false, '$user_id');
  perform public.claim_speech_cache(repeat('a', 64), 'prescriptions/' || rx || '/speech-a.wav', gen_random_uuid(), 60);
  perform public.claim_speech_cache(repeat('b', 64), 'speech-cache/b.wav', gen_random_uuid(), 60);
  -- A clip can finish after its prescription was deleted; that must not fail.
  perform public.claim_speech_cache(repeat('c', 64), 'prescriptions/' || gone || '/speech-c.wav', gen_random_uuid(), 60);
  if (select prescription_id from public.speech_cache where cache_key = repeat('a', 64)) is distinct from rx then
    raise exception 'an owned clip was not linked to its prescription';
  end if;
  delete from public.prescriptions where id = rx;
  if exists (select 1 from public.speech_cache where cache_key = repeat('a', 64)) then
    raise exception 'deleting a prescription left its clip behind';
  end if;
  if (select count(*) from public.speech_cache
      where cache_key in (repeat('b', 64), repeat('c', 64)) and prescription_id is null) <> 2 then
    raise exception 'unowned clips should stay, unlinked';
  end if;
  delete from public.speech_cache where cache_key in (repeat('b', 64), repeat('c', 64));
end \$\$;
SQL
  echo "a speech clip goes with its prescription"

  # Second line of defence: even if a browser role were granted a table by
  # mistake, row level security with no policies still shows and takes nothing.
  sql <<SQL
grant all on public.prescriptions, public.medicines, public.messages, public.share_links,
  public.rate_limit_slots to anon;
set role anon;
do \$\$
begin
  if (select count(*) from public.prescriptions) + (select count(*) from public.medicines)
     + (select count(*) from public.messages) + (select count(*) from public.share_links)
     + (select count(*) from public.rate_limit_slots) <> 0 then
    raise exception 'row level security let the browser role read rows';
  end if;
  begin
    insert into public.share_links values ('t', gen_random_uuid(), 'p', now());
    raise exception 'row level security let the browser role add a row';
  exception when insufficient_privilege then null;
  end;
end \$\$;
SQL
  echo "row level security alone also refuses the browser role"
}

run open-defaults
run no-defaults
