-- Additive normalized-season accounts/appeals proposal. After core, matchops and 007 account proposal.
-- No data migration of legacy appeals. New fixture identity is normalized and globally unique.
begin;
create table if not exists league_seasons.match_appeal_v2(
 id uuid primary key default gen_random_uuid(),
 season_id text not null, fixture_id text not null,
 owner_uid uuid not null, player_id text not null, request_key uuid not null,
 category text not null check(category in ('result','card','referee')),
 body text not null check(char_length(body) between 5 and 500),
 status text not null default 'pending' check(status in ('pending','reviewing','approved','rejected')),
 revision bigint not null default 0 check(revision>=0),
 filed_match_revision bigint not null check(filed_match_revision>=0),
 referee_response text check(char_length(referee_response)<=500),
 decision text check(char_length(decision)<=500),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 foreign key(season_id,fixture_id) references league_seasons.match_v2(season_id,fixture_id),
 unique(owner_uid,request_key),unique(season_id,fixture_id,owner_uid)
);
create table if not exists league_seasons.match_appeal_event_v2(
 appeal_id uuid not null references league_seasons.match_appeal_v2(id),
 revision bigint not null, actor uuid not null,
 action text not null check(action in ('submit','reply','changes_requested','approved','rejected')),
 status text not null, note text, occurred_at timestamptz not null default now(),
 primary key(appeal_id,revision)
);
alter table league_seasons.match_appeal_v2 enable row level security;
alter table league_seasons.match_appeal_event_v2 enable row level security;
revoke all on league_seasons.match_appeal_v2,league_seasons.match_appeal_event_v2 from public,anon,authenticated;
create or replace function league_seasons.normalized_appeals_open(sid text)
returns boolean language sql stable set search_path=pg_catalog as $$
 select exists(select 1 from league_seasons.match_appeal_v2 q where q.season_id=sid and q.status in ('pending','reviewing'))
$$;
-- Legacy summary keeps historical contract/appeal behavior. The replacement below
-- preserves its public signature and selects normalized match identity only when the pointer exists.
alter function public.league_season2_account_view_v1(text) set schema league_season2_accounts;
alter function league_season2_accounts.league_season2_account_view_v1(text) rename to legacy_account_view;
revoke all on function league_season2_accounts.legacy_account_view(text) from public,anon,authenticated;
create or replace function league_seasons.account_appeals_v2(p_role text,p_uid uuid,p_pid text,p_sid text)
returns jsonb language sql stable set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(x.item order by x.updated_at desc),'[]') from (
 select q.updated_at,jsonb_build_object(
   'id',q.id,'season_id',q.season_id,'fixture_id',q.fixture_id,'label',h.name||' — '||a.name,
   'category',q.category,'body',case when p_role in ('player','admin') then q.body end,
   'status',q.status,'revision',q.revision,'filed_match_revision',q.filed_match_revision,'current_match_revision',m.revision,
   'created_at',q.created_at,'updated_at',q.updated_at,
   'referee_response',q.referee_response,'decision',case when p_role in ('player','admin') then q.decision end,
   'can_reply',p_role='referee' and q.season_id=p_sid and r.status in ('active','paused') and q.status in ('pending','reviewing') and q.owner_uid<>p_uid,
   'can_decide',p_role='admin' and q.season_id=p_sid and r.status in ('active','paused') and q.status in ('pending','reviewing') and q.owner_uid<>p_uid and m.referee_uid is distinct from p_uid,
   'history',case when p_role in ('player','admin') then
     (select coalesce(jsonb_agg(jsonb_build_object('revision',e.revision,'action',e.action,'status',e.status,'note',e.note,'at',e.occurred_at) order by e.revision),'[]') from league_seasons.match_appeal_event_v2 e where e.appeal_id=q.id)
     else '[]'::jsonb end
 ) item
 from league_seasons.match_appeal_v2 q
 join league_seasons.match_v2 m on m.season_id=q.season_id and m.fixture_id=q.fixture_id
 join league_seasons.season_registry r on r.season_id=q.season_id
 join league_seasons.season_teams h on h.season_id=q.season_id and h.team_id=m.home_team_id
 join league_seasons.season_teams a on a.season_id=q.season_id and a.team_id=m.away_team_id
 where (p_role='player' and q.owner_uid=p_uid and q.player_id=p_pid)
 or (p_role='admin')
 or (p_role='referee' and q.season_id=p_sid and m.referee_uid=p_uid and league_seasons.match_referee_v2(q.season_id,p_uid,m.home_team_id,m.away_team_id))
 order by q.updated_at desc limit 200
 ) x
$$;
revoke all on function league_seasons.account_appeals_v2(text,uuid,text,text),league_seasons.normalized_appeals_open(text) from public,anon,authenticated;
create or replace function public.league_season2_account_view_v1(role_arg text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid();sid text;st text;pid text;tid text;tname text;
 snap jsonb; base jsonb; fs jsonb:='[]'; choices jsonb:='[]'; reports jsonb:='[]'; appeals jsonb:='[]';
 counts jsonb:='{}'; my_ref boolean:=false;mgr boolean:=false;team_info jsonb; current_budget numeric; official_points bigint;
begin
 if who is null or who is distinct from auth.uid() then raise exception 'active authenticated session required' using errcode='42501';end if;
 select p.season_id,r.status into sid,st from league_seasons.current_pointer p join league_seasons.season_registry r on r.season_id=p.season_id where p.singleton;
 if not found then return league_season2_accounts.legacy_account_view(role_arg);end if;
 if st not in ('active','paused','closed','archived') then raise exception 'normalized current season unavailable';end if;
 select state into snap from league_private.snapshot where id=1;
 if snap#>>'{league,meta,seasonId}' is distinct from sid then raise exception 'normalized season snapshot out of sync' using errcode='PT409';end if;
 mgr:=league_seasons.core_manager();
 select b.player_id into pid from league_player_v1.bindings b where b.uid=who;
 select t.team_id,t.name into tid,tname from league_seasons.season_roster r join league_seasons.season_teams t on t.season_id=r.season_id and t.team_id=r.team_id where r.season_id=sid and r.player_id=pid;
 if role_arg='player' then
  if pid is null then raise exception 'linked player required' using errcode='42501';end if;
  base:=league_season2_accounts.legacy_account_view(role_arg);
  -- Preserve all historical legacy appeals separately; normalised appeal eligibility is authoritative.
  select coalesce(jsonb_agg(jsonb_build_object('id',m.fixture_id,'season_id',m.season_id,'date',m.match_date,'home',h.name,'away',a.name,'revision',m.revision) order by m.match_date desc,m.slot),'[]') into choices
  from league_seasons.match_v2 m join league_seasons.season_teams h on h.season_id=m.season_id and h.team_id=m.home_team_id join league_seasons.season_teams a on a.season_id=m.season_id and a.team_id=m.away_team_id
  where m.season_id=sid and st in ('active','paused') and m.status='approved' and (m.home_roster||m.away_roster) @> jsonb_build_array(pid)
   and not exists(select 1 from league_seasons.match_appeal_v2 q where q.season_id=sid and q.fixture_id=m.fixture_id and q.owner_uid=who);
  appeals:=league_seasons.account_appeals_v2(role_arg,who,pid,sid);
 elsif role_arg='captain' then
  if pid is null or not exists(select 1 from league_seasons.season_teams t where t.season_id=sid and t.team_id=tid and t.captain_id=pid) then raise exception 'current stable captain required' using errcode='42501';end if;
  -- Legacy contract authority still depends on synchronized captain mapping, so omit it rather than guess.
  if exists(select 1 from league_market.captain_accounts c where c.user_id=who and c.team=tname) then base:=league_season2_accounts.legacy_account_view(role_arg);
  else base:=jsonb_build_object('role',role_arg,'contracts','[]'::jsonb,'counts','{}'::jsonb);end if;
  if to_regclass('league_seasons.season_current_budget_v2') is not null then
   execute 'select amount from league_seasons.season_current_budget_v2 where season_id=$1 and team_id=$2' into current_budget using sid,tid;
  end if;
  begin
   select (x->>'points')::bigint into official_points from jsonb_array_elements(public.league_match_v2_standings(sid)) x where x->>'teamId'=tid;
  exception when sqlstate '22023' then official_points:=null;end;
  select jsonb_build_object('budget',coalesce(current_budget,t.initial_budget),'budget_basis',case when current_budget is null then 'initial' when st in ('closed','archived') then 'final' else 'current' end,'initial_budget',t.initial_budget,'points',coalesce(official_points,t.initial_points),'points_basis',case when official_points is null then 'initial' else 'official' end,'initial_points',t.initial_points) into team_info
   from league_seasons.season_teams t where t.season_id=sid and t.team_id=tid;
 elsif role_arg='referee' then
  my_ref:=exists(select 1 from league_ops.referees ref where ref.user_id=who and ref.active);
  if pid is null and not mgr and not my_ref then raise exception 'referee or eligible account required' using errcode='42501';end if;
  base:=league_season2_accounts.legacy_account_view(role_arg);
  if my_ref then
   select coalesce(jsonb_agg(jsonb_build_object('id',rr.fixture_id||':'||rr.report_revision,'fixture_id',rr.fixture_id,'status',rr.status,'updated_at',rr.updated_at,'decision',rr.reason) order by rr.updated_at desc),'[]') into reports
   from league_seasons.match_v2 m join lateral (select v.* from league_seasons.match_report_v2 v where v.season_id=m.season_id and v.fixture_id=m.fixture_id and v.referee_uid=who order by report_revision desc limit 1) rr on true
   where m.season_id=sid and m.referee_uid=who and league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id);
   appeals:=league_seasons.account_appeals_v2(role_arg,who,pid,sid);
  end if;
 elsif role_arg='admin' then
  if not mgr then raise exception 'verified manager required' using errcode='42501';end if;
  base:=league_season2_accounts.legacy_account_view(role_arg);
  counts:=coalesce(base->'counts','{}')||jsonb_build_object(
   'reports',(select count(*) from league_seasons.match_v2 m where m.season_id=sid and m.status='pending_review'),
   'normalized_appeals',(select count(*) from league_seasons.match_appeal_v2 q where q.status in ('pending','reviewing')),
   'appeals',coalesce((base#>>'{counts,appeals}')::int,0)+(select count(*) from league_seasons.match_appeal_v2 q where q.status in ('pending','reviewing')));
  appeals:=league_seasons.account_appeals_v2(role_arg,who,pid,sid);
 else raise exception 'unsupported role' using errcode='42501';end if;
 if role_arg in ('player','captain','referee') then
  select coalesce(jsonb_agg(jsonb_build_object('id',m.fixture_id,'season_id',m.season_id,'date',m.match_date,'slot',m.slot,'home',h.name,'away',a.name,'status',m.status,
    'home_score',case when m.status='approved' then m.home_score end,'away_score',case when m.status='approved' then m.away_score end) order by m.match_date,m.slot),'[]') into fs
  from league_seasons.match_v2 m join league_seasons.season_teams h on h.season_id=m.season_id and h.team_id=m.home_team_id join league_seasons.season_teams a on a.season_id=m.season_id and a.team_id=m.away_team_id
  where m.season_id=sid and (
   (role_arg='player' and (tid in (m.home_team_id,m.away_team_id) or (m.home_roster||m.away_roster) @> jsonb_build_array(pid)))
   or (role_arg='captain' and tid in (m.home_team_id,m.away_team_id))
   or (role_arg='referee' and my_ref and m.referee_uid=who and league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id)));
 end if;
 if role_arg='player' and (base->>'team') is distinct from tname then
  -- Inconsistent legacy contract mapping is not authority for renewal or release.
  base:=base||jsonb_build_object('contracts',(select coalesce(jsonb_agg(item||jsonb_build_object('can_request',false,'effective_status','unknown','alert_key',null)),'[]') from jsonb_array_elements(coalesce(base->'contracts','[]')) item));
 end if;
 return base||jsonb_build_object('role',role_arg,'normalized',true,'season_id',sid,'season_status',st,'season_closed',st in ('closed','archived'),
 'server_day',(now() at time zone 'Asia/Tehran')::date,'team',case when role_arg in ('player','captain') then tname end,
 'team_id',case when role_arg in ('player','captain') then tid end,'team_summary',case when role_arg='captain' then team_info else base->'team_summary' end,
 'fixtures',fs,'reports',reports,'referee_active',my_ref,'counts',case when role_arg='admin' then counts else coalesce(base->'counts','{}') end,
 'normalized_appeals',appeals,'normalized_appeal_choices',choices);
end $$;
revoke all on function public.league_season2_account_view_v1(text) from public,anon,authenticated;
grant execute on function public.league_season2_account_view_v1(text) to authenticated;
create or replace function public.league_season2_match_appeal_v2(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid();pid text;sid text;st text;fid text;requestid uuid;category_arg text;
 m league_seasons.match_v2%rowtype;q league_seasons.match_appeal_v2%rowtype;
 expected bigint;expected_match bigint;msg text;next_stage text;event_action text;
begin
 if who is null or who is distinct from auth.uid() then raise exception 'active authenticated session required' using errcode='42501';end if;
 if jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>8192 then raise exception 'invalid appeal payload' using errcode='22023';end if;
 sid:=args->>'seasonId';fid:=args->>'fixtureId';
 -- Same lock order as match_v2 writes: pointer, then match/appeal row.
 perform 1 from league_seasons.current_pointer p where p.singleton and p.season_id=sid for update;
 if not found then raise exception 'current season required' using errcode='22023';end if;
 select r.status into st from league_seasons.season_registry r where r.season_id=sid;
 if st not in ('active','paused') then raise exception 'appeal window not active; history preserved' using errcode='22023';end if;
 select b.player_id into pid from league_player_v1.bindings b where b.uid=who;
 if op='submit' then
  category_arg:=args->>'category';msg:=btrim(coalesce(args->>'body',''));requestid:=(args->>'requestKey')::uuid;
  if pid is null or requestid is null or category_arg is null or category_arg not in ('result','card','referee') or char_length(msg) not between 5 and 500 then raise exception 'invalid appeal or player binding' using errcode='22023';end if;
  select * into q from league_seasons.match_appeal_v2 v where v.owner_uid=who and v.request_key=requestid;
  if found then
   if q.player_id is distinct from pid or q.season_id is distinct from sid or q.fixture_id is distinct from fid or q.category is distinct from category_arg or q.body is distinct from msg then raise exception 'request key already used' using errcode='22023';end if;
   return jsonb_build_object('ok',true,'appeal_id',q.id,'revision',q.revision);
  end if;
  select * into m from league_seasons.match_v2 v where v.season_id=sid and v.fixture_id=fid;
  if not found or m.status<>'approved' or not ((m.home_roster||m.away_roster) @> jsonb_build_array(pid)) then raise exception 'own completed match required' using errcode='42501';end if;
  expected_match:=(args->>'expectedMatchRevision')::bigint;
  if expected_match is distinct from m.revision then raise exception 'match revision conflict' using errcode='PT409';end if;
  if exists(select 1 from league_seasons.match_appeal_v2 v where v.season_id=sid and v.fixture_id=fid and v.owner_uid=who) then raise exception 'appeal already submitted' using errcode='23505';end if;
  insert into league_seasons.match_appeal_v2(season_id,fixture_id,owner_uid,player_id,request_key,category,body,filed_match_revision)
   values(sid,fid,who,pid,requestid,category_arg,msg,m.revision) returning * into q;
  insert into league_seasons.match_appeal_event_v2(appeal_id,revision,actor,action,status,note) values(q.id,0,who,'submit','pending',null);
 elsif op in ('reply','decide') then
  select * into q from league_seasons.match_appeal_v2 v where v.id=(args->>'appealId')::uuid and v.season_id=sid for update;
  if not found then raise exception 'appeal unavailable' using errcode='42501';end if;
  select * into m from league_seasons.match_v2 v where v.season_id=sid and v.fixture_id=q.fixture_id;
  if q.owner_uid=who then raise exception 'independent reviewer required' using errcode='42501';end if;
  if op='reply' and (m.referee_uid is distinct from who or not league_seasons.match_referee_v2(sid,who,m.home_team_id,m.away_team_id)) then raise exception 'assigned referee required' using errcode='42501';end if;
  if op='decide' and (not league_seasons.core_manager() or m.referee_uid=who) then raise exception 'independent manager required' using errcode='42501';end if;
  expected:=(args->>'expectedRevision')::bigint;expected_match:=(args->>'expectedMatchRevision')::bigint;
  if expected is distinct from q.revision or expected_match is distinct from m.revision or q.status not in ('pending','reviewing') or m.status<>'approved' then raise exception 'appeal or match revision conflict' using errcode='PT409';end if;
  msg:=btrim(coalesce(args->>'reason',''));
  if char_length(msg) not between 5 and 500 then raise exception 'review reason required' using errcode='22023';end if;
  if op='reply' then
   event_action:='reply';next_stage:='reviewing';
   update league_seasons.match_appeal_v2 set referee_response=msg,status=next_stage,revision=q.revision+1,updated_at=clock_timestamp() where id=q.id returning * into q;
  else
   event_action:=args->>'decision';
   if event_action is null or event_action not in ('approved','rejected','changes_requested') then raise exception 'invalid appeal decision' using errcode='22023';end if;
   next_stage:=case when event_action='changes_requested' then 'reviewing' else event_action end;
   update league_seasons.match_appeal_v2 set decision=msg,status=next_stage,revision=q.revision+1,updated_at=clock_timestamp() where id=q.id returning * into q;
  end if;
  insert into league_seasons.match_appeal_event_v2(appeal_id,revision,actor,action,status,note) values(q.id,q.revision,who,event_action,next_stage,msg);
 else raise exception 'unsupported appeal operation' using errcode='22023';end if;
 -- An appeal changes no fixture, report, score, suspension, or official result.
 return jsonb_build_object('ok',true,'appeal_id',q.id,'revision',q.revision);
end $$;
revoke all on function public.league_season2_match_appeal_v2(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_season2_match_appeal_v2(text,jsonb) to authenticated;
commit;

