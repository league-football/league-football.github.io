#!/usr/bin/env bash
set -euo pipefail
# CI PostgreSQL container ONLY; no production URL or credentials are accepted here.
[[ "$PGHOST" == '127.0.0.1' && "$PGDATABASE" == 'postgres' ]] || { echo 'Disposable database required'; exit 2; }
psql -v ON_ERROR_STOP=1 -f tests/season2-core-pg-fixture.sql
psql -v ON_ERROR_STOP=1 -f migrations/20261223_season2_core_proposal.sql
psql -v ON_ERROR_STOP=1 <<'SQL'
select set_config('app.uid','00000000-0000-0000-0000-000000000001',false);select set_config('app.admin','true',false);select set_config('app.session','active',false);
set role authenticated;
select public.league_season_core_action('create','{"id":"race","title":"Synthetic draft","startDate":"2026-12-27","requestKey":"11111111-0000-0000-0000-000000000001","teams":[],"rules":{}}');
reset role;
SQL
set +e
psql -v ON_ERROR_STOP=1 -c "select set_config('app.uid','00000000-0000-0000-0000-000000000001',false);select set_config('app.admin','true',false);select set_config('app.session','active',false);set role authenticated;select public.league_season_core_action('update','{\"id\":\"race\",\"title\":\"Manager A\",\"expectedRevision\":0,\"requestKey\":\"11111111-0000-0000-0000-000000000002\"}')" >/tmp/season2-core-a.log 2>&1 & p1=$!
psql -v ON_ERROR_STOP=1 -c "select set_config('app.uid','00000000-0000-0000-0000-000000000002',false);select set_config('app.admin','true',false);select set_config('app.session','active',false);set role authenticated;select public.league_season_core_action('update','{\"id\":\"race\",\"title\":\"Manager B\",\"expectedRevision\":0,\"requestKey\":\"11111111-0000-0000-0000-000000000003\"}')" >/tmp/season2-core-b.log 2>&1 & p2=$!
wait "$p1"; a=$?; wait "$p2"; b=$?;set -e
if ! { [ "$a" = 0 ] && [ "$b" != 0 ]; } && ! { [ "$b" = 0 ] && [ "$a" != 0 ]; }; then cat /tmp/season2-core-{a,b}.log;exit 1;fi
grep -q 'Season revision conflict' /tmp/season2-core-{a,b}.log
[[ "$(psql -Atc "select revision from league_seasons.season_registry where season_id='race'")" == 1 ]]
[[ "$(psql -Atc "select count(*) from league_seasons.season_events where season_id='race'")" == 2 ]]
echo 'PASS actual PostgreSQL two independent manager sessions: one successful revision, one conflict, no duplicate write'
