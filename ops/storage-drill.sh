#!/usr/bin/env bash
# Disposable loopback-only test harness. Run from the built repository.
set -euo pipefail
umask 077
base=$PWD
tmp=$(mktemp -d)
echo "Temporary working folder $tmp"
mkdir -p evidence "$tmp"/{body,proxy,fastcgi,uwsgi,scgi,logs}
export PGHOST=127.0.0.1 PGPORT=15432 PGUSER=sky PGDATABASE=postgres
export DATABASE_URL=postgres://sky@127.0.0.1:15432/postgres REDIS_URL=redis://127.0.0.1:16379 HOST=127.0.0.1 BASE_URL=http://127.0.0.1:18080 RELEASE=241833-r2
for key in DIRECTOR_PASSWORD OBSERVER_PASSWORD ANALYST_PASSWORD JWT_SECRET GF_SECURITY_ADMIN_PASSWORD; do export "$key=$(node -p "require('crypto').randomBytes(32).toString('hex')")"; done
export NO_PROXY=localhost,127.0.0.1 no_proxy=localhost,127.0.0.1
cleanup(){
 for p in $(jobs -pr); do kill "$p" 2>/dev/null || true; done
 for d in db restore; do pg_ctl -D "$tmp/$d" -m fast stop >/dev/null 2>&1 || true; done
}
trap cleanup EXIT
pgstart(){
 initdb --no-locale -E UTF8 -U sky -A trust -D "$tmp/$1" > "$tmp/init-$1"
 pg_ctl -D "$tmp/$1" -l "$tmp/$1.log" -o "-p $2 -k '' -h 127.0.0.1" -w start
}
pgstart db 15432
redis-server --port 16379 --bind 127.0.0.1 --dir "$tmp" --save '' > "$tmp/redis.log" 2>&1 &
redis=$!
export UMBRA_ISOLATED=yes UMBRA_STOP_FILE=$tmp/stop
node dist/main.js migrate
node -e "const {db}=require('./dist/database');(async()=>{await db.initialize();await db.undoLastMigration();await db.destroy()})()"
PORT=18080 INSTANCE=single node dist/main.js > "$tmp/service.log" 2>&1 &
for i in {1..40}; do if curl -sf "$BASE_URL/health" >/dev/null;then break;fi;sleep .3;done
node scripts/field.cjs data/meridian.json upgrade-case > "$tmp/actions.txt"
psql -X -At -c "select name,version,state->>'phase',md5(state::text) from campaigns" > evidence/upgrade-before.txt
node dist/main.js migrate
psql -X -At -c "select name,version,state->>'phase',md5(state::text) from campaigns" > evidence/upgrade-after.txt
cmp evidence/upgrade-before.txt evidence/upgrade-after.txt
node ops/verify-storage.js > evidence/storage.json &
probe=$!
for i in {1..150}; do if [ -s "$tmp/stop" ];then break;fi;sleep .05;done
kill "$redis";wait "$redis" || true
wait "$probe"
export API_TARGET="$BASE_URL" WEB_URL=http://127.0.0.1:5173
node_modules/.bin/vite web --host 127.0.0.1 --port 5173 --strictPort > "$tmp/web.log" 2>&1 &
for i in {1..50}; do if curl -sf "$WEB_URL/service/health" >/dev/null; then break;fi;sleep .2;done
node_modules/.bin/playwright test tests/console.spec.js --reporter=line >evidence/browser.txt 2>&1
