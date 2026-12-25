#!/bin/sh
# Applies supabase/migrations/ to the database in SUPABASE_DB_URL, taken from the
# environment or .env.local. The Supabase CLI lists what is pending and asks first.
#
#   pnpm db:migrate                       apply pending migrations
#   pnpm db:migrate --dry-run             only list them
#   pnpm db:migrate --baseline <version>  record migrations up to <version> as
#                                         already applied, without running them
#                                         (for ones pasted into the SQL editor)
set -eu
cd "$(dirname "$0")/.."

if [ -z "${SUPABASE_DB_URL:-}" ]; then
  # A linked git worktree has no .env.local of its own, so also try the main checkout's.
  common=$(git rev-parse --git-common-dir 2>/dev/null || echo .git)
  for file in .env.local "$common/../.env.local"; do
    [ -f "$file" ] || continue
    SUPABASE_DB_URL=$(sed -n 's/^SUPABASE_DB_URL=//p' "$file" | tail -n 1 | sed 's/^["'\'']//; s/["'\'']$//')
    [ -z "$SUPABASE_DB_URL" ] || break
  done
fi

if [ -z "${SUPABASE_DB_URL:-}" ]; then
  echo "SUPABASE_DB_URL is not set." >&2
  echo "Copy it from the Supabase dashboard (Connect > Session pooler), add your" >&2
  echo "database password, and put it in .env.local." >&2
  exit 1
fi

supabase() {
  npx --yes supabase@2 "$@" --db-url "$SUPABASE_DB_URL"
}

if [ "${1:-}" = "--baseline" ]; then
  last="${2:?usage: db-migrate.sh --baseline <version>}"
  if ! ls "supabase/migrations/${last}_"*.sql >/dev/null 2>&1; then
    echo "No migration with version $last." >&2
    exit 1
  fi
  versions=""
  for path in supabase/migrations/*.sql; do
    version=$(basename "$path" | cut -d_ -f1)
    versions="$versions $version"
    [ "$version" != "$last" ] || break
  done
  # shellcheck disable=SC2086 # one argument per version
  supabase migration repair --status applied $versions
  exit 0
fi

supabase db push "$@"
