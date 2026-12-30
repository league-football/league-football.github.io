import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const sql=async(q)=>await db.exec(q);
const row=async(q)=>(await db.query(q)).rows[0];
await sql(`
create role anon;create role authenticated;
create schema league_seasons;create schema league_private;create schema league_monthly;create schema league_player_v1;create schema auth;create schema cron;
create table league_seasons.season_registry(season_id text primary key,status text,start_date date,end_date date);
create table league_seasons.current_pointer(singleton boolean primary key,season_id text);
create table league_seasons.season_teams(season_id text,team_id text,name text,captain_id text,primary key(season_id,team_id));
create table league_seasons.season_roster(season_id text,player_id text,team_id text);
create table league_seasons.season_current_budget_v2(season_id text,team_id text,amount numeric,snapshot_revision bigint);
create table league_private.snapshot(id int primary key,state jsonb,revision bigint,updated_at timestamptz);
create table league_private.audit(actor uuid,revision bigint,previous_state jsonb);
create table league_seasons.season_market_history_v2(season_id text,snapshot_revision bigint,kind text,entity_id text,actor uuid not null,old_value jsonb,new_value jsonb);
create table league_monthly.month_boundary(month text primary key,starts_on date,ends_before date);
create function cron.schedule(a text,b text,c text) returns bigint language sql as $$select 1::bigint$$;
create function league_player_v1.active_uid() returns uuid language sql as $$select null::uuid$$;
create function league_seasons.core_manager() returns boolean language sql as $$select false$$;
create function auth.uid() returns uuid language sql as $$select null::uuid$$;
insert into league_monthly.month_boundary values('1405-10','2026-12-22','2027-01-21'),('1405-11','2027-01-21','2027-02-20'),('1405-12','2027-02-20','2027-03-21'),('1406-01','2027-03-21','2027-04-21');
insert into league_seasons.season_registry values('s1','active','2026-12-25',null),('old','archived','2026-10-01','2026-12-24');
insert into league_seasons.current_pointer values(true,'s1');
insert into league_seasons.season_teams values('s1','a','A','p1'),('s1','b','B','p2'),('old','c','C','p3');
insert into league_seasons.season_roster values('s1','p1','a'),('s1','p2','b');
insert into league_seasons.season_current_budget_v2 values('s1','a',5,4),('s1','b',40,4),('old','c',9,1);
insert into league_private.snapshot values(1,'{"league":{"meta":{"seasonId":"s1","seasonStatus":"active"},"teams":[{"id":"a","name":"A","captainId":"p1","budget":"۵ میلیون تومان","points":7},{"id":"b","name":"B","captainId":"p2","budget":"۴۰ میلیون تومان","points":18}],"players":[{"id":"p1","name":"A-user","team":"A"},{"id":"p2","name":"B-user","team":"B"}],"weeklyFixtures":[{"test":1}],"gameRules":["keep"]},"profiles":{},"news":[{"text":"keep"}]}',4,now());
`);
await sql(fs.readFileSync(new URL('./fixtures/monthly-budget-baseline-functions.sql',import.meta.url),'utf8'));
await sql('create trigger market_snapshot_sync before update of state on league_private.snapshot for each row execute function league_seasons.market_snapshot_sync_v2()');
const migration=fs.readFileSync(new URL('../migrations/20261230_monthly_budget_reset.sql',import.meta.url),'utf8');
console.log((await row("select md5(pg_get_functiondef('league_seasons.market_snapshot_sync_v2()'::regprocedure)) h")).h);
await sql(migration);
const apply=async(dt)=>(await row(`select league_seasons.apply_monthly_budget_reset_v1('${dt}'::timestamptz) ok`)).ok;
const snapshot=async()=>await row('select state,revision from league_private.snapshot');
const before=await snapshot();
assert.equal(await apply('2027-01-20 20:29:59+00'),false);
assert.deepEqual(await snapshot(),before);
assert.equal(await apply('2027-01-20 20:30:00+00'),true);
const after=await snapshot();
assert.equal(Number(after.revision),5);
const expected=structuredClone(before.state);
for(const t of expected.league.teams)t.budget='۲۰ میلیون تومان';
assert.deepEqual(after.state,expected);
assert.deepEqual((await db.query('select amount from league_seasons.season_current_budget_v2 order by season_id,team_id')).rows.map(x=>Number(x.amount)),[9,20,20]);
assert.equal((await row("select count(*) n from league_private.audit where actor is null")).n,1);
assert.deepEqual((await row("select prior_amounts from league_seasons.monthly_budget_reset_v1")).prior_amounts,{a:5,b:40});
assert.equal(await apply('2027-01-21 09:00:00+00'),false);
assert.deepEqual(await snapshot(),after);
// API roles cannot invoke or journal.
assert.equal((await row("select has_function_privilege('authenticated','league_seasons.apply_monthly_budget_reset_v1(timestamptz)','execute') ok")).ok,false);
assert.equal((await row("select has_table_privilege('authenticated','league_seasons.monthly_budget_reset_v1','insert') ok")).ok,false);
// Ordinary unauthenticated budget mutation stays blocked.
await assert.rejects(sql("update league_private.snapshot set state=jsonb_set(state,'{league,teams,0,budget}',to_jsonb('21 میلیون تومان'::text)),revision=revision+1 where id=1"));
assert.deepEqual(await snapshot(),after);
// A new month is journaled even if budgets already equal, without changing revision.
assert.equal(await apply('2027-02-19 20:30:00+00'),true);
assert.deepEqual(await snapshot(),after);
assert.equal((await row("select count(*) n from league_seasons.monthly_budget_reset_v1")).n,2);
// Fail closed if normalized ledger differs, and leave the month available for retry.
await sql("update league_seasons.season_current_budget_v2 set amount=19 where season_id='s1' and team_id='a'");
await assert.rejects(apply('2027-03-20 20:30:00+00'));
assert.equal((await row("select count(*) n from league_seasons.monthly_budget_reset_v1")).n,2);
assert.deepEqual(await snapshot(),after);
await sql("update league_seasons.season_current_budget_v2 set amount=20 where season_id='s1' and team_id='a'");
// A season activated in the month must preserve initial budget, not reset immediately.
await sql("update league_seasons.season_registry set start_date='2027-03-21' where season_id='s1'");
assert.equal(await apply('2027-03-20 20:30:00+00'),false);
// Archived season and mid-month activation cannot reset.
await sql("update league_seasons.season_registry set status='archived' where season_id='s1'");
assert.equal(await apply('2027-03-20 20:30:00+00'),false);
await db.close();
console.log('PASS month boundary Tehran, no Dey reset, exact 20 no carryover, synchronized normalized/snapshot amounts, preservation, audit, idempotency, unchanged 20 month journal, role denial, archived no-op');
