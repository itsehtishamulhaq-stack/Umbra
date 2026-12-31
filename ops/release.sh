#!/bin/sh
set -eu
: "${IMAGE:?digest required}" "${RELEASE:?revision required}" "${RELEASE_DIR:?private config required}"
case "$IMAGE" in *@sha256:*) ;; *) exit 1;; esac
export BASE_URL=http://127.0.0.1:8080
compose(){ docker compose --env-file "$RELEASE_DIR/.env" -p "umbra-${STAGE:-staging}" "$@"; }
compose pull east west migrate frontend
compose up -d --no-build --wait --wait-timeout 150
compose restart edge
curl --retry 10 --retry-connrefused -fsS "$BASE_URL/health" | grep -F "$RELEASE"
node --env-file="$RELEASE_DIR/.env" scripts/rehearsal.cjs
printf '%s %s\n' "$IMAGE" "$RELEASE" >> "$RELEASE_DIR/releases.log"
