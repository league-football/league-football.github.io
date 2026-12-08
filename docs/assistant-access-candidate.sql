-- Staged migration. Do not apply until candidate approval and security QA.
begin;
create table if not exists league_ops.assistant_config(id int primary key check(id=1),enabled boolean not null default false);
insert into league_ops.assistant_config(id,enabled) values(1,false) on conflict(id) do nothing;
alter table league_ops.assistant_config enable row level security;
revoke all on league_ops.assistant_config from public,anon,authenticated;
create table if not exists league_ops.assistant_quota(uid uuid not null, day date not null, n int not null check(n between 1 and 20),primary key(uid,day));
alter table league_ops.assistant_quota enable row level security;
revoke all on league_ops.assistant_quota from public,anon,authenticated;
create table if not exists league_ops.assistant_phrase_catalog(phrase text primary key, label text not null, expected_intent text not null);
insert into league_ops.assistant_phrase_catalog(phrase,label,expected_intent) values
('g1','آقای گل کیه','goals'),
('g2','گلای این هفته چیه','goals'),
('g3','کی بیشتر گل زده','goals'),
('a1','پاس گل کی بیشتره','assists'),
('a2','پاسور برتر کیه','assists'),
('p1','کی صدر جدوله','points'),
('p2','وضعیت جدول چطوره','points'),
('b1','کی پول بیشتری داره','budgets'),
('b2','بودجه ها چقدره','budgets'),
('m1','بازی ها چی شدن','matches'),
('m2','نتیجه ها چطوره','matches'),
('s1','چند تا بازی کردیم','statistics'),
('r1','مقررات چیه','rules'),
('d1','قرعه چی شد','draw'),
('n1','چه خبر از لیگ','news'),
('f1','چجوری داور بشم','referee'),
('c1','با کی ارتباط بگیرم','support')
on conflict(phrase) do nothing;
create table if not exists league_ops.assistant_phrase_review(phrase text not null references league_ops.assistant_phrase_catalog, intent text not null, status text not null default 'pending' check(status in ('pending','approved','rejected')), primary key(phrase,intent));
alter table league_ops.assistant_phrase_catalog enable row level security;
alter table league_ops.assistant_phrase_review enable row level security;
revoke all on league_ops.assistant_phrase_catalog,league_ops.assistant_phrase_review from public,anon,authenticated;
create or replace function league_ops.assistant_snapshot()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_ops as $$
declare a record; s jsonb; l jsonb; rev bigint; pid text; team text; public_players boolean; players jsonb; profiles jsonb; fixtures jsonb;
begin
 select * into a from league_ops.role_info();
 if a.uid is null or a.uid is distinct from league_player_v1.active_uid() then raise exception 'authentication required' using errcode='42501';end if;
 select b.player_id into pid from league_player_v1.bindings b where b.uid=a.uid;
 select state,revision into s,rev from league_private.snapshot where id=1;
 if s is null then raise exception 'snapshot unavailable';end if;
 l:=s->'league';
 if pid is not null then
  select coalesce(s->'profiles'->pid->>'team',p->>'team') into team from jsonb_array_elements(league_ops.arr(l->'players')) p where p->>'id'=pid limit 1;
  if not found then pid:=null;end if;
 end if;
 if not coalesce(a.admin,false) and a.captain_team is null and pid is null then raise exception 'league role required' using errcode='42501';end if;
 public_players:=coalesce(s->>'publishPlayers','false')='true';
 select coalesce(jsonb_agg(jsonb_build_object('id',p->'id','name',p->'name','team',p->'team','position',p->'position','secondPosition',p->'secondPosition','goals',p->'goals','price',p->'price','cups',p->'cups')),'[]') into players from jsonb_array_elements(league_ops.arr(l->'players')) p where public_players;
 select coalesce(jsonb_object_agg(k,jsonb_build_object('name',v->'name','team',v->'team','position',v->'position','secondPosition',v->'secondPosition','goals',v->'goals','price',v->'price','cups',v->'cups')),'{}') into profiles from jsonb_each(case when jsonb_typeof(s->'profiles')='object' then s->'profiles' else '{}' end) t(k,v) where public_players and exists(select 1 from jsonb_array_elements(players) p where p->>'id'=k);
 select coalesce(jsonb_agg(jsonb_build_object('id',m->'id','date',m->'date','slot',m->'slot','type',m->'type','home',m->'home','away',m->'away','status',m->'status','homeScore',m->'homeScore','awayScore',m->'awayScore','scorers',case when public_players then coalesce((select jsonb_agg(jsonb_build_object('playerId',g->'playerId','side',g->'side')) from jsonb_array_elements(league_ops.arr(m->'scorers')) g),'[]') else '[]'::jsonb end)),'[]') into fixtures from jsonb_array_elements(league_ops.arr(l->'weeklyFixtures')) m;
 return jsonb_build_object('authorized',true,'learning_reviewer',coalesce(a.admin,false),'approved_phrases',coalesce((select jsonb_object_agg(r.phrase,r.intent) from league_ops.assistant_phrase_review r where r.status='approved'),'{}'::jsonb),'ai_enabled',coalesce((select enabled from league_ops.assistant_config where id=1),false),'team',coalesce(a.captain_team,team),'revision',rev,'state',jsonb_build_object('profiles',profiles,'league',jsonb_build_object(
 'players',players,'teams',coalesce((select jsonb_agg(jsonb_build_object('name',t->'name','points',t->'points','budget',t->'budget','cups',t->'cups','captain',case when public_players then t->'captain' else null end)) from jsonb_array_elements(league_ops.arr(l->'teams')) t),'[]'),
 'weeklyFixtures',fixtures,'meta',jsonb_build_object('championTarget',l#>'{meta,championTarget}'),'gameRules',league_ops.arr(l->'gameRules'),'transferRules',league_ops.arr(l->'transferRules')),
 'news',coalesce((select jsonb_agg(jsonb_build_object('title',n->'title','date',n->'date')) from jsonb_array_elements(league_ops.arr(s->'news')) n),'[]'),
 'draws',coalesce((select jsonb_agg(jsonb_build_object('title',n->'title','date',n->'date','text',n->'text')) from jsonb_array_elements(league_ops.arr(s->'draws')) n),'[]')));
end $$;
revoke all on function league_ops.assistant_snapshot() from public,anon,authenticated;
grant execute on function league_ops.assistant_snapshot() to authenticated;
create or replace function public.league_assistant_snapshot_v1() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_ops.assistant_snapshot() $$;
revoke all on function public.league_assistant_snapshot_v1() from public,anon,authenticated;
grant execute on function public.league_assistant_snapshot_v1() to authenticated;

create or replace function league_ops.assistant_reserve()
returns boolean language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare caller uuid:=league_player_v1.active_uid(); s jsonb; used int;
begin
 s:=league_ops.assistant_snapshot();
 if caller is null or not coalesce((s->>'ai_enabled')::boolean,false) then return false;end if;
 delete from league_ops.assistant_quota q where q.day<(now() at time zone 'UTC')::date-7;
 insert into league_ops.assistant_quota as q(uid,day,n) values(caller,(now() at time zone 'UTC')::date,1)
 on conflict (uid,day) do update set n=q.n+1 where q.n<20 returning n into used;
 return used is not null;
end $$;
revoke all on function league_ops.assistant_reserve() from public,anon,authenticated;
grant execute on function league_ops.assistant_reserve() to authenticated;
create or replace function public.league_assistant_reserve_v1() returns boolean language sql security invoker set search_path=pg_catalog as $$ select league_ops.assistant_reserve() $$;
revoke all on function public.league_assistant_reserve_v1() from public,anon,authenticated;
grant execute on function public.league_assistant_reserve_v1() to authenticated;

create or replace function league_ops.assistant_learning(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare a record; phrase_key text; target_intent text; expected text; outcome text;
begin
 perform league_ops.assistant_snapshot();
 select * into a from league_ops.role_info();
 if jsonb_typeof(args)<>'object' or pg_column_size(args)>512 then raise exception 'invalid request';end if;
 if op='list' then
  if not coalesce(a.admin,false) then raise exception 'manager required' using errcode='42501';end if;
  return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('phrase',r.phrase,'intent',r.intent) order by r.phrase) from league_ops.assistant_phrase_review r where r.status='pending'),'[]'));
 end if;
 if op not in ('suggest','approve','reject') then raise exception 'invalid operation';end if;
 phrase_key:=args->>'phrase';target_intent:=args->>'intent';
 select c.expected_intent into expected from league_ops.assistant_phrase_catalog c where c.phrase=phrase_key;
 if not found or target_intent is distinct from expected then raise exception 'unsupported phrase or intent';end if;
 if op='suggest' then
  insert into league_ops.assistant_phrase_review(phrase,intent) values(phrase_key,target_intent) on conflict do nothing;
  select r.status into outcome from league_ops.assistant_phrase_review r where r.phrase=phrase_key and r.intent=target_intent;
  return jsonb_build_object('status',outcome);
 end if;
 if not coalesce(a.admin,false) then raise exception 'manager required' using errcode='42501';end if;
 update league_ops.assistant_phrase_review r set status=case when op='approve' then 'approved' else 'rejected' end where r.phrase=phrase_key and r.intent=target_intent and r.status='pending' returning r.status into outcome;
 if not found then raise exception 'no pending correction';end if;
 return jsonb_build_object('status',outcome);
end $$;
revoke all on function league_ops.assistant_learning(text,jsonb) from public,anon,authenticated;
grant execute on function league_ops.assistant_learning(text,jsonb) to authenticated;
create or replace function public.league_assistant_learning_v1(op text,args jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_ops.assistant_learning(op,args) $$;
revoke all on function public.league_assistant_learning_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_assistant_learning_v1(text,jsonb) to authenticated;
commit;