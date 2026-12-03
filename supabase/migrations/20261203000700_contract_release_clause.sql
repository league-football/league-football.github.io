-- V52: optional virtual release clause, expressed in millions of virtual toman.
-- NULL means no clause; 0 is not a buyout. No balance or membership changes.
alter table league_contracts.contracts add column release_clause numeric check(release_clause is null or (release_clause>0 and release_clause<=12 and release_clause=round(release_clause,6)));
alter table league_contracts.offers add column release_clause numeric check(release_clause is null or (release_clause>0 and release_clause<=12 and release_clause=round(release_clause,6))), add column kind text not null default 'contract' check(kind in ('contract','clause'));
create table league_contracts.clause_history (
 id uuid primary key default gen_random_uuid(), contract_id uuid not null references league_contracts.contracts(id), offer_id uuid not null unique references league_contracts.offers(id), prior_amount numeric, new_amount numeric, changed_on date not null, created_at timestamptz not null default now()
);
alter table league_contracts.clause_history enable row level security;
revoke all on league_contracts.clause_history from public,anon,authenticated,service_role;
create function league_contracts.clause_amount(payload jsonb) returns numeric language plpgsql immutable set search_path=pg_catalog as $$
declare raw jsonb:=payload->'release_clause'; amt numeric;
begin
 if raw is null or raw='null'::jsonb then return null;end if;
 if jsonb_typeof(raw) not in ('number','string') or (raw#>>'{}') !~ '^[0-9]{1,2}([.][0-9]{1,6})?$' then raise exception 'مبلغ بند فسخ معتبر نیست.';end if;
 amt:=(raw#>>'{}')::numeric;
 if amt<=0 or amt>12 then raise exception 'بند فسخ باید بیشتر از صفر و حداکثر ۱۲ میلیون باشد.';end if;
 return amt;
end $$;
create function league_contracts.dispatch_v52(s jsonb,d date,adm boolean,cap text,primary_approver boolean,action text,payload jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $$
declare r jsonb; o league_contracts.offers%rowtype; c league_contracts.contracts%rowtype; amt numeric; team text; sid text:=league_contracts.sid(s); pid text:=payload->>'player'; cfg league_contracts.seasons%rowtype; idv uuid;
begin
 if not coalesce(adm,false) and cap is null then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 if action in ('approve','reject','sign_once','sign_clause_once') and not (coalesce(adm,false) and coalesce(primary_approver,false)) then raise exception 'فقط مدیر اول مجاز به تأیید یا رد قرارداد است.' using errcode='42501';end if;
 if action in ('sign_once','sign_clause_once') then
   team:=league_market.player(s,pid)->>'team';
   if cap is distinct from '۸/۲' or team is distinct from cap then raise exception 'ثبت یک‌مرحله‌ای فقط برای تیم ۸/۲ مجاز است.' using errcode='42501';end if;
   if payload->'player_consent' is distinct from 'true'::jsonb or payload->'captain_consent' is distinct from 'true'::jsonb then raise exception 'رضایت بازیکن و کاپیتان لازم است.';end if;
   r:=league_contracts.dispatch_v52(s,d,adm,cap,primary_approver,case when action='sign_once' then 'offer' else 'offer_clause' end,payload);
   return league_contracts.dispatch_v52(s,d,adm,cap,primary_approver,'approve',jsonb_build_object('offer',r->>'id','player_consent',true,'captain_consent',true));
 end if;
 if action='offer' then
   amt:=league_contracts.clause_amount(payload);
   r:=league_contracts.dispatch_v51(s,d,adm,cap,primary_approver,action,payload);
   update league_contracts.offers set release_clause=amt where id=(r->>'id')::uuid;
   return r;
 end if;
 if action='offer_clause' then
   perform league_contracts.sync(s,d);
   select * into cfg from league_contracts.seasons where season_id=sid;
   if cfg.closed_at is not null then raise exception 'فصل بسته است.';end if;
   team:=league_market.player(s,pid)->>'team';
   if team is null or (not adm and cap is distinct from team) then raise exception 'دسترسی به تیم دیگر مجاز نیست.' using errcode='42501';end if;
   if not (payload ? 'release_clause') then raise exception 'مبلغ بند فسخ را مشخص کنید.';end if;
   amt:=league_contracts.clause_amount(payload);
   select * into c from league_contracts.contracts x where x.season_id=sid and x.player_id=pid and x.team=team and x.status='signed' for update;
   if not found then raise exception 'قرارداد فعال وجود ندارد.';end if;
   if c.release_clause is not distinct from amt then raise exception 'مبلغ بند فسخ تغییری نکرده است.';end if;
   if exists(select 1 from league_contracts.offers x where x.season_id=sid and x.player_id=pid and x.status='pending') then raise exception 'پیشنهاد در انتظار وجود دارد.';end if;
   insert into league_contracts.offers(season_id,player_id,team,duration,base_id,created_on,release_clause,kind) values(sid,pid,team,c.duration,c.id,d,amt,'clause') returning id into idv;
   return jsonb_build_object('ok',true,'id',idv);
 end if;
 if action='approve' then
   select * into o from league_contracts.offers x where x.id=(payload->>'offer')::uuid and x.season_id=sid and x.status='pending' for update;
   if not found then raise exception 'پیشنهاد معتبر نیست.';end if;
   if o.kind='clause' then
     perform league_contracts.sync(s,d);
     select * into cfg from league_contracts.seasons where season_id=sid;
     if cfg.closed_at is not null then raise exception 'فصل بسته است.';end if;
     if payload->'player_consent' is distinct from 'true'::jsonb or payload->'captain_consent' is distinct from 'true'::jsonb then raise exception 'رضایت بازیکن و کاپیتان لازم است.';end if;
     if (league_market.player(s,o.player_id)->>'team') is distinct from o.team then raise exception 'عضویت بازیکن تغییر کرده است.';end if;
     select * into c from league_contracts.contracts x where x.id=o.base_id and x.season_id=sid and x.player_id=o.player_id and x.team=o.team and x.status='signed' for update;
     if not found then raise exception 'قرارداد قبلی تغییر کرده است.';end if;
     insert into league_contracts.clause_history(contract_id,offer_id,prior_amount,new_amount,changed_on) values(c.id,o.id,c.release_clause,o.release_clause,d);
     update league_contracts.contracts set release_clause=o.release_clause where id=c.id;
     update league_contracts.offers set status='approved',decided_on=d where id=o.id;
     return jsonb_build_object('ok',true,'id',c.id);
   end if;
   r:=league_contracts.dispatch_v51(s,d,adm,cap,primary_approver,action,payload);
   update league_contracts.contracts set release_clause=o.release_clause where id=(r->>'id')::uuid;
   return r;
 end if;
 return league_contracts.dispatch_v51(s,d,adm,cap,primary_approver,action,payload);
end $$;
create or replace function league_contracts.act(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare s jsonb; adm boolean; cap text;
begin
 if auth.uid() is null then raise exception 'ورود لازم است.' using errcode='42501';end if;
 select coalesce(r.admin,false),r.captain_team into adm,cap from league_ops.role_info() r;
 if not coalesce(adm,false) and cap is null then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 select state into s from league_private.snapshot where id=1 for update;
 if not coalesce(adm,false) and coalesce(s->>'publishPlayers','false')<>'true' then raise exception 'پرونده بازیکنان منتشر نشده است.' using errcode='42501';end if;
 return league_contracts.dispatch_v52(s,league_contracts.day_now(),coalesce(adm,false),cap,league_contracts.is_primary(adm),action,payload);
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
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'player',c.player_id,'team',c.team,'season',c.season_id,'duration',c.duration,'release_clause',c.release_clause,'start',c.start_date,'end',least(c.end_date,case when c.season_id=sid then cfg.planned_end end),'closed_on',c.closed_on,'status',case when c.status<>'signed' then case when c.status='season_end' and c.closed_on=c.end_date then 'expired' else c.status end when c.season_id<>sid or closed is not null or least(c.end_date,cfg.planned_end)<=d then 'expired' when (league_market.player(s,c.player_id)->>'team') is distinct from c.team then 'transferred' when least(c.end_date,cfg.planned_end)-d<=3 then 'ending' else 'active' end) order by c.created_at desc,c.id),'[]'::jsonb) into history
 from league_contracts.contracts c where show_players and league_market.player(s,c.player_id) is not null;
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'player',o.player_id,'team',o.team,'duration',o.duration,'release_clause',o.release_clause,'kind',o.kind,'base',o.base_id,'created',o.created_on) order by o.created_at),'[]'::jsonb) into offers from league_contracts.offers o where o.season_id=sid and o.status='pending' and closed is null and (adm or (show_players and cap=o.team)) and (league_market.player(s,o.player_id)->>'team')=o.team;
 return jsonb_build_object('admin',adm,'can_approve',league_contracts.is_primary(adm),'one_step',league_contracts.is_primary(adm) and coalesce(cap='۸/۲',false),'captain',case when show_players then cap else null end,'season',sid,'today',d,'closed',closed,'planned_end',cfg.planned_end,'durations',league_contracts.durations(s),'history',history,'offers',offers);
end $$;

revoke all on function league_contracts.clause_amount(jsonb),league_contracts.dispatch_v52(jsonb,date,boolean,text,boolean,text,jsonb) from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
