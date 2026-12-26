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
create function auth.uid() returns uuid language sql stable as
  \$\$ select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid \$\$;
grant usage on schema auth to anon, authenticated, service_role;
insert into auth.users values ('$user_id');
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
    NUSKHA_TEST_USER_ID="$user_id" pnpm exec vitest run tests/db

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
