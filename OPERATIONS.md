# Operations and release record

## Database and cache

Within one transaction insert the unique name if absent, lock that campaign row FOR UPDATE, look up its command key, replay an identical validated command before any stale-version check, then persist state, command, snapshot and response together. The row lock serialises writers for that campaign only. The unique insert covers first use. PostgreSQL lock_timeout is three seconds. In two psql terminals on a disposable database, hold BEGIN and SELECT * FROM campaigns WHERE name='meridian' FOR UPDATE in session A on an existing row. In B use BEGIN, SET LOCAL lock_timeout='3s', then the same SELECT. After timeout ROLLBACK in B, choose another campaign and repeat before releasing A. Keep the service online for other campaigns.

The cache key is umbra:v1:NAME:VERSION with 60 s expiry. Live reads consult PostgreSQL first. A write changes the key by advancing the version. Redis failures bypass caching and add database queries. To observe a miss and a hit, read a fresh committed version twice and check the Grafana ratio and umbra_cache_total. Commit once more and read again. Never interpret a 503 as an empty campaign. Correlate X-Request-Id, X-Replica, structured logs and the original request field of journal rows.

For a real query plan run docker compose exec -T db psql -U sky -d sky < ops/history.sql in Bash. This script uses a temporary table and rolls back. The composite index permits a campaign range scan in version order but adds an index update and storage per write. Save the measured plan before making performance claims.

## Isolated restore

Use a new container with no exposed port and an empty database. Run from Bash. Keep database dumps outside the submission.

    docker compose exec -T db pg_dump -U sky -Fc sky > ../private.dump
    docker run --name umbra-restore --network none -e POSTGRES_HOST_AUTH_METHOD=trust -d postgres:17-alpine
    docker exec umbra-restore pg_isready -U postgres
    docker exec -i umbra-restore pg_restore -U postgres --no-owner -d postgres < ../private.dump

Wait for readiness. For the chosen historical campaign export the restored opening and journal with ops/restore.sql, replacing meridian with the actual name. The reviewer needs the original publication as a comparison target.

    docker exec -i umbra-restore psql -U postgres -At < ops/restore.sql > ../copy.json
    node ops/restore.js ../copy.json exports/meridian.json
    npm run replay -- exports/restored.json

## Workload and incident procedure

Warm 100 reads and measure 900 live reads plus 100 independent plan writes from 20 clients. The workload records successful read ranks, status, bytes, request IDs, timeouts, replica and journal reconciliation. Compare reports from the same seed. Targets are p95 below 500 ms and unexpected failures below 1%. The client records complete response body time.

1. Run the healthy workload from README. Capture dashboard and timestamp. Stop west with docker compose stop west in the isolated stack. Run the workload again. Leave it down for at least 30 seconds. Record first failed scrape, client errors and any unknown keys.
2. RedundancyLost fires below two scrape targets for 15 seconds. Check up, container health and gateway logs. Restart west using docker compose start west. Confirm two targets for two intervals, and both X-Replica values on repeated reads. Restart edge if a container address changed.
3. SlowConsole fires when two-minute request p95 exceeds 0.5 seconds for one minute. Check cache fallback, DB lock waits and replica load. Restore failed dependencies and verify p95 below threshold for two minutes. The histogram includes all API traffic. Use workload samples for read-only p95.
4. Retry unknown writes only with their original key, payload and version. Preserve the two raw files, timestamps, graph and relevant journal rows. The recorded run is in evidence/incident.txt. The automated drill stops west during the second batch and restarts it after capturing the alert. The manual procedure above is a longer variation.

## Promotion

Use a private GitHub repository. Protect main and the examination environment. Configure trusted separate runners labelled umbra and their respective stage, a private RELEASE_DIR containing .env, GHCR_WRITE with package write scope, authenticated read access on the runners and ENABLE_RELEASE=yes. CI gates promotion on build, checks, tests, audit and scan. Deploy the digest from the verified revision to staging before approving examination. In staging, record a known campaign, exercise a failing image, then rerun ops/release.sh with IMAGE and RELEASE set to the preceding working digest and revision. Verify /health, the authenticated rehearsal and the saved campaign. Restore a separate database backup before any incompatible rollback. No external repository, reviewed PR, registry image, deployment or rollback is claimed.

## Reproduce the local measurements

Use a fresh copy on an isolated Linux machine as a regular user. Run npm ci and npm run build with Node 24. Put PostgreSQL 17 server and client tools, Redis, NGINX, Prometheus, curl and GNU utilities on PATH. Set GRAFANA_HOME to the extracted Grafana directory for dashboard verification. Install Playwright Chromium or set UMBRA_CHROMIUM to its executable. The scripts create disposable loopback PostgreSQL instances with trust authentication. Use a single-user environment and run the scripts one at a time. Each script overwrites its own evidence files. Keep a separate copy of the original release.

    bash ops/native-drill.sh
    node ops/reconcile.js
    bash ops/storage-drill.sh

The first script records the workload, monitoring samples and restore. The second script checks the migration, locks, cache and browser journeys. The lock probe deliberately uses a shorter timeout than the service. Compare evidence/storage.json with evidence/upgrade-before.txt and evidence/upgrade-after.txt. The measured query plan is in evidence/history-plan.txt.
