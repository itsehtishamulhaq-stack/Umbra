#!/usr/bin/env bash
# Run from the Git checkout on an isolated single-user Linux machine after npm ci and npm run build.
set -euo pipefail
umask 077
d=$(mktemp -d)
trap 'for p in $(jobs -pr);do kill "$p" || true;done; pg_ctl -D "$d/db" -m fast stop >/dev/null 2>&1 || true; rm -rf "$d"' EXIT
mkdir "$d/old"
git archive 337cfbd |tar -xC "$d/old"
ln -s "$PWD/node_modules" "$d/old/node_modules"
(cd "$d/old" && npm run build > "$d/build")
export PGHOST=127.0.0.1 PGPORT=15439 PGUSER=sky PGDATABASE=postgres
export DATABASE_URL=postgres://sky@127.0.0.1:15439/postgres REDIS_URL=redis://127.0.0.1:16389 HOST=127.0.0.1 PORT=18089 BASE_URL=http://127.0.0.1:18089
for k in JWT_SECRET OBSERVER_PASSWORD DIRECTOR_PASSWORD ANALYST_PASSWORD; do export "$k=$(node -p "require('crypto').randomBytes(32).toString('hex')")";done
initdb --no-locale -E UTF8 -U sky -A trust -D "$d/db" > /dev/null
pg_ctl -D "$d/db" -l "$d/server" -o "-p $PGPORT -k '' -h 127.0.0.1" -w start
redis-server --port 16389 --bind 127.0.0.1 --dir "$d" --save '' > "$d/redis" &
node dist/main.js migrate
start(){
 (cd "$1"; export RELEASE="$2"; exec node dist/main.js) >"$d/api" 2>&1 &
 pid=$!
 for i in {1..60}; do if curl -fs "$BASE_URL/health" > "$d/health" && grep -q "$2" "$d/health"; then cat "$d/health";echo;return; fi; sleep .15;done
 cat "$d/api";exit 1
}
stop(){ kill "$pid"; wait "$pid" || true; }
verify(){
 node -e 'const h=require("./scripts/rehearsal.cjs");(async()=>{const x=await h.request("campaigns/rollback-test/export",await h.login("analyst"));require("assert/strict").deepEqual(x.state,require("./exports/rollback-test.json").state);console.log("Authenticated export matched sealed version",x.state.version)})()'
}
start "$d/old" 337cfbd
node scripts/field.cjs data/meridian.json rollback-test
verify;stop
start . 390ec39
verify;stop
start "$d/old" 337cfbd
verify
echo "Native API rollback passed on the same PostgreSQL database."
