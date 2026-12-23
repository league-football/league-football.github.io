// Native fixture for the local-only PostgREST HTTP JWT authorization job.
// Uses existing synthetic fixture plus actual staged migration definitions.
// Native fixtures; optional disposable GoTrue identity mode, never hosted production certification.
import fs from 'node:fs';import {execFileSync} from 'node:child_process';
const actual=process.env.SEASON2_HTTP_GOTRUE==='disposable';
const identities=actual?JSON.parse(fs.readFileSync('/tmp/season2-gotrue-identities.json','utf8')):null;
const isUuid=s=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
if(actual&&(!Array.isArray(identities)||identities.length!==6||!identities.every(x=>isUuid(x.uid)&&isUuid(x.sid))))throw Error('Invalid local Auth fixture identities');
const uid=i=>identities?identities[i-1].uid:'00000000-0000-0000-0000-00000000000'+i;
const read=f=>{let s=fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').replace(/^\\set .*$/mg,'');
 if(actual&&f==='tests/referee-fixture.sql'){
  s=s.replace(/^create role (?:anon|authenticated) nologin;$/mg,'').replace(/^create schema auth;$/m,'')
   .replace(/^create table auth\.(?:users|sessions)\([^\n]*;$/mg,'')
   .replace(/^insert into auth\.users[^;]+;$/m,'').replace(/^insert into auth\.sessions[^;]+;$/m,'')
   .replace(/create function auth\.(jwt|uid)\(/g,'create or replace function auth.$1(');
  for(let i=1;i<=6;i++)s=s.replaceAll('00000000-0000-0000-0000-00000000000'+i,uid(i));
 }
 return s;
};
if(process.env.PGHOST!=='127.0.0.1'||process.env.PGDATABASE!=='postgres'||process.env.PGPASSWORD!=='synthetic-local-only'||process.env.SEASON2_HTTP_TEST_DB!=='disposable')throw Error('Explicit disposable local test database required');
const db={exec:sql=>execFileSync('psql',['-X','-v','ON_ERROR_STOP=1','-q'],{input:sql,stdio:['pipe','inherit','inherit']})};
 await db.exec(read('tests/referee-fixture.sql'));
 await db.exec(read('docs/player-accounts-v1-gated.sql').replace('create schema league_player_v1;','').replace(/^create table league_player_v1.bindings\(.*$/m,'').replace('create function league_player_v1.active_uid()','create or replace function league_player_v1.active_uid()'));
 await db.exec(`
 create schema league_contracts;create table league_contracts.seasons(season_id text primary key,planned_end date,closed_at date);
 create table league_contracts.contracts(id uuid primary key default gen_random_uuid(),season_id text, player_id text,team text,duration text,status text,release_clause int,start_date date,end_date date);
 create table league_contracts.offers(id uuid primary key default gen_random_uuid(),season_id text,player_id text,team text,status text);
 create schema league_seasons;create table league_seasons.archives(season_id text primary key,title text,archived_at timestamptz not null default now(),payload jsonb default '{}',source_revision bigint default 0,actor uuid);
 create table league_seasons.drafts(season_id text primary key);create table league_seasons.draft_config(season_id text primary key);
 create table league_market.requests(status text);create table league_player_v1.pending_signup(uid uuid,player_id text);
 alter table league_private.snapshot add column updated_at timestamptz default now();
 create function league_seasons.is_admin() returns boolean language sql stable security definer set search_path=pg_catalog as \$\$ select exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.raw_app_meta_data->>'league_admin'='true') and coalesce(auth.jwt()->'app_metadata'->>'league_admin','false')='true' \$\$;
 update league_private.snapshot set state=jsonb_set(jsonb_set(state,'{league,teams}','[{"name":"A","budget":10},{"name":"B"},{"name":"C"},{"name":"D"},{"name":"E"},{"name":"F"}]'),'{league,meta}','{"seasonId":"legacy","seasonStatus":"active"}');
 update auth.users set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)||'{"league_admin":true}'::jsonb where id='${uid(5)}';
 `);
 for(const f of ['migrations/003-private-operations.sql','docs/referee-applications-preview.sql','migrations/20261219_referee_recruitment_deadline.sql','migrations/20261221_account_management.sql','migrations/007-season2-account-proposal.sql','migrations/20261223_season2_core_proposal.sql','migrations/20261223_season2_matchops_proposal.sql','migrations/20261223_season2_zmatch_roster_proposal.sql','migrations/20261223_season2_zzaccount_normalized_proposal.sql','calls.sql','migrations/20261222_referee_recruitment_public_status.sql','migrations/20261222_news_pins.sql','migrations/20261224_season2_news_pin_revision_proposal.sql'])await db.exec(read(f));
 await db.exec(`
 insert into league_ops.referee_applications(user_id,player_id,applicant_name,status) values('${uid(4)}','p4','Synthetic Referee','approved');
 insert into league_ops.referees(user_id,label,active) values('${uid(4)}','Synthetic Referee',true);
 insert into league_ops.referee_appeals(owner,player_id,fixture_id,team,fixture_label,category,body) values('${uid(2)}','p2','legacy-preserved','B','Legacy fixture','card','Private legacy appeal');
 `);
 await db.exec(`reset role;
 insert into league_seasons.season_registry(season_id,title,status,start_date,rules,actor) values('s2','Normalized','active',current_date-15,'{}','${uid(1)}');
 insert into league_seasons.season_teams(season_id,team_id,name,captain_id,initial_budget,initial_points) values('s2','tt-a','A','p3',10,0),('s2','tt-b','B','p2',20,0),('s2','tt-c','C','p4',30,0),('s2','tt-d','D',null,40,0),('s2','tt-e','E',null,50,0),('s2','tt-f','F',null,60,0);
 insert into league_seasons.season_roster values('s2','p3','tt-a'),('s2','p2','tt-b'),('s2','p4','tt-c');
 update league_private.snapshot set state=jsonb_set(state,'{league,meta}','{"seasonId":"s2","seasonStatus":"active"}');
 insert into league_seasons.current_pointer values(true,'s2');
 insert into league_seasons.match_v2(season_id,fixture_id,home_team_id,away_team_id,match_date,slot,competition,status,home_score,away_score,referee_uid,home_roster,away_roster,revision,updated_by) values
 ('s2','m1','tt-a','tt-b',current_date-3,2,'league','approved',1,0,'${uid(4)}','["p3"]','["p2"]',5,'${uid(1)}'),
 ('s2','m2','tt-a','tt-b',current_date-2,2,'league','approved',0,1,'${uid(4)}','["p3"]','[]',2,'${uid(1)}'),
 ('s2','m3','tt-a','tt-b',current_date+1,2,'league','scheduled',null,null,'${uid(4)}','[]','[]',1,'${uid(1)}'),
 ('s2','hidden','tt-d','tt-e',current_date+2,2,'league','scheduled',null,null,null,'[]','[]',0,'${uid(1)}');
 `);

 await db.exec(`create role authenticator noinherit login password 'synthetic-http-only';grant anon,authenticated to authenticator;
 grant usage on schema public,league_seasons to anon,authenticated;
 update auth.sessions set not_after=now()-interval '1 minute' where user_id='${uid(6)}';
 ${actual?'':`insert into auth.sessions(id,user_id,not_after) values('10000000-0000-0000-0000-000000000099','${uid(1)}',now()-interval '1 minute');`}
 update league_seasons.season_teams set captain_id=null where season_id='s2' and team_id='tt-b';
 update league_seasons.season_registry set rules='{"approved":true,"allowedSlots":[2,3,4,5],"allowedWeekdays":[0,1,2,3,4,5,6],"excludedDates":[],"win":3,"draw":1,"loss":0}' where season_id='s2';`);
 console.log('Prepared disposable native PostgreSQL HTTP authorization fixture');
