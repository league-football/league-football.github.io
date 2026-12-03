-- V47: voluntary virtual sporting registrations. No real money, penalties, or eligibility restrictions.
create schema if not exists league_contracts;
revoke all on schema league_contracts from public,anon,authenticated;
grant usage on schema league_contracts to anon,authenticated;
create table league_contracts.seasons (
 season_id text primary key, planned_end date, closed_at date
);
create table league_contracts.contracts (
 id uuid primary key default gen_random_uuid(), season_id text not null,
 player_id text not null, team text not null, duration text not null check(duration in ('3','7','14','30','60','90','season')),
 start_date date not null, end_date date, status text not null default 'signed' check(status in ('signed','replaced','terminated','transferred','season_end')),
 closed_on date, created_at timestamptz not null default now(), check(end_date is null or end_date>start_date)
);
create unique index contracts_one_signed on league_contracts.contracts(season_id,player_id) where status='signed';
create table league_contracts.offers (
 id uuid primary key default gen_random_uuid(), season_id text not null, player_id text not null, team text not null,
 duration text not null check(duration in ('3','7','14','30','60','90','season')), base_id uuid references league_contracts.contracts(id),
 status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled')),
 created_on date not null, created_at timestamptz not null default now(), decided_on date
);
create unique index offers_one_pending on league_contracts.offers(season_id,player_id) where status='pending';
alter table league_contracts.seasons enable row level security;
alter table league_contracts.contracts enable row level security;
alter table league_contracts.offers enable row level security;
revoke all on all tables in schema league_contracts from public,anon,authenticated;
create function league_contracts.sid(s jsonb) returns text language sql immutable set search_path=pg_catalog as $$
 select coalesce(nullif(s#>>'{league,meta,seasonId}',''),'1405')
$$;
create function league_contracts.champion(s jsonb) returns boolean language sql immutable set search_path=pg_catalog as $$
 select coalesce(bool_or(case when t->>'points' ~ '^[0-9]+$' and s#>>'{league,meta,championTarget}' ~ '^[1-9][0-9]*$' then (t->>'points')::numeric >= (s#>>'{league,meta,championTarget}')::numeric else false end),false)
 from jsonb_array_elements(s#>'{league,teams}') t
$$;
create function league_contracts.durations(s jsonb) returns text[] language sql immutable set search_path=pg_catalog as $$
 select case when jsonb_array_length(s#>'{league,teams}')>=6 and league_contracts.sid(s)<>'1405' then array['30','60','90','season'] else array['3','7','14','season'] end
$$;
create function league_contracts.day_now() returns date language sql stable set search_path=pg_catalog as $$
 select (now() at time zone 'Asia/Tehran')::date
$$;
create function league_contracts.sync(s jsonb,d date) returns void language plpgsql set search_path=pg_catalog as $$
declare sid text:=league_contracts.sid(s); cfg league_contracts.seasons%rowtype;
begin
 insert into league_contracts.seasons(season_id) values(sid) on conflict do nothing;
 select * into cfg from league_contracts.seasons where season_id=sid;
 if cfg.closed_at is null and (league_contracts.champion(s) or cfg.planned_end<=d or exists(select 1 from league_seasons.archives a where a.season_id=sid)) then
   update league_contracts.seasons set closed_at=least(d,coalesce(planned_end,d)) where season_id=sid returning * into cfg;
 end if;
 if cfg.closed_at is not null then
   update league_contracts.contracts set status='season_end',closed_on=cfg.closed_at where season_id=sid and status='signed' and (end_date is null or end_date>cfg.closed_at);
   update league_contracts.offers set status='cancelled',decided_on=cfg.closed_at where season_id=sid and status='pending';
 end if;
 -- Existing transfer workflow remains authoritative; never move a player or change a budget here.
 update league_contracts.contracts c set status='transferred',closed_on=d where c.season_id=sid and c.status='signed' and (c.end_date is null or c.end_date>d)
 and (league_market.player(s,c.player_id)->>'team') is distinct from c.team;
 update league_contracts.offers o set status='cancelled',decided_on=d where o.season_id=sid and o.status='pending'
 and ((league_market.player(s,o.player_id)->>'team') is distinct from o.team);
 -- Persist natural expiry before issuing another contract.
 update league_contracts.contracts set status='season_end',closed_on=end_date where season_id=sid and status='signed' and end_date<=d;
end $$;
create function league_contracts.action_inner(s jsonb,d date,adm boolean,cap text,action text,payload jsonb) returns jsonb language plpgsql set search_path=pg_catalog as $$
declare sid text:=league_contracts.sid(s); cfg league_contracts.seasons%rowtype; p jsonb; pid text:=payload->>'player'; t text; dur text:=payload->>'duration'; o league_contracts.offers%rowtype; c league_contracts.contracts%rowtype; ending date; start_from date; idv uuid; new_end date;
begin
 if not coalesce(adm,false) and cap is null then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 perform league_contracts.sync(s,d);
 select * into cfg from league_contracts.seasons where season_id=sid;
 if action='plan' or action='close' then
   if not adm then raise exception 'فقط مدیر مجاز است.' using errcode='42501'; end if;
   if cfg.closed_at is not null then raise exception 'فصل بسته است.';end if;
   if action='close' then update league_contracts.seasons set closed_at=d where season_id=sid;
   else
     if payload->>'end' is not null then new_end:=(payload->>'end')::date; if new_end<=d then raise exception 'تاریخ پایان باید بعد از امروز باشد.';end if;end if;
     update league_contracts.seasons set planned_end=new_end where season_id=sid;
   end if;
   perform league_contracts.sync(s,d);return jsonb_build_object('ok',true);
 end if;
 if action='offer' then
   if cfg.closed_at is not null then raise exception 'فصل بسته است.';end if;
   p:=league_market.player(s,pid);t:=p->>'team';
   if p is null or t is null or not exists(select 1 from jsonb_array_elements(s#>'{league,teams}') x where x->>'name'=t) then raise exception 'بازیکن یا تیم معتبر نیست.';end if;
   if not adm and cap is distinct from t then raise exception 'فقط کاپیتان همان تیم مجاز است.' using errcode='42501';end if;
   if dur is null or not(dur=any(league_contracts.durations(s))) then raise exception 'مدت قرارداد مجاز نیست.';end if;
   select * into c from league_contracts.contracts x where x.season_id=sid and x.player_id=pid and x.status='signed';
   if found and c.end_date is null then raise exception 'قرارداد تا پایان فصل نیاز به تمدید ندارد.';end if;
   if exists(select 1 from league_contracts.offers x where x.season_id=sid and x.player_id=pid and x.status='pending') then raise exception 'پیشنهاد در انتظار وجود دارد.';end if;
   insert into league_contracts.offers(season_id,player_id,team,duration,base_id,created_on) values(sid,pid,t,dur,c.id,d) returning id into idv;
 elsif action in ('approve','reject','cancel') then
   select * into o from league_contracts.offers x where x.id=(payload->>'offer')::uuid and x.season_id=sid and x.status='pending' for update;
   if not found then raise exception 'پیشنهاد معتبر نیست.';end if;
   if action in ('approve','reject') and not adm or action='cancel' and not adm and cap is distinct from o.team then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
   if action='approve' then
     if cfg.closed_at is not null then raise exception 'فصل بسته است.';end if;
     if payload->'player_consent' is distinct from 'true'::jsonb or payload->'captain_consent' is distinct from 'true'::jsonb then raise exception 'رضایت بازیکن و کاپیتان لازم است.';end if;
     if (league_market.player(s,o.player_id)->>'team') is distinct from o.team then raise exception 'عضویت بازیکن تغییر کرده است.';end if;
     if not(o.duration=any(league_contracts.durations(s))) then raise exception 'مدت مجاز نیست.';end if;
     select * into c from league_contracts.contracts x where x.season_id=sid and x.player_id=o.player_id and x.status='signed' for update;
     if c.id is distinct from o.base_id then raise exception 'قرارداد قبلی تغییر کرده است؛ پیشنهاد جدید لازم است.';end if;
     start_from:=coalesce(c.end_date,d);
     ending:=case when o.duration='season' then cfg.planned_end else least(start_from+o.duration::int,coalesce(cfg.planned_end,start_from+o.duration::int)) end;
     if ending is not null and (ending<=d or c.id is not null and ending<=c.end_date) then raise exception 'تمدید نمی‌تواند پایان قرارداد را افزایش دهد.';end if;
     if c.id is not null then update league_contracts.contracts set status='replaced',closed_on=d where id=c.id;end if;
     insert into league_contracts.contracts(season_id,player_id,team,duration,start_date,end_date) values(sid,o.player_id,o.team,o.duration,d,ending) returning id into idv;
     update league_contracts.offers set status='approved',decided_on=d where id=o.id;
   else update league_contracts.offers set status=case when action='reject' then 'rejected' else 'cancelled' end,decided_on=d where id=o.id;end if;
 elsif action='terminate' then
   if not adm then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
   if payload->'player_consent' is distinct from 'true'::jsonb then raise exception 'درخواست یا رضایت بازیکن لازم است.';end if;
   update league_contracts.contracts set status='terminated',closed_on=d where season_id=sid and player_id=pid and status='signed' returning id into idv;
   if not found then raise exception 'قرارداد فعال وجود ندارد.';end if;
   update league_contracts.offers set status='cancelled',decided_on=d where season_id=sid and player_id=pid and status='pending';
 else raise exception 'عملیات نامعتبر.';end if;
 return jsonb_build_object('ok',true,'id',idv);
end $$;
create function league_contracts.get_view() returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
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
 return jsonb_build_object('admin',adm,'captain',case when show_players then cap else null end,'season',sid,'today',d,'closed',closed,'planned_end',cfg.planned_end,'durations',league_contracts.durations(s),'history',history,'offers',offers);
end $$;
create function league_contracts.act(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare s jsonb; adm boolean; cap text; result jsonb;
begin
 if auth.uid() is null then raise exception 'ورود لازم است.' using errcode='42501';end if;
 select coalesce(r.admin,false),r.captain_team into adm,cap from league_ops.role_info() r;
 if not coalesce(adm,false) and cap is null then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 select state into s from league_private.snapshot where id=1 for update;
 if not coalesce(adm,false) and coalesce(s->>'publishPlayers','false')<>'true' then raise exception 'پرونده بازیکنان منتشر نشده است.' using errcode='42501';end if;
 return league_contracts.action_inner(s,league_contracts.day_now(),coalesce(adm,false),cap,action,payload);
end $$;
create function league_contracts.on_snapshot() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform league_contracts.sync(new.state,league_contracts.day_now());return new;
end $$;
create trigger league_contracts_snapshot after update of state on league_private.snapshot for each row execute function league_contracts.on_snapshot();
create function public.league_contracts_view() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_contracts.get_view() $$;
create function public.league_contracts_action(action text,payload jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_contracts.act(action,payload) $$;
revoke all on all functions in schema league_contracts from public,anon,authenticated;
grant execute on function league_contracts.get_view() to anon,authenticated;
grant execute on function league_contracts.act(text,jsonb) to authenticated;
revoke all on function public.league_contracts_view(),public.league_contracts_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_contracts_view() to anon,authenticated;
grant execute on function public.league_contracts_action(text,jsonb) to authenticated;
notify pgrst,'reload schema';
