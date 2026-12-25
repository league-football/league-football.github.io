-- PROPOSAL ONLY: official closure notices and season-specific contract calendar.
-- No free-text interpretation; the official news write and exclusions share one DB transaction.
begin;
create table league_contracts.closure_announcements_v1(
 news_id text primary key check(news_id ~ '^news:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
 season_id text not null references league_seasons.season_registry(season_id),
 closure_dates date[] not null check(cardinality(closure_dates) between 1 and 31),
 reason text not null check(char_length(reason) between 3 and 500),
 actor uuid not null, snapshot_revision bigint not null, published_at timestamptz not null default now()
);
create table league_contracts.closure_calendar_v1(
 season_id text not null references league_seasons.season_registry(season_id),
 closed_date date not null, first_news_id text not null references league_contracts.closure_announcements_v1(news_id),
 primary key(season_id,closed_date)
);
create table league_contracts.closure_contract_adjustments_v1(
 contract_id uuid not null references league_contracts.contracts(id),
 season_id text not null, closed_date date not null, old_end date not null, new_end date not null check(new_end>old_end),
 primary key(contract_id,closed_date),
 foreign key(season_id,closed_date) references league_contracts.closure_calendar_v1(season_id,closed_date)
);
alter table league_contracts.closure_announcements_v1 enable row level security;
alter table league_contracts.closure_calendar_v1 enable row level security;
alter table league_contracts.closure_contract_adjustments_v1 enable row level security;
revoke all on league_contracts.closure_announcements_v1,league_contracts.closure_calendar_v1,league_contracts.closure_contract_adjustments_v1 from public,anon,authenticated,service_role;

-- Keep existing weekday exclusions and prior known holiday dates; only add explicit dates.
create function league_contracts.is_counted_day(sid text,d date) returns boolean language sql stable strict set search_path=pg_catalog as $$
 select league_contracts.is_counted_day(d) and not exists(select 1 from league_contracts.closure_calendar_v1 x where x.season_id=sid and x.closed_date=d)
$$;
create function league_contracts.counted_end(sid text,start_day date,n integer) returns date language plpgsql stable strict set search_path=pg_catalog as $$
declare d date:=start_day; remaining integer:=n;
begin
 if n<0 or n>3660 then raise exception 'مدت قرارداد نامعتبر است.';end if;
 while remaining>0 loop
  if league_contracts.is_counted_day(sid,d) then remaining:=remaining-1;end if;
  d:=d+1;
 end loop;
 return d;
end $$;
create function league_contracts.counted_days_remaining(sid text,start_day date,end_day date) returns integer language sql stable strict set search_path=pg_catalog as $$
 select count(*)::integer from generate_series(0,greatest(-1,end_day-start_day-1)) n where league_contracts.is_counted_day(sid,start_day+n)
$$;
revoke all on function league_contracts.is_counted_day(text,date),league_contracts.counted_end(text,date,integer),league_contracts.counted_days_remaining(text,date,date) from public,anon,authenticated,service_role;

-- A new week means five ordinary league days (Thu/Fri already excluded).
-- Old numeric day terms retain their original meaning; this conversion applies only to
-- newly supported identifiers. Additional official closures pause the countdown.
create function league_contracts.term_count_days(duration text) returns integer language sql immutable strict set search_path=pg_catalog as $$
 select case when duration in ('21','28','35','42','49','56') then duration::integer*5/7 else duration::integer end
$$;
revoke all on function league_contracts.term_count_days(text) from public,anon,authenticated,service_role;

-- Re-declare installed functions retaining approval and renewal mechanisms, with explicit calendar season and nominal-week conversion.
CREATE OR REPLACE FUNCTION league_contracts.action_inner(s jsonb, d date, adm boolean, cap text, action text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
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
     ending:=case when o.duration='season' then cfg.planned_end else least(league_contracts.counted_end(sid,start_from,league_contracts.term_count_days(o.duration)),coalesce(cfg.planned_end,league_contracts.counted_end(sid,start_from,league_contracts.term_count_days(o.duration)))) end;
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
end $function$;
CREATE OR REPLACE FUNCTION league_contracts.get_view_legacy_v1()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare s jsonb; sid text; d date:=league_contracts.day_now(); adm boolean:=false; cap text; cfg league_contracts.seasons%rowtype; closed date; history jsonb; offers jsonb; show_players boolean;
begin
 select state into s from league_private.snapshot where id=1;
 select coalesce(r.admin,false),r.captain_team into adm,cap from league_ops.role_info() r;
 adm:=coalesce(adm,false);sid:=league_contracts.sid(s);
 select * into cfg from league_contracts.seasons where season_id=sid;
 closed:=coalesce(cfg.closed_at,case when cfg.planned_end<=d then cfg.planned_end when league_contracts.champion(s) or exists(select 1 from league_seasons.archives a where a.season_id=sid) then d else null end);
 show_players:=adm or coalesce(s->>'publishPlayers','false')='true';
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'player',c.player_id,'team',c.team,'season',c.season_id,'duration',c.duration,'release_clause',c.release_clause,'start',c.start_date,'calendar_rule',(c.duration<>'season' and (c.start_date>=date '2026-12-05' or exists(select 1 from league_contracts.calendar_adjustments ca where ca.contract_id=c.id))),'count_start',case when (c.duration<>'season' and (c.start_date>=date '2026-12-05' or exists(select 1 from league_contracts.calendar_adjustments ca where ca.contract_id=c.id))) and league_contracts.counted_end(c.season_id,c.start_date,1)-1 < least(c.end_date,c.closed_on,case when c.season_id=sid then cfg.planned_end end,case when c.season_id=sid then closed end) then league_contracts.counted_end(c.season_id,c.start_date,1)-1 else null end,'valid_through',case when c.duration<>'season' and least(c.end_date,c.closed_on,case when c.season_id=sid then cfg.planned_end end,case when c.season_id=sid then closed end)>c.start_date then least(c.end_date,c.closed_on,case when c.season_id=sid then cfg.planned_end end,case when c.season_id=sid then closed end)-1 else null end,'end',least(c.end_date,case when c.season_id=sid then cfg.planned_end end),'remaining_days',case when c.duration<>'season' and c.status='signed' and c.season_id=sid and closed is null and (league_market.player(s,c.player_id)->>'team')=c.team then league_contracts.counted_days_remaining(c.season_id,greatest(d,c.start_date),least(c.end_date,cfg.planned_end)) else null end,'closed_on',c.closed_on,'status',case when c.status<>'signed' then case when c.status='season_end' and c.closed_on=c.end_date then 'expired' else c.status end when c.season_id<>sid or closed is not null or least(c.end_date,cfg.planned_end)<=d then 'expired' when (league_market.player(s,c.player_id)->>'team') is distinct from c.team then 'transferred' when (case when c.duration='season' then least(c.end_date,cfg.planned_end)-d else league_contracts.counted_days_remaining(c.season_id,greatest(d,c.start_date),least(c.end_date,cfg.planned_end)) end)<=3 then 'ending' else 'active' end) order by c.created_at desc,c.id),'[]'::jsonb) into history
 from league_contracts.contracts c where show_players and league_market.player(s,c.player_id) is not null;
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'player',o.player_id,'team',o.team,'duration',o.duration,'release_clause',o.release_clause,'kind',o.kind,'base',o.base_id,'created',o.created_on) order by o.created_at),'[]'::jsonb) into offers from league_contracts.offers o where o.season_id=sid and o.status='pending' and closed is null and (adm or (show_players and cap=o.team)) and (league_market.player(s,o.player_id)->>'team')=o.team;
 return jsonb_build_object('admin',adm,'can_approve',league_contracts.is_primary(adm),'one_step',league_contracts.is_primary(adm) and coalesce(cap='۸/۲',false),'captain',case when show_players then cap else null end,'season',sid,'today',d,'closed',closed,'planned_end',cfg.planned_end,'durations',league_contracts.durations(s),'history',history,'offers',offers);
end $function$;

create function league_contracts.apply_closure_news_v1() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare item jsonb; prior jsonb; meta jsonb; sid text; season_start date; season_end date; news_key text; why text;
 days date[]; d date; sid_now text; status_now text; c record; new_end date; existing league_contracts.closure_announcements_v1%rowtype;
begin
 if new.id<>1 or old.state->'news' is not distinct from new.state->'news' then return new;end if;
 if jsonb_typeof(new.state->'news') is distinct from 'array' then return new;end if;
 for item in select value from jsonb_array_elements(new.state->'news') loop
  meta:=item->'closure';news_key:=item->>'news_id';
  if news_key is not null then
   select value into prior from jsonb_array_elements(case when jsonb_typeof(old.state->'news')='array' then old.state->'news' else '[]'::jsonb end) where value->>'news_id'=news_key limit 1;
  else prior:=null;end if;
  if prior->'closure' is not null and prior->'closure' is distinct from meta then raise exception 'تاریخ‌های رسمی تعطیلی منتشرشده قابل تغییر نیستند.' using errcode='22023';end if;
  if prior->'closure' is not null and prior->'closure' is not distinct from meta and item->>'category' is not distinct from prior->>'category' then continue;end if;
  if meta is null and item->>'category' is distinct from 'تعطیلی رسمی' then continue;end if;
  if not league_seasons.core_manager() then raise exception 'Verified active manager required' using errcode='42501';end if;
  if item->>'category' is distinct from 'تعطیلی رسمی' or jsonb_typeof(meta) is distinct from 'object'
    or news_key is null or news_key !~ '^news:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or char_length(btrim(coalesce(item->>'title','')))<1 or char_length(btrim(coalesce(item->>'text','')))<1
    or jsonb_typeof(meta->'dates') is distinct from 'array' or jsonb_array_length(meta->'dates') not between 1 and 31
    or jsonb_typeof(meta->'reason') is distinct from 'string' then raise exception 'خبر تعطیلی رسمی به تاریخ دقیق و دلیل نیاز دارد.' using errcode='22023';end if;
  why:=btrim(meta->>'reason');sid:=meta->>'seasonId';
  if char_length(why) not between 3 and 500 or sid is null then raise exception 'دلیل یا فصل تعطیلی نامعتبر است.' using errcode='22023';end if;
  if exists(select 1 from jsonb_array_elements(meta->'dates') e where jsonb_typeof(e)<>'string' or e#>>'{}' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then raise exception 'تاریخ تعطیلی باید دقیق باشد.' using errcode='22023';end if;
  select array_agg(distinct v::date order by v::date) into days from jsonb_array_elements_text(meta->'dates') v;
  if cardinality(days)<>jsonb_array_length(meta->'dates') then raise exception 'تاریخ تعطیلی تکراری است.' using errcode='22023';end if;
  select p.season_id,r.status,r.start_date into sid_now,status_now,season_start from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton for update of p;
  if not found or sid_now is distinct from sid or status_now<>'active' or league_contracts.sid(new.state) is distinct from sid
    then raise exception 'تعطیلی رسمی فقط برای فصل فعال قابل ثبت است.' using errcode='22023';end if;
  select planned_end into season_end from league_contracts.seasons where season_id=sid;
  if exists(select 1 from unnest(days) x where x<season_start or x>league_contracts.day_now()+366 or (season_end is not null and x>=season_end)) then raise exception 'تاریخ تعطیلی خارج از بازه فصل است.' using errcode='22023';end if;
  select * into existing from league_contracts.closure_announcements_v1 where news_id=news_key;
  if found then
   if existing.season_id is distinct from sid or existing.closure_dates is distinct from days or existing.reason is distinct from why then raise exception 'خبر تعطیلی ثبت شده تغییر نمی‌کند.' using errcode='22023';end if;
   continue;
  end if;
  if (select count(*) from jsonb_array_elements(new.state->'news') x where x->>'news_id'=news_key)<>1 then raise exception 'شناسه خبر تکراری است.' using errcode='22023';end if;
  insert into league_contracts.closure_announcements_v1(news_id,season_id,closure_dates,reason,actor,snapshot_revision) values(news_key,sid,days,why,auth.uid(),new.revision);
  foreach d in array days loop
   -- Weekend/already-excluded dates are recorded too, but never extend any contract twice.
   if exists(select 1 from league_contracts.closure_calendar_v1 v where v.season_id=sid and v.closed_date=d) then continue;end if;
   insert into league_contracts.closure_calendar_v1(season_id,closed_date,first_news_id) values(sid,d,news_key);
   if not league_contracts.is_counted_day(d) then continue;end if;
   for c in select a.id,a.end_date from league_contracts.contracts a where a.season_id=sid and a.status='signed'
    and a.duration<>'season' and a.closed_on is null and a.end_date>league_contracts.day_now()
    and d>=a.start_date and d<a.end_date and (league_market.player(new.state,a.player_id)->>'team')=a.team
    for update loop
    -- Increment the old exclusive end by one eligible day; preserve renewals and existing accumulated duration.
    new_end:=least(league_contracts.counted_end(sid,c.end_date,1),season_end);
    if new_end>c.end_date then
     update league_contracts.contracts set end_date=new_end where id=c.id;
     insert into league_contracts.closure_contract_adjustments_v1(contract_id,season_id,closed_date,old_end,new_end) values(c.id,sid,d,c.end_date,new_end);
    end if;
   end loop;
  end loop;
 end loop;
 return new;
end $$;
revoke all on function league_contracts.apply_closure_news_v1() from public,anon,authenticated,service_role;
create trigger league_contract_closure_news_v1 after update of state on league_private.snapshot
 for each row execute function league_contracts.apply_closure_news_v1();
commit;

