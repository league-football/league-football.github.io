-- Official sporting records. Missing measurements are never replaced with zero.
create table if not exists league_insights.sport_records(
 season_id text not null, kind text not null check(kind in ('league_champion','cup_champion','top_scorer','best_player','fair_play','assists','appearances','team_honor')),
 subject_id text not null, subject_type text not null check(subject_type in ('team','player')),
 amount integer check(amount between 0 and 10000), earned_date date,
 actor uuid not null, updated_at timestamptz not null default now(), reason text not null check(char_length(reason) between 3 and 500),
 primary key(season_id,kind,subject_id),
 check(kind not in ('assists','appearances') or amount is not null)
);
alter table league_insights.sport_records enable row level security;
revoke all on league_insights.sport_records from public,anon,authenticated;
create table if not exists league_insights.sport_record_audit(
 id bigint generated always as identity primary key, actor uuid not null, changed_at timestamptz not null default now(), old_record jsonb, new_record jsonb not null
);
alter table league_insights.sport_record_audit enable row level security;
revoke all on league_insights.sport_record_audit from public,anon,authenticated;
create or replace function league_insights.sport_view()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_insights as $$
declare s jsonb; current_season text; public_players boolean; records jsonb; transfers jsonb;
begin
 select state into s from league_private.snapshot where id=1;
 current_season:=coalesce(s#>>'{league,meta,seasonId}','1405');
 public_players:=coalesce(s->>'publishPlayers','false')='true';
 select coalesce(jsonb_agg(jsonb_build_object('season',r.season_id,'kind',r.kind,'subject_id',r.subject_id,'subject_type',r.subject_type,'amount',r.amount,'date',r.earned_date,'name',case when r.subject_type='team' then r.subject_id else coalesce(s->'profiles'->r.subject_id->>'name',p->>'name') end) order by r.season_id desc,r.earned_date desc nulls last,r.kind,r.subject_id),'[]') into records
 from league_insights.sport_records r
 left join lateral (select value p from jsonb_array_elements(league_insights.arr(s#>'{league,players}')) where value->>'id'=r.subject_id limit 1) x on r.subject_type='player'
 where r.subject_type='team' or ((public_players or league_insights.is_admin()) and x.p is not null);
 select coalesce(jsonb_agg(jsonb_build_object('player_id',r.player_id,'name',r.player_name,'seller',r.seller,'buyer',r.buyer,'price',r.price,'date',r.updated_at) order by r.price desc,r.updated_at desc),'[]') into transfers
 from (select * from league_market.requests where status='completed' order by price desc,updated_at desc limit 100) r
 where (public_players or league_insights.is_admin()) and exists(select 1 from jsonb_array_elements(league_insights.arr(s#>'{league,players}')) p where p->>'id'=r.player_id);
 return jsonb_build_object('current_season',current_season,'records',records,'transfers',transfers);
end $$;
create or replace function league_insights.sport_record(payload jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,league_insights as $$
declare s jsonb; sid text; k text; subject text; typ text; a integer; d date; why text; oldrow jsonb; newrow jsonb;
begin
 if not league_insights.is_admin() then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
 select state into s from league_private.snapshot where id=1 for update;
 sid:=coalesce(payload->>'season','');k:=coalesce(payload->>'kind','');subject:=coalesce(payload->>'subject_id','');why:=btrim(coalesce(payload->>'reason',''));
 if sid<>coalesce(s#>>'{league,meta,seasonId}','1405') and not exists(select 1 from league_seasons.archives where season_id=sid) then raise exception 'فصل معتبر نیست.';end if;
 if k not in ('league_champion','cup_champion','top_scorer','best_player','fair_play','assists','appearances','team_honor') or char_length(why) not between 3 and 500 then raise exception 'نوع رکورد یا دلیل معتبر نیست.';end if;
 typ:=case when k in ('league_champion','cup_champion','fair_play','team_honor') then 'team' else 'player' end;
 if typ='team' and not exists(select 1 from jsonb_array_elements(league_insights.arr(s#>'{league,teams}')) t where t->>'name'=subject) then raise exception 'تیم معتبر نیست.';end if;
 if typ='player' and not exists(select 1 from jsonb_array_elements(league_insights.arr(s#>'{league,players}')) p where p->>'id'=subject) then raise exception 'بازیکن معتبر نیست.';end if;
 if coalesce(payload->>'amount','')<>'' then
  if (payload->>'amount')!~'^[0-9]{1,5}$' then raise exception 'مقدار معتبر نیست.';end if;a:=(payload->>'amount')::integer;
  if a>10000 then raise exception 'مقدار معتبر نیست.';end if;
 end if;
 if k in ('assists','appearances') and a is null then raise exception 'مقدار رسمی ثبت نشده است.';end if;
 if coalesce(payload->>'date','')<>'' then
  if (payload->>'date')!~'^\d{4}-\d{2}-\d{2}$' then raise exception 'تاریخ معتبر نیست.';end if;d:=(payload->>'date')::date;
  if d>(now() at time zone 'Asia/Tehran')::date then raise exception 'تاریخ کسب افتخار نمی‌تواند در آینده باشد.';end if;
 end if;
 if payload->'confirmed' is distinct from 'true'::jsonb then raise exception 'تأیید رسمی لازم است.';end if;
 if k in ('league_champion','cup_champion') and exists(select 1 from league_insights.sport_records r where r.season_id=sid and r.kind=k and r.subject_id<>subject) then raise exception 'قهرمان این فصل قبلاً ثبت شده؛ اصلاح آن نیازمند بررسی جداگانه است.';end if;
 select to_jsonb(r) into oldrow from league_insights.sport_records r where r.season_id=sid and r.kind=k and r.subject_id=subject;
 insert into league_insights.sport_records(season_id,kind,subject_id,subject_type,amount,earned_date,actor,reason) values(sid,k,subject,typ,a,d,auth.uid(),why)
 on conflict(season_id,kind,subject_id) do update set amount=excluded.amount,earned_date=excluded.earned_date,actor=excluded.actor,reason=excluded.reason,updated_at=now() returning to_jsonb(sport_records.*) into newrow;
 if oldrow is null or oldrow-'updated_at' is distinct from newrow-'updated_at' then insert into league_insights.sport_record_audit(actor,old_record,new_record) values(auth.uid(),oldrow,newrow);end if;
 return league_insights.sport_view();
end $$;
revoke all on function league_insights.sport_view(),league_insights.sport_record(jsonb) from public,anon,authenticated;
grant execute on function league_insights.sport_view() to anon,authenticated;
grant execute on function league_insights.sport_record(jsonb) to authenticated;
create or replace function public.league_sport_records() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_insights.sport_view() $$;
create or replace function public.league_sport_record(payload jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_insights.sport_record(payload) $$;
revoke all on function public.league_sport_records(),public.league_sport_record(jsonb) from public,anon,authenticated;
grant execute on function public.league_sport_records() to anon,authenticated;
grant execute on function public.league_sport_record(jsonb) to authenticated;
-- A missing kickoff time must not allow editing on the day of a match.
create or replace function league_ops.before_kickoff(m jsonb) returns boolean language plpgsql stable set search_path=pg_catalog as $$
declare dt date; tm text;
begin
 if m->>'status'<>'scheduled' or m->>'date'!~'^\d{4}-\d{2}-\d{2}$' then return false;end if;
 dt:=(m->>'date')::date;tm:=m->>'kickoffTime';
 if tm~'^([01]\d|2[0-3]):[0-5]\d$' then return now()<(dt::text||'T'||tm||':00+03:30')::timestamptz;end if;
 return dt>(now() at time zone 'Asia/Tehran')::date;
exception when others then return false;
end $$;
