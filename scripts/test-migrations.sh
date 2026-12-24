#!/usr/bin/env bash
# Applique toutes les migrations sur une base PostgreSQL vide puis vérifie leur comportement.
# Usage : DATABASE_URL=postgresql://postgres@localhost:5432/postgres scripts/test-migrations.sh
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL manquante}"
cd "$(dirname "$0")/.."
run() { psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 "$@"; }
run -f supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do
  echo "→ $f"
  run -f "$f"
done
run -f supabase/tests/20_securite.sql
run -f supabase/tests/10_behaviour.sql
echo "Migrations OK"
