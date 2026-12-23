-- Season 2 account and role projection proposal. Apply only after isolated acceptance.
begin;
create schema if not exists league_season2_accounts;
revoke all on schema league_season2_accounts from public,anon,authenticated;
create table if not exists league_season2_accounts.season_policy(
 season_id text primary key,
 contract_warning_days integer check(contract_warning_days between 0 and 365),
 revision integer not null default 1,
 changed_by uuid,
 changed_at timestamptz not null default now()
);
alter table league_season2_accounts.season_policy enable row level security;
revoke all on league_season2_accounts.season_policy from public,anon,authenticated;
create table if not exists league_season2_accounts.alert_receipts(
 viewer uuid not null,alert_key text not null,read_at timestamptz not null default now(),
 primary key(viewer,alert_key)
);
alter table league_season2_accounts.alert_receipts enable row level security;
revoke all on league_season2_accounts.alert_receipts from public,anon,authenticated;

-- A05: expiry is inclusive at the server's Tehran calendar end date (end date is exclusive).
-- No policy value or warning schedule is assumed where the manager has not approved one.
create or replace function league_season2_accounts.effective_contract_status(
 raw_status text,duration text,starts date,ends date,season_closed date,
 current_team_matches boolean,server_day date,warning_days integer
) returns text language sql immutable set search_path=pg_catalog as $$
 select case
  when raw_status in ('terminated','replaced','transferred') then raw_status
  when raw_status='season_end' then
    case when ends is not null and ends<=server_day and (season_closed is null or ends<=season_closed) then 'expired' else 'season-ended' end
  when raw_status not in ('signed','active') or raw_status is null then 'inactive'
  when server_day is null or starts is null or (ends is not null and ends<=starts) then 'unknown'
  when starts>server_day then 'not-started'
  when ends is not null and ends<=server_day and (season_closed is null or ends<=season_closed) then 'expired'
  when season_closed is not null and season_closed<=server_day then 'season-ended'
  when current_team_matches is null then 'unknown'
  when not current_team_matches then 'transferred'
  when ends is null and duration='season' then 'active-until-season-end'
  when ends is null then 'unknown'
  when warning_days is not null and warning_days>=0 and ends-server_day<=warning_days then 'expiring'
  else 'active'
 end
$$;
create or replace function league_season2_accounts.contract_projection(s jsonb,pid text,cap text,server_day date)
returns jsonb language sql stable set search_path=pg_catalog as $$
 with current_season as (
  select coalesce(nullif(s#>>'{league,meta,seasonId}',''),'1405') sid
 ), scoped as (
  select c.*,cfg.closed_at, cfg.planned_end,policy.contract_warning_days, cs.sid,
   case when c.end_date is null and c.duration<>'season' then null else least(c.end_date,cfg.planned_end) end as effective_end,
   coalesce(cfg.closed_at,
     case when cfg.planned_end<=server_day then cfg.planned_end end,
     case when archive.season_id is not null then (archive.archived_at at time zone 'Asia/Tehran')::date end
   ) as effective_closed
  from league_contracts.contracts c cross join current_season cs
  left join league_contracts.seasons cfg on cfg.season_id=c.season_id
  left join league_seasons.archives archive on archive.season_id=c.season_id
  left join league_season2_accounts.season_policy policy on policy.season_id=c.season_id
  where (pid is not null and c.player_id=pid)
     or (cap is not null and c.team=cap and c.season_id=cs.sid
        and league_ops.player_team(s,c.player_id)=cap)
 ), projected as (
  select c.*,league_season2_accounts.effective_contract_status(
   c.status,c.duration,c.start_date,c.effective_end,c.effective_closed,
   case when c.season_id=c.sid then league_ops.player_team(s,c.player_id)=c.team else null end,
   server_day,c.contract_warning_days
  ) as effective_status
  from scoped c
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',c.id,'player_id',case when cap is not null then c.player_id else null end,
   'player_name',case when cap is not null then (select x->>'name' from jsonb_array_elements(league_ops.arr(s#>'{league,players}')) x where x->>'id'=c.player_id limit 1) else null end,
   'season_id',c.season_id,'team',c.team,'duration',c.duration,'status',c.status,
   'effective_status',c.effective_status,'release_clause',c.release_clause,
   'start_date',c.start_date,'end_date',c.effective_end,
   'days_remaining',case when c.effective_end is not null then c.effective_end-server_day else null end,
   'can_request',c.season_id=c.sid and c.effective_status in ('active','expiring','active-until-season-end'),
   'alert_key',case when c.effective_status='expiring' and c.season_id=c.sid then
      c.id::text||':'||c.effective_end::text else null end
  ) order by c.start_date desc,c.id),'[]'::jsonb) from projected c
$$;
-- Use this same server-derived rule for formal renewal/release request validation.
create or replace function league_season2_accounts.contract_request_allowed(cid uuid,pid text,s jsonb)
returns boolean language sql stable set search_path=pg_catalog as $$
 select exists(select 1 from jsonb_array_elements(league_season2_accounts.contract_projection(
  s,pid,null,(now() at time zone 'Asia/Tehran')::date)) item
  where item->>'id'=cid::text and item->'can_request'='true'::jsonb)
$$;
-- Surgical compatibility migration: keep all other account/letter operations intact.
-- If the installed legacy implementation differs, abort rather than overwrite unknown code.
do $$
declare src text; marker text:='c.id=con and c.player_id=pid and c.status=''active'''; replacement text:='c.id=con and c.player_id=pid and league_season2_accounts.contract_request_allowed(c.id,pid,snap)';
begin
 select pg_get_functiondef('league_player_v1.run(text,jsonb)'::regprocedure) into src;
 if strpos(src,replacement)>0 then return;end if;
 if (length(src)-length(replace(src,marker,'')))/length(marker)<>1 then
  raise exception 'account preview/submit guard migration must match the installed version';
 end if;
 execute replace(src,marker,replacement);
end
$$;
-- A08: append future status/decision history only; never invent earlier events.
create table if not exists league_season2_accounts.appeal_events(
 event_id bigint generated always as identity primary key,
 appeal_id uuid not null references league_ops.referee_appeals(id),
 status text not null,
 decision text,
 event_at timestamptz not null default now()
);
alter table league_season2_accounts.appeal_events enable row level security;
revoke all on league_season2_accounts.appeal_events from public,anon,authenticated;
create or replace function league_season2_accounts.record_appeal_event()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if tg_op='INSERT' then
   insert into league_season2_accounts.appeal_events(appeal_id,status,decision) values(new.id,new.status,new.decision);
 elsif (old.status,old.decision,old.referee_response) is distinct from (new.status,new.decision,new.referee_response) then
   insert into league_season2_accounts.appeal_events(appeal_id,status,decision) values(new.id,new.status,new.decision);
 end if;
 return new;
end $$;
drop trigger if exists season2_record_appeal_event on league_ops.referee_appeals;
create trigger season2_record_appeal_event after insert or update on league_ops.referee_appeals
 for each row execute function league_season2_accounts.record_appeal_event();
-- A01–A04/A07/A08: purpose-restricted projection, not a way to request arbitrary accounts.
create or replace function public.league_season2_account_view_v1(role_arg text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare a record; s jsonb; sid text; pid text; v_team text; d date:=(now() at time zone 'Asia/Tehran')::date;
  f jsonb:='[]'; c jsonb:='[]'; p jsonb; counts jsonb:='{}'; reports jsonb:='[]'; events jsonb:='[]';
  my_ref boolean:=false; season_closed boolean; policy jsonb;
begin
 select * into a from league_ops.role_info();
 if a.uid is null or a.uid is distinct from league_player_v1.active_uid() then
  raise exception 'active authenticated session required' using errcode='42501';
 end if;
 select state into s from league_private.snapshot where id=1;
 if s is null then raise exception 'season state unavailable';end if;
 sid:=coalesce(nullif(s#>>'{league,meta,seasonId}',''),'1405');
 season_closed:=exists(select 1 from league_seasons.archives q where q.season_id=sid)
   or exists(select 1 from league_contracts.seasons q where q.season_id=sid and
       (q.closed_at<=d or q.planned_end<=d));
 select b.player_id into pid from league_player_v1.bindings b where b.uid=a.uid;
 if role_arg='player' then
  if pid is null then raise exception 'linked player required' using errcode='42501';end if;
  v_team:=league_ops.player_team(s,pid);
  if not exists(select 1 from jsonb_array_elements(league_ops.arr(s#>'{league,teams}')) t where t->>'name'=v_team) then v_team:=null;end if;
  c:=league_season2_accounts.contract_projection(s,pid,null,d);
  select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'label',q.fixture_label,
    'category',q.category,'status',q.status,'created_at',q.created_at,'updated_at',q.updated_at,'decision',q.decision,
    'history',(select coalesce(jsonb_agg(jsonb_build_object('status',e.status,'decision',e.decision,'at',e.event_at) order by e.event_id),'[]') from league_season2_accounts.appeal_events e where e.appeal_id=q.id)) order by q.created_at desc),'[]') into events
  from league_ops.referee_appeals q where q.owner=a.uid and q.player_id=pid;
 elsif role_arg='captain' then
  v_team:=a.captain_team;
  if v_team is null or not exists(select 1 from jsonb_array_elements(league_ops.arr(s#>'{league,teams}')) t where t->>'name'=v_team) then raise exception 'current team captain required' using errcode='42501';end if;
  c:=league_season2_accounts.contract_projection(s,null,v_team,d);
  select jsonb_build_object('budget',t->'budget','points',t->'points') into p
  from jsonb_array_elements(league_ops.arr(s#>'{league,teams}')) t where t->>'name'=v_team limit 1;
  counts:=jsonb_build_object('offers',(select count(*) from league_contracts.offers o where o.season_id=sid and o.team=v_team and o.status='pending' and league_ops.player_team(s,o.player_id)=v_team));
 elsif role_arg='referee' then
  if pid is null and not coalesce(a.admin,false) and not coalesce(a.referee,false) then raise exception 'referee or eligible account required' using errcode='42501';end if;
  my_ref:=coalesce(a.referee,false);
  if my_ref then
   select coalesce(jsonb_agg(jsonb_build_object('id',m->>'id','date',m->>'date','home',m->>'home','away',m->>'away','status',m->>'status') order by m->>'date',m->>'slot'),'[]') into f
   from jsonb_array_elements(league_ops.arr(s#>'{league,weeklyFixtures}')) m
   join league_ops.assignments j on j.fixture_id=m->>'id' and j.referee=a.uid
   where league_ops.referee_fixture_allowed(a.uid,m,s);
   select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'fixture_id',r.fixture_id,'status',r.status,'updated_at',r.updated_at,'decision',r.decision) order by r.updated_at desc),'[]') into reports
   from league_ops.reports r where r.referee=a.uid and exists(select 1 from jsonb_array_elements(f) m where m->>'id'=r.fixture_id);
  end if;
 elsif role_arg='admin' then
  if not coalesce(a.admin,false) then raise exception 'verified manager required' using errcode='42501';end if;
  select jsonb_build_object('warning_days',q.contract_warning_days,'revision',q.revision) into policy
  from league_season2_accounts.season_policy q where q.season_id=sid;
  policy:=coalesce(policy,jsonb_build_object('warning_days',null,'revision',0));
  counts:=jsonb_build_object(
   'referee_applications',(select count(*) from league_ops.referee_applications q where q.status='pending'),
   'player_requests',(select count(*) from league_player_v1.requests q where q.status='pending'),
   'reports',(select count(*) from league_ops.reports q where q.status='pending'),
   'contracts',(select count(*) from league_contracts.offers o where o.season_id=sid and o.status='pending'),
   'appeals',(select count(*) from league_ops.referee_appeals q where q.status in ('pending','reviewing')));
  select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'label',q.fixture_label,
    'category',q.category,'body',q.body,'status',q.status,'created_at',q.created_at,'updated_at',q.updated_at,
    'decision',q.decision,'can_decide',q.owner<>a.uid and not exists(select 1 from league_ops.assignments j where j.fixture_id=q.fixture_id and j.referee=a.uid)) order by q.created_at desc),'[]') into events
  from (select * from league_ops.referee_appeals where status in ('pending','reviewing') order by created_at desc limit 100) q;

 else raise exception 'unsupported role' using errcode='42501';
 end if;
 if role_arg in ('player','captain') and v_team is not null then
  select coalesce(jsonb_agg(jsonb_build_object('id',m->>'id','date',m->>'date','home',m->>'home','away',m->>'away','status',m->>'status') order by m->>'date',m->>'slot'),'[]') into f
  from jsonb_array_elements(league_ops.arr(s#>'{league,weeklyFixtures}')) m
  where v_team in (m->>'home',m->>'away');
 end if;
 if role_arg in ('player','captain') then
  select coalesce(jsonb_agg(item||jsonb_build_object('alert_read',exists(select 1 from league_season2_accounts.alert_receipts q where q.viewer=a.uid and q.alert_key=item->>'alert_key')) order by ordinal),'[]') into c
  from jsonb_array_elements(c) with ordinality as x(item,ordinal);
 end if;
 return jsonb_build_object('role',role_arg,'season_id',sid,'season_closed',season_closed,'server_day',d,
 'team',v_team,'team_summary',p,'contracts',c,'fixtures',f,'counts',counts,
 'referee_active',my_ref,'reports',reports,'appeals',events,'contract_policy',policy);
end $$;
-- A07: explicit manager policy (no implied warning threshold) and per-viewer acknowledgement.
create or replace function public.league_season2_contract_policy_v1(
 season_id_arg text,expected_revision integer,warning_days_arg integer
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare a record;s jsonb;sid text;rev integer;d date:=(now() at time zone 'Asia/Tehran')::date;
begin
 select * into a from league_ops.role_info();
 if a.uid is null or a.uid is distinct from league_player_v1.active_uid() or not coalesce(a.admin,false) then raise exception 'verified manager required' using errcode='42501';end if;
 if expected_revision is null or expected_revision<0 or (warning_days_arg is not null and warning_days_arg not between 0 and 365) then raise exception 'invalid policy';end if;
 select state into s from league_private.snapshot where id=1 for update;
 sid:=coalesce(nullif(s#>>'{league,meta,seasonId}',''),'1405');
 if s is null or sid is distinct from season_id_arg or exists(select 1 from league_seasons.archives q where q.season_id=sid)
   or exists(select 1 from league_contracts.seasons q where q.season_id=sid and (q.closed_at<=d or q.planned_end<=d)) then raise exception 'season policy unavailable';end if;
 select revision into rev from league_season2_accounts.season_policy q where q.season_id=sid for update;
 if coalesce(rev,0)<>expected_revision then raise exception 'policy revision conflict' using errcode='PT409';end if;
 insert into league_season2_accounts.season_policy(season_id,contract_warning_days,revision,changed_by)
 values(sid,warning_days_arg,expected_revision+1,a.uid)
 on conflict(season_id) do update set contract_warning_days=excluded.contract_warning_days,revision=excluded.revision,changed_by=excluded.changed_by,changed_at=clock_timestamp();
 return jsonb_build_object('ok',true,'revision',expected_revision+1);
end $$;
create or replace function public.league_season2_contract_alert_read_v1(role_arg text,alert_key_arg text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid();v jsonb;
begin
 if who is null or role_arg is null or role_arg not in ('player','captain') then raise exception 'authorized recipient required' using errcode='42501';end if;
 if alert_key_arg is null or char_length(alert_key_arg)>120 then raise exception 'invalid alert key';end if;
 v:=public.league_season2_account_view_v1(role_arg);
 if not exists(select 1 from jsonb_array_elements(v->'contracts') item where item->>'alert_key'=alert_key_arg and item->>'effective_status'='expiring') then
  raise exception 'authorized recipient required' using errcode='42501';
 end if;
 insert into league_season2_accounts.alert_receipts(viewer,alert_key) values(who,alert_key_arg) on conflict do nothing;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.league_season2_contract_policy_v1(text,integer,integer),public.league_season2_contract_alert_read_v1(text,text) from public,anon,authenticated;
grant execute on function public.league_season2_contract_policy_v1(text,integer,integer),public.league_season2_contract_alert_read_v1(text,text) to authenticated;
-- An explicit decision request is separate from changing any sporting result.
create or replace function public.league_season2_appeal_decision_v1(
 appeal_id uuid,expected_updated_at timestamptz,decision_arg text,reason_arg text
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare a record; q league_ops.referee_appeals%rowtype; snap jsonb; msg text:=btrim(coalesce(reason_arg,''));
begin
 select * into a from league_ops.role_info();
 if a.uid is null or a.uid is distinct from league_player_v1.active_uid() or not coalesce(a.admin,false) then
  raise exception 'verified manager required' using errcode='42501';
 end if;
 if decision_arg is null or decision_arg not in ('approved','rejected','changes_requested') or char_length(msg) not between 5 and 500 then
  raise exception 'invalid decision';
 end if;
 -- Preserve the legacy lock order (snapshot before appeal) and serialize with existing review paths.
 select state into snap from league_private.snapshot where id=1 for update;
 if snap is null then raise exception 'season state unavailable';end if;
 select * into q from league_ops.referee_appeals where id=appeal_id for update;
 if not found or q.status not in ('pending','reviewing') or expected_updated_at is null or q.updated_at is distinct from expected_updated_at then
  raise exception 'appeal revision conflict' using errcode='PT409';
 end if;
 if q.owner=a.uid or exists(select 1 from league_ops.assignments j where j.fixture_id=q.fixture_id and j.referee=a.uid) then
  raise exception 'independent manager required' using errcode='42501';
 end if;
 if decision_arg='changes_requested' then
  update league_ops.referee_appeals set status='reviewing',decision=msg,reviewed_by=a.uid,updated_at=clock_timestamp() where id=q.id;
 else
  perform league_ops.act_appeal(a.uid,true,coalesce(a.referee,false),'decide_appeal',jsonb_build_object('appeal_id',q.id,'status',decision_arg,'response',msg),snap);
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.league_season2_appeal_decision_v1(uuid,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.league_season2_appeal_decision_v1(uuid,timestamptz,text,text) to authenticated;
revoke all on all functions in schema league_season2_accounts from public,anon,authenticated;
revoke all on function public.league_season2_account_view_v1(text) from public,anon,authenticated;
grant execute on function public.league_season2_account_view_v1(text) to authenticated;
commit;

