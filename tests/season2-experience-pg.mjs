import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PGLITE_PATH||'@electric-sql/pglite');
const db=new PGlite(), u1='00000000-0000-0000-0000-000000000001', u2='00000000-0000-0000-0000-000000000002', manager='00000000-0000-0000-0000-000000000003', rm='00000000-0000-0000-0000-000000000004';
await db.exec(`
create role anon;create role authenticated;
create schema auth;create table auth.users(id uuid primary key);insert into auth.users values ('${u1}'),('${u2}'),('${manager}'),('${rm}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
create schema league_player_v1;create table league_player_v1.bindings(uid uuid,player_id text);insert into league_player_v1.bindings values ('${u1}','p1'),('${u2}','p2');
create table league_player_v1.account_restrictions(uid uuid);insert into league_player_v1.account_restrictions values ('${rm}');
create function league_player_v1.active_uid() returns uuid language sql stable security definer as $$select id from auth.users where id=auth.uid() and id not in (select uid from league_player_v1.account_restrictions)$$;
create schema league_seasons;create function league_seasons.is_admin() returns boolean language sql stable security definer as $$ select auth.uid()='${manager}'::uuid $$;
create table public.test_season(status text);insert into public.test_season values ('active');
create function public.league_season_core_view(id_arg text) returns jsonb language sql stable security definer as $$ select jsonb_build_object('id','s2','status',status,'current',true) from public.test_season $$;
create schema league_private;create table league_private.snapshot(id int,state jsonb);insert into league_private.snapshot values (1,'{"league":{"meta":{"seasonId":"s2"},"teams":[{"name":"a"},{"name":"b"}]}}');
create schema league_insights;create table league_insights.notices(id bigint primary key,home text,away text);insert into league_insights.notices values (1,'a','b'),(2,'b','b'),(3,null,null);
create schema league_ops;create function league_ops.player_team(s jsonb,pid text) returns text language sql immutable as $$ select case when pid='p1' then 'a' when pid='p2' then 'b' end $$;
create table league_ops.referee_appeals(id uuid,owner uuid,player_id text,status text,updated_at timestamptz,body text,decision text);
insert into league_ops.referee_appeals values ('10000000-0000-0000-0000-000000000001','${u1}','p1','approved',now(),'SECRET BODY','SECRET DECISION'),('10000000-0000-0000-0000-000000000002','${u2}','p2','pending',now(),'OTHER SECRET','');
create schema league_review;create table league_review.requests(id uuid,actor uuid,status text,updated_at timestamptz,body text);
insert into league_review.requests values ('20000000-0000-0000-0000-000000000001','${u1}','rejected',now(),'SECRET'),('20000000-0000-0000-0000-000000000002','${u2}','registered',now(),'OTHER SECRET');
create schema league_contracts;create table league_contracts.seasons(season_id text,closed_at date);insert into league_contracts.seasons values ('s2',null),('past',current_date);
create table league_contracts.contracts(id uuid,season_id text,player_id text,team text,status text,end_date date,created_at timestamptz);
insert into league_contracts.contracts values ('30000000-0000-0000-0000-000000000001','s2','p1','a','signed',(now() at time zone 'Asia/Tehran')::date+2,now()),('30000000-0000-0000-0000-000000000002','s2','p2','b','signed',(now() at time zone 'Asia/Tehran')::date+1,now()),('30000000-0000-0000-0000-000000000003','past','p1','a','signed',(now() at time zone 'Asia/Tehran')::date+1,now());
`);
await db.exec(await fs.readFile(new URL('../migrations/006-season2-experience-notices-proposal.sql',import.meta.url),'utf8'));
async function session(id,role='authenticated'){await db.exec('reset role');await db.query("select set_config('app.uid',$1,false)",[id]);await db.exec('set role '+role)}
async function action(op='view',args={}){return (await db.query("select public.league_experience_notice_v1($1,$2::jsonb) result",[op,JSON.stringify(args)])).rows[0].result}
let c=0;function eq(a,b){assert.deepEqual(a,b);c++}
await session('', 'anon');await assert.rejects(action(),/permission denied/);c++;
await session(u1);let f=await action();eq(f.items.map(x=>x.kind).sort(),['appeal','review']);eq(f.settings.contractDays,0);eq(JSON.stringify(f).includes('SECRET'),false);
const own=f.items[0].id;await action('ack',{id:own});f=await action('ack',{id:own});eq(f.items.find(x=>x.id===own).read,true);
await action('settings',{enabled:true,review:true,contractDays:3});f=await action();eq(f.items.map(x=>x.kind).sort(),['appeal','contract','review']);const contract=f.items.find(x=>x.kind==='contract').id;
await session(u2);eq((await action()).items,[]);await assert.rejects(action('ack',{id:own}),/event not available/);c++;await action('settings',{enabled:true,review:true,contractDays:1});eq((await action()).items.length,1);eq((await action()).items.some(x=>x.id===contract),false);
await session(u1);await action('public_settings',{mode:'favorite',favorite:'a'});eq((await action()).settings.publicMode,'favorite');eq((await action()).settings.favorite,'a');await action('ack_public');eq((await action()).settings.publicReadIds.sort(),[1,3]);await session(u2);eq((await action()).settings.publicReadIds,[]);await action('public_settings',{mode:'off'});await action('ack_public');eq((await action()).settings.publicReadIds,[]);await assert.rejects(action('public_settings',{favorite:'not-a-team'}),/team unavailable/);c++;await session(manager);eq((await action()).items.map(x=>x.kind).sort(),['manager_appeal','manager_review']);eq(JSON.stringify(await action()).includes('SECRET'),false);
await session(rm);await assert.rejects(action(),/authentication required/);c++;
await session(u1);eq((await action()).items.find(x=>x.id===own).read,true);await action('settings',{enabled:false,review:true,contractDays:3});eq((await action()).items,[]);await assert.rejects(action('settings',{enabled:true,review:true,contractDays:5}),/invalid settings/);c++;await assert.rejects(db.query('select * from league_experience.seen'),/permission denied/);c++;
await action('settings',{enabled:true,review:true,contractDays:3});await db.exec('reset role;update public.test_season set status=\'closed\'');await session(u1);eq((await action()).items.some(x=>x.kind==='contract'),false);
await db.close();console.log('PASS disposable PostgreSQL account notice scoping, denied roles, settings and ACK',c,'assertions')
