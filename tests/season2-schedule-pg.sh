#!/usr/bin/env bash
set -euo pipefail
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGPASSWORD=synthetic-local-only
psql -d postgres -v ON_ERROR_STOP=1 -c 'create database league_synthetic'
psql -d league_synthetic -v ON_ERROR_STOP=1 -f tests/season2-schedule-pg-fixture.sql
psql -d league_synthetic -v ON_ERROR_STOP=1 -f docs/season2-schedule-guard.sql
psql -d league_synthetic -v ON_ERROR_STOP=1 -f tests/season2-schedule-pg.cases.sql
# Separate clients use the same expected revision; exactly one may commit.
set +e
psql -d league_synthetic -v ON_ERROR_STOP=1 -c "select league_private.synthetic_save(league_private.synthetic_state(5),1)" > /tmp/league-manager-a.log 2>&1 &
a=$!
psql -d league_synthetic -v ON_ERROR_STOP=1 -c "select league_private.synthetic_save(league_private.synthetic_state(6),1)" > /tmp/league-manager-b.log 2>&1 &
b=$!
wait "$a"; ra=$?
wait "$b"; rb=$?
set -e
if ! { [ "$ra" = 0 ] && [ "$rb" != 0 ]; } && ! { [ "$rb" = 0 ] && [ "$ra" != 0 ]; }; then cat /tmp/league-manager-{a,b}.log; exit 1;fi
grep -q 'revision conflict' /tmp/league-manager-{a,b}.log
test "$(psql -d league_synthetic -Atc 'select revision from league_private.snapshot')" = 2
test "$(psql -d league_synthetic -Atc 'select count(*) from league_private.audit')" = 2
echo 'PASS two separate synthetic clients: exactly one commit at revision 1'
# Restore a synthetic backup in a different database, never export production.
# Use the database container's own matching major-version clients.
: "${PG_CONTAINER:?Missing ephemeral PostgreSQL container ID}"
docker exec "$PG_CONTAINER" pg_dump -U postgres -Fc -d league_synthetic > /tmp/league-synthetic.dump
psql -d postgres -v ON_ERROR_STOP=1 -c 'create database league_restored'
docker exec -i "$PG_CONTAINER" pg_restore -U postgres --exit-on-error -d league_restored < /tmp/league-synthetic.dump
for db in league_synthetic league_restored;do
 psql -d "$db" -Atc 'select id,revision,md5(state::text) from league_private.snapshot;select revision,md5(previous_state::text) from league_private.audit order by revision' > "/tmp/$db.txt"
done
diff -u /tmp/league_synthetic.txt /tmp/league_restored.txt
test "$(psql -d league_restored -Atc "select count(*) from pg_trigger where tgname='league_schedule_guard_v2'")" = 1
rm -f /tmp/league-synthetic.dump
echo 'PASS isolated synthetic backup restore; production backup remains unverified'
