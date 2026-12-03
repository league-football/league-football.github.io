-- V51: a fixed primary approver, selected from the existing confirmed manager/captain of team 8/2.
-- The account UUID remains in a private table, never in the published site.
create table league_contracts.approval_settings (
 singleton boolean primary key default true check(singleton), primary_user uuid not null
);
alter table league_contracts.approval_settings enable row level security;
revoke all on league_contracts.approval_settings from public,anon,authenticated,service_role;
do $$
declare owner_id uuid; n int;
begin
 select count(*) into n from auth.users u join league_market.captain_accounts c on c.user_id=u.id where u.email_confirmed_at is not null and u.raw_app_meta_data->>'league_admin'='true' and c.team='۸/۲';
 if n<>1 then raise exception 'Primary manager/captain must uniquely match team 8/2';end if;
 select u.id into owner_id from auth.users u join league_market.captain_accounts c on c.user_id=u.id where u.email_confirmed_at is not null and u.raw_app_meta_data->>'league_admin'='true' and c.team='۸/۲';
 if owner_id is distinct from (select u.id from auth.users u where u.raw_app_meta_data->>'league_admin'='true' order by u.created_at,u.id limit 1) then raise exception 'First admin mismatch';end if;
 insert into league_contracts.approval_settings(singleton,primary_user) values(true,owner_id);
end $$;
create function league_contracts.is_primary(adm boolean) returns boolean language sql stable set search_path=pg_catalog as $$
 select coalesce(adm,false) and auth.uid() is not null and exists(select 1 from league_contracts.approval_settings where singleton and primary_user=auth.uid())
$$;
-- Internal only: the caller derives primary/admin/team from trusted server records.
create function league_contracts.dispatch_v51(s jsonb,d date,adm boolean,cap text,primary_approver boolean,action text,payload jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $$
declare r jsonb; team text;
begin
 if action in ('approve','reject','sign_once') and not (coalesce(adm,false) and coalesce(primary_approver,false)) then
   raise exception 'فقط مدیر اول مجاز به تأیید یا رد قرارداد است.' using errcode='42501';
 end if;
 if action='sign_once' then
   team:=league_market.player(s,payload->>'player')->>'team';
   if cap is distinct from '۸/۲' or team is distinct from cap then
     raise exception 'ثبت یک‌مرحله‌ای فقط برای تیم ۸/۲ توسط مدیر اول و کاپیتان همان تیم مجاز است.' using errcode='42501';
   end if;
   if payload->'player_consent' is distinct from 'true'::jsonb or payload->'captain_consent' is distinct from 'true'::jsonb then
     raise exception 'رضایت بازیکن و کاپیتان لازم است.';
   end if;
   -- Both operations are in one transaction. Failure of approval rolls back the offer too.
   r:=league_contracts.action_inner(s,d,adm,cap,'offer',payload);
   return league_contracts.action_inner(s,d,adm,cap,'approve',jsonb_build_object('offer',r->>'id','player_consent',true,'captain_consent',true));
 end if;
 return league_contracts.action_inner(s,d,adm,cap,action,payload);
end $$;
create or replace function league_contracts.act(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare s jsonb; adm boolean; cap text;
begin
 if auth.uid() is null then raise exception 'ورود لازم است.' using errcode='42501';end if;
 select coalesce(r.admin,false),r.captain_team into adm,cap from league_ops.role_info() r;
 if not coalesce(adm,false) and cap is null then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 select state into s from league_private.snapshot where id=1 for update;
 if not coalesce(adm,false) and coalesce(s->>'publishPlayers','false')<>'true' then raise exception 'پرونده بازیکنان منتشر نشده است.' using errcode='42501';end if;
 return league_contracts.dispatch_v51(s,league_contracts.day_now(),coalesce(adm,false),cap,league_contracts.is_primary(adm),action,payload);
end $$;
create or replace function league_contracts.get_view() returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare s jsonb; sid text; d date:=league_contracts.day_now(); adm boolean:=false; cap text; cfg league_contracts.seasons%rowtype; closed date; history jsonb; offers jsonb; show_players boolean;
begin
 select state into s from league_private.snapshot where id=1;
 select coalesce(r.admin,false),r.captain_team into adm,cap from league_ops.role_info() r;
 adm:=coalesce(adm,false);sid:=league_contracts.sid(s);
 select * into cfg from league_contracts.seasons where season_id=sid;
 closed:=coalesce(cfg.closed_at,case when cfg.planned_end<=d then cfg.planned_end when league_contracts.champion(s) or exists(select 1 from league_seasons.archives a where a.season_id=sid) then d else null end);
 show_players:=adm or coalesce(s->>'publishPlayers','false')='true';
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'player',c.player_id,'team',c.team,'season',c.season_id,'duration',c.duration,'start',c.start_date,'end',least(c.end_date,case when c.season_id=sid then cfg.planned_end end),'closed_on',c.closed_on,'status',case when c.status<>'signed' then case when c.status='season_end' and c.closed_on=c.end_date then 'expired' else c.status end when c.season_id<>sid or closed is not null or least(c.end_date,cfg.planned_end)<=d then 'expired' when (league_market.player(s,c.player_id)->>'team') is distinct from c.team then 'transferred' when least(c.end_date,cfg.planned_end)-d<=3 then 'ending' else 'active' end) order by c.created_at desc,c.id),'[]'::jsonb) into history
 from league_contracts.contracts c where show_players and league_market.player(s,c.player_id) is not null;
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'player',o.player_id,'team',o.team,'duration',o.duration,'base',o.base_id,'created',o.created_on) order by o.created_at),'[]'::jsonb) into offers from league_contracts.offers o where o.season_id=sid and o.status='pending' and closed is null and (adm or (show_players and cap=o.team)) and (league_market.player(s,o.player_id)->>'team')=o.team;
 return jsonb_build_object('admin',adm,'can_approve',league_contracts.is_primary(adm),'one_step',league_contracts.is_primary(adm) and coalesce(cap='۸/۲',false),'captain',case when show_players then cap else null end,'season',sid,'today',d,'closed',closed,'planned_end',cfg.planned_end,'durations',league_contracts.durations(s),'history',history,'offers',offers);
end $$;

revoke all on function league_contracts.is_primary(boolean),league_contracts.dispatch_v51(jsonb,date,boolean,text,boolean,text,jsonb) from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
