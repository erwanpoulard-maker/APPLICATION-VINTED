#!/usr/bin/env bash
# Démarre une copie de Vendia avec de fausses données : base de test, API et site (http://localhost:3000).
# Rien ne touche au vrai site ni à la vraie base. Aucune clé d'IA : aucun appel payant.
# Usage : DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres scripts/attaques/lancer.sh
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL manquante}"
case "$DATABASE_URL" in *localhost*|*127.0.0.1*) ;; *) echo "Base locale seulement"; exit 1 ;; esac
cd "$(dirname "$0")/../.."
W="${ATTAQUES_DIR:-/tmp/attaques}"; mkdir -p "$W"
export JWT_TEST="$(openssl rand -hex 32)"
MDP="$(openssl rand -hex 16)"
echo "JWT_TEST=$JWT_TEST" > "$W/env"

scripts/test-migrations.sh > "$W/migrations.log" 2>&1 || { tail -5 "$W/migrations.log"; exit 1; }
psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 <<SQL
do \$\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator login noinherit; end if; end \$\$;
alter role authenticator password '$MDP';
grant anon, authenticated to authenticator;
create or replace function auth.uid() returns uuid language sql stable as \$\$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::json->>'sub')::uuid \$\$;
SQL

if [ ! -x "$W/postgrest" ]; then
  curl -sSfL https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz | tar xJ -C "$W"
fi
BASE="$(psql "$DATABASE_URL" -tAc 'select current_database()')"
printf 'db-uri = "postgres://authenticator:%s@localhost:5432/%s"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "%s"\nserver-port = 3001\nserver-host = "127.0.0.1"\n' "$MDP" "$BASE" "$JWT_TEST" > "$W/postgrest.conf"
nohup "$W/postgrest" "$W/postgrest.conf" > "$W/postgrest.log" 2>&1 &
nohup node scripts/attaques/passerelle.mjs > "$W/passerelle.log" 2>&1 &

export NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local
unset ANTHROPIC_API_KEY GEMINI_API_KEY || true
npm run build > "$W/build.log" 2>&1 || { tail -20 "$W/build.log"; exit 1; }
nohup npx next start -p 3000 > "$W/site.log" 2>&1 &
for _ in $(seq 30); do curl -sf -o /dev/null http://localhost:3000/connexion && break; sleep 1; done
node --env-file="$W/env" scripts/attaques/jetons.mjs cookie > "$W/cookie"
code="$(curl -s -o /dev/null -w '%{http_code}' -H "cookie: $(cat "$W/cookie")" http://localhost:3000/articles)"
[ "$code" = 200 ] || { echo "La copie ne répond pas ($code)"; tail -5 "$W/site.log"; exit 1; }
echo "Copie prête : http://localhost:3000"
