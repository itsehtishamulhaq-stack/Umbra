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
node dist/main.js migrate
east(){ INSTANCE=east PORT=13001 node dist/main.js >"$tmp/east.log" 2>&1 & eastpid=$!; }
west(){ INSTANCE=west PORT=13002 node dist/main.js >>"$tmp/west.log" 2>&1 & westpid=$!; }
east; west
node web/serve.cjs > "$tmp/web.log" 2>&1 &
{
 echo "pid $tmp/nginx.pid; error_log $tmp/edge.log; events { worker_connections 1024; } http { access_log off; client_body_temp_path $tmp/body; proxy_temp_path $tmp/proxy; fastcgi_temp_path $tmp/fastcgi; uwsgi_temp_path $tmp/uwsgi; scgi_temp_path $tmp/scgi;"
 sed 's/frontend:5173/127.0.0.1:5173/g;s/east:3000/127.0.0.1:13001/g;s/west:3000/127.0.0.1:13002/g;s/listen 80;/listen 127.0.0.1:18080;/' ops/nginx.conf
 echo '}'
} > "$tmp/nginx.conf"
nginx -e stderr -p "$tmp" -c "$tmp/nginx.conf" -g 'daemon off;' &
sed -e "s|/etc/prometheus/alerts.yml|$base/ops/alerts.yml|" -e 's/frontend:5173/127.0.0.1:5173/g;s/east:3000/127.0.0.1:13001/g;s/west:3000/127.0.0.1:13002/g' ops/prometheus.yml > "$tmp/prom.yml"
prometheus --config.file="$tmp/prom.yml" --storage.tsdb.path="$tmp/metrics" --web.listen-address=127.0.0.1:19090 > "$tmp/prom.log" 2>&1 &
if [ -n "${GRAFANA_HOME:-}" ]; then
 mkdir -p "$tmp"/provisioning/{dashboards,datasources}
 sed "s|/var/lib/grafana/dashboards|$tmp/boards|" ops/dashboard.yml > "$tmp/provisioning/dashboards/sky.yml"
 mkdir "$tmp/boards"; cp ops/board.json "$tmp/boards/"
 sed 's/prometheus:9090/127.0.0.1:19090/' ops/datasource.yml > "$tmp/provisioning/datasources/sky.yml"
 GF_SERVER_HTTP_ADDR=127.0.0.1 GF_SERVER_HTTP_PORT=13100 GF_PATHS_DATA=$tmp/grafana GF_PATHS_PROVISIONING=$tmp/provisioning GF_ANALYTICS_REPORTING_ENABLED=false GF_PLUGINS_PREINSTALL_DISABLED=true GF_AUTH_ANONYMOUS_ENABLED=true GF_AUTH_ANONYMOUS_ORG_ROLE=Viewer "$GRAFANA_HOME/bin/grafana" server --homepath "$GRAFANA_HOME" > "$tmp/graf.log" 2>&1 &
fi
wait_api(){ for i in {1..60}; do if curl -sf "http://127.0.0.1:$1/health" >/dev/null;then return;fi;sleep .5;done;return 1; }
wait_api 13001; wait_api 13002
stamp(){ echo "$(date -u '+%Y-%m-%dT%H:%M:%S.%3NZ') $1" | tee -a evidence/timeline.txt; }
: >evidence/timeline.txt
stamp begin
curl -fsS "$BASE_URL/campaigns/meridian/planning" | grep -q "id=\"root\""
curl -fsS "$BASE_URL/service/health" > evidence/gateway-health.json
node scripts/field.cjs data/meridian.json meridian > evidence/field.txt
psql -X -v ON_ERROR_STOP=1 -f ops/history.sql > evidence/history-plan.txt
node --test tests/system.js > evidence/integration.tap
sleep 7
export UMBRA_BENCH=yes
node ops/load.js
stamp healthy_done
export UMBRA_NATIVE_PIPE=$tmp/stop
UMBRA_DRILL=yes node ops/load.js &
load=$!
for i in {1..6000}; do if [ -s "$UMBRA_NATIVE_PIPE" ];then break;fi; sleep .01;done
stamp west_stop
kill "$westpid"; wait "$westpid" || true
stamp west_stopped
wait "$load"
stamp interrupted_done
for i in {1..35};do
 curl -sf http://127.0.0.1:19090/api/v1/alerts > evidence/outage-alert.json
 if grep -q '"state":"firing"' evidence/outage-alert.json; then break;fi
 sleep 1
done
stamp alert_sample
west; wait_api 13002
stamp west_healthy
sleep 11
for i in {1..10};do curl -fsS "$BASE_URL/health"; echo; done > evidence/after-recovery.ndjson
curl -sf http://127.0.0.1:19090/api/v1/alerts > evidence/recovered-alerts.json
stamp recovered
psql -X -c "COPY (SELECT campaign,key,version,actor,request,at FROM journal ORDER BY at) TO STDOUT CSV HEADER" > evidence/journal.csv
grep -h '^{' "$tmp"/{east,west}.log > evidence/requests.ndjson
pg_dump -Fc > "$tmp/db.dump"
pgstart restore 15433
pg_restore -p 15433 --no-owner --exit-on-error -d postgres "$tmp/db.dump"
psql -X -p 15433 -At -f ops/restore.sql > "$tmp/copy.json"
node ops/restore.js "$tmp/copy.json" exports/meridian.json
node src/replay.js exports/restored.json > evidence/restore-result.json
node src/replay.js exports/restored.json 4 > evidence/restore-v4.json
stamp restored
cp "$tmp/edge.log" evidence/nginx-errors.txt
cp exports/meridian.json evidence/meridian-live.json
cp exports/restored.json evidence/meridian-restored.json
node ops/reconcile.js
if [ -n "${GRAFANA_HOME:-}" ];then curl -fsS http://127.0.0.1:13100/api/dashboards/uid/umbra > evidence/grafana.json; fi
for metric in up umbra_requests_total umbra_cache_total umbra_decisions_total umbra_seconds_bucket ALERTS;do
 curl -fsSG http://127.0.0.1:19090/api/v1/query_range --data-urlencode "query=$metric" -d "start=$(date -d "$(head -1 evidence/timeline.txt|cut -d' ' -f1)" +%s)" -d "end=$(date +%s)" -d step=5 > "evidence/series-$metric.json"
done
stamp end
