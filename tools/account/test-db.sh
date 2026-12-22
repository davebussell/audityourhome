#!/bin/sh
# Runs both migrations twice on a throwaway local Postgres and checks who can see and change what.
# Usage: sh tools/account/test-db.sh   (needs Postgres 15+ server binaries)
set -e
cd "$(dirname "$0")/../.."
BIN=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=$(mktemp -d); chmod 777 "$D"
RUN=""; [ "$(id -u)" = 0 ] && RUN="runuser -u postgres --"
$RUN "$BIN/initdb" -D "$D/db" -A trust -U postgres >/dev/null
$RUN "$BIN/pg_ctl" -D "$D/db" -o "-p 54999 -k $D -c listen_addresses=''" -l "$D/log" -w start >/dev/null
trap '$RUN "$BIN/pg_ctl" -D "$D/db" -m immediate stop >/dev/null; rm -rf "$D"' EXIT
P="psql -h $D -p 54999 -U postgres -v ON_ERROR_STOP=1 -q"
$P -f tools/account/stub.sql
for i in 1 2; do for f in supabase/migrations/*.sql; do $P -f "$f" 2>&1 | grep -v NOTICE || true; done; done
$P -f tools/account/access-test.sql
