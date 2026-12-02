-- Staged migration: independent referee role, private attendance and lineup data.
create schema if not exists league_ops;
revoke all on schema league_ops from public,anon,authenticated;
grant usage on schema league_ops to authenticated;
create table if not exists league_ops.referees(user_id uuid primary key,label text not null check(char_length(label) between 2 and 60),created_at timestamptz not null default now());
create table if not exists league_ops.assignments(fixture_id text primary key,referee uuid not null references league_ops.referees(user_id),assigned_by uuid not null,updated_at timestamptz not null default now());
create table if not exists league_ops.eligibility(fixture_id text not null,team text not null,player_id text not null,eligible boolean not null,actor uuid not null,updated_at timestamptz not null default now(),primary key(fixture_id,team,player_id));
create table if not exists league_ops.attendance(fixture_id text not null,team text not null,player_id text not null,status text not null check(status in ('present','absent','unknown')),actor uuid not null,updated_at timestamptz not null default now(),primary key(fixture_id,team,player_id));
create table if not exists league_ops.lineups(fixture_id text not null,team text not null,players jsonb not null,actor uuid not null,updated_at timestamptz not null default now(),primary key(fixture_id,team));
create table if not exists league_ops.reports(id uuid primary key default gen_random_uuid(),fixture_id text not null,referee uuid not null,fixture_snapshot jsonb not null,home_score int not null check(home_score between 0 and 99),away_score int not null check(away_score between 0 and 99),body text not null check(char_length(body)<=1500),status text not null default 'pending' check(status in ('pending','approved','rejected')),decision text,reviewed_by uuid,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(fixture_id,referee));
alter table league_ops.referees enable row level security;
alter table league_ops.assignments enable row level security;
alter table league_ops.eligibility enable row level security;
alter table league_ops.attendance enable row level security;
alter table league_ops.lineups enable row level security;
alter table league_ops.reports enable row level security;
revoke all on all tables in schema league_ops from public,anon,authenticated;
create or replace function league_ops.arr(v jsonb) returns jsonb language sql immutable set search_path=pg_catalog as $$ select case when jsonb_typeof(v)='array' then v else '[]'::jsonb end $$;
create or replace function league_ops.role_info()
returns table(uid uuid,admin boolean,captain_team text,referee boolean)
language sql stable security definer set search_path=pg_catalog,league_ops as $$
 select u.id,(coalesce(u.raw_app_meta_data->>'league_admin','false')='true' and coalesce(auth.jwt()->'app_metadata'->>'league_admin','false')='true'),c.team,
 (r.user_id is not null and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true' and c.team is null)
 from auth.users u left join league_market.captain_accounts c on c.user_id=u.id left join league_ops.referees r on r.user_id=u.id where u.id=auth.uid() and u.email_confirmed_at is not null
$$;
create or replace function league_ops.player_team(s jsonb,pid text) returns text language sql immutable set search_path=pg_catalog,league_ops as $$
 select case when coalesce(s->'profiles'->pid->>'team',p->>'team')=p->>'team' then p->>'team' else null end
 from jsonb_array_elements(league_ops.arr(s#>'{league,players}')) p where p->>'id'=pid limit 1
$$;
create or replace function league_ops.fixture_key(m jsonb) returns jsonb language sql immutable set search_path=pg_catalog as $$
 select jsonb_build_object('id',m->'id','home',m->'home','away',m->'away','date',m->'date','slot',m->'slot','type',m->'type','stage',m->'stage','kickoffTime',m->'kickoffTime')
$$;
create or replace function league_ops.before_kickoff(m jsonb) returns boolean language plpgsql stable set search_path=pg_catalog as $$
declare dt date; tm text;
begin
 if m->>'status'<>'scheduled' or m->>'date'!~'^\d{4}-\d{2}-\d{2}$' then return false;end if;
 dt:=(m->>'date')::date;tm:=m->>'kickoffTime';
 if tm~'^([01]\d|2[0-3]):[0-5]\d$' then return now()<(dt::text||'T'||tm||':00+03:30')::timestamptz;end if;
 return dt>=(now() at time zone 'Asia/Tehran')::date;
exception when others then return false;
end $$;
create or replace function league_ops.report_time(m jsonb) returns boolean language plpgsql stable set search_path=pg_catalog as $$
declare dt date; tm text;
begin
 if m->>'status'<>'scheduled' or m->>'date'!~'^\d{4}-\d{2}-\d{2}$' then return false;end if;
 dt:=(m->>'date')::date;tm:=m->>'kickoffTime';
 if tm~'^([01]\d|2[0-3]):[0-5]\d$' then return now()>=(dt::text||'T'||tm||':00+03:30')::timestamptz;end if;
 return dt<=(now() at time zone 'Asia/Tehran')::date;
exception when others then return false;
end $$;
create or replace function league_ops.role_view() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_ops as $$
declare a record;
begin
 select * into a from league_ops.role_info();
 return jsonb_build_object('admin',coalesce(a.admin,false),'captain_team',a.captain_team,'referee',coalesce(a.referee,false));
end $$;
create or replace function league_ops.view_ops() returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_ops as $$
declare a record;s jsonb; fs jsonb; ids text[]; roster jsonb;
begin
 select * into a from league_ops.role_info();
 if a.uid is null or (not a.admin and a.captain_team is null and not a.referee) then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 select state into s from league_private.snapshot where id=1;
 select coalesce(jsonb_agg(x order by x->>'date',x->>'slot'),'[]'::jsonb),array_agg(x->>'id') into fs,ids from (
 select league_ops.fixture_key(m)||jsonb_build_object('status',m->'status','homeScore',m->'homeScore','awayScore',m->'awayScore','can_edit',league_ops.before_kickoff(m),'can_report',league_ops.report_time(m)) x
 from jsonb_array_elements(league_ops.arr(s#>'{league,weeklyFixtures}')) m
 where a.admin or a.captain_team in (m->>'home',m->>'away') or (a.referee and exists(select 1 from league_ops.assignments j where j.fixture_id=m->>'id' and j.referee=a.uid))
 ) q;
 select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',coalesce(s->'profiles'->(p->>'id')->>'name',p->>'name'),'team',league_ops.player_team(s,p->>'id'),'position',coalesce(s->'profiles'->(p->>'id')->>'position',p->>'position'))),'[]'::jsonb) into roster
 from jsonb_array_elements(league_ops.arr(s#>'{league,players}')) p where league_ops.player_team(s,p->>'id') is not null and (a.admin or league_ops.player_team(s,p->>'id')=a.captain_team);
 return jsonb_build_object('admin',a.admin,'captain_team',a.captain_team,'referee',a.referee,'fixtures',fs,'players',roster,
 'referees',case when a.admin then (select coalesce(jsonb_agg(jsonb_build_object('id',r.user_id,'label',r.label,'confirmed',u.email_confirmed_at is not null)),'[]') from league_ops.referees r join auth.users u on u.id=r.user_id) else '[]'::jsonb end,
 'assignments',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',j.fixture_id,'referee',j.referee)),'[]') from league_ops.assignments j where a.admin or (a.referee and j.referee=a.uid)),
 'eligibility',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',e.fixture_id,'team',e.team,'player_id',e.player_id,'eligible',e.eligible)),'[]') from league_ops.eligibility e where e.fixture_id=any(ids) and (a.admin or e.team=a.captain_team)),
 'attendance',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',p.fixture_id,'team',p.team,'player_id',p.player_id,'status',p.status)),'[]') from league_ops.attendance p where p.fixture_id=any(ids) and (a.admin or p.team=a.captain_team)),
 'lineups',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',l.fixture_id,'team',l.team,'players',l.players,'updated_at',l.updated_at)),'[]') from league_ops.lineups l where l.fixture_id=any(ids) and (a.admin or l.team=a.captain_team)),
 'reports',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'fixture_id',r.fixture_id,'home_score',r.home_score,'away_score',r.away_score,'body',r.body,'status',r.status,'decision',r.decision,'updated_at',r.updated_at,'referee_label',(select label from league_ops.referees f where f.user_id=r.referee)) order by r.updated_at desc),'[]') from league_ops.reports r where a.admin or (a.referee and r.referee=a.uid)));
end $$;
create or replace function league_ops.act_ops(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare a record;s league_private.snapshot%rowtype;m jsonb;fid text;pid text;t text;v text;rid uuid;refid uuid;roster jsonb;item jsonb;seen text[]:='{}';starters int:=0;h int;aw int;report league_ops.reports%rowtype;n jsonb;reason text;
begin
 select * into a from league_ops.role_info();
 if a.uid is null or (not a.admin and a.captain_team is null and not a.referee) then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 if payload is null or jsonb_typeof(payload)<>'object' or pg_column_size(payload)>50000 then raise exception 'داده معتبر نیست.';end if;
 select * into s from league_private.snapshot where id=1 for update;
 fid:=payload->>'fixture_id';pid:=payload->>'player_id';t:=payload->>'team';
 if action='register_referee' then
  if not a.admin then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
  v:=btrim(coalesce(payload->>'label',''));
  if char_length(v) not between 2 and 60 then raise exception 'نام رسمی داور معتبر نیست.';end if;
  select u.id into refid from auth.users u where lower(u.email)=lower(btrim(coalesce(payload->>'email',''))) and (u.email_confirmed_at is not null or u.invited_at is not null) and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true' and not exists(select 1 from league_market.captain_accounts c where c.user_id=u.id);
  if refid is null then raise exception 'حساب دعوت‌شده یا تأییدشده مستقل داور یافت نشد.';end if;
  insert into league_ops.referees(user_id,label) values(refid,v) on conflict(user_id) do update set label=excluded.label;
  return league_ops.view_ops();
 end if;
 if action='decide_report' then
  if not a.admin then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
  rid:=(payload->>'report_id')::uuid;select * into report from league_ops.reports where id=rid for update;
  if not found or report.status<>'pending' then raise exception 'گزارش در انتظار بررسی یافت نشد.';end if;fid:=report.fixture_id;
 end if;
 select value into m from jsonb_array_elements(league_ops.arr(s.state#>'{league,weeklyFixtures}')) where value->>'id'=fid limit 1;
 if m is null then raise exception 'مسابقه یافت نشد.';end if;
 if action='assign_referee' then
  if not a.admin then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
  if m->>'status'<>'scheduled' or exists(select 1 from league_ops.reports where fixture_id=fid and status='pending') then raise exception 'تخصیص داور برای این بازی قابل تغییر نیست.';end if;
  refid:=(payload->>'referee_id')::uuid;
  if not exists(select 1 from league_ops.referees r join auth.users u on u.id=r.user_id where r.user_id=refid and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true' and not exists(select 1 from league_market.captain_accounts c where c.user_id=u.id)) then raise exception 'داور معتبر نیست.';end if;
  insert into league_ops.assignments(fixture_id,referee,assigned_by) values(fid,refid,a.uid) on conflict(fixture_id) do update set referee=excluded.referee,assigned_by=excluded.assigned_by,updated_at=now();
 elsif action='eligibility' then
  if not a.admin then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
  if not league_ops.before_kickoff(m) or t is null or t not in (m->>'home',m->>'away') or league_ops.player_team(s.state,pid) is distinct from t or jsonb_typeof(payload->'eligible') is distinct from 'boolean' then raise exception 'بازیکن یا وضعیت صلاحیت معتبر نیست.';end if;
  insert into league_ops.eligibility values(fid,t,pid,(payload->>'eligible')::boolean,a.uid,now()) on conflict(fixture_id,team,player_id) do update set eligible=excluded.eligible,actor=excluded.actor,updated_at=now();
 elsif action in ('attendance','lineup') then
  if a.captain_team is null or a.captain_team not in (m->>'home',m->>'away') or not league_ops.before_kickoff(m) then raise exception 'فقط کاپیتان همان تیم پیش از بازی مجاز است.' using errcode='42501';end if;
  t:=a.captain_team;
  if action='attendance' then
   v:=payload->>'status';if pid is null or league_ops.player_team(s.state,pid) is distinct from t or v is null or v not in ('present','absent','unknown') then raise exception 'بازیکن یا وضعیت حضور معتبر نیست.';end if;
   if v='absent' and exists(select 1 from league_ops.lineups l cross join lateral jsonb_array_elements(l.players) x where l.fixture_id=fid and l.team=t and x->>'id'=pid) then raise exception 'ابتدا بازیکن را از ترکیب خارج کنید.';end if;
   insert into league_ops.attendance values(fid,t,pid,v,a.uid,now()) on conflict(fixture_id,team,player_id) do update set status=excluded.status,actor=excluded.actor,updated_at=now();
  else
   roster:=payload->'players';if jsonb_typeof(roster) is distinct from 'array' or jsonb_array_length(roster)>30 then raise exception 'ترکیب معتبر نیست.';end if;
   for item in select value from jsonb_array_elements(roster) loop
    pid:=item->>'id';if pid is null or pid=any(seen) or league_ops.player_team(s.state,pid) is distinct from t or coalesce(item->>'role','') not in ('starter','bench') or coalesce(item->>'position','') not in ('gk','def','mid','att') then raise exception 'بازیکن، پست یا نقش تکراری یا نامعتبر است.';end if;
    if not exists(select 1 from league_ops.eligibility e where e.fixture_id=fid and e.team=t and e.player_id=pid and e.eligible) or exists(select 1 from league_ops.attendance e where e.fixture_id=fid and e.team=t and e.player_id=pid and e.status='absent') then raise exception 'بازیکن فاقد صلاحیت تأییدشده یا غایب است.';end if;
    seen:=array_append(seen,pid);if item->>'role'='starter' then starters:=starters+1;end if;
   end loop;
   if jsonb_array_length(roster)>0 and starters=0 then raise exception 'حداقل یک بازیکن اصلی انتخاب کنید.';end if;
   select coalesce(jsonb_agg(jsonb_build_object('id',x->>'id','role',x->>'role','position',x->>'position')),'[]') into roster from jsonb_array_elements(roster) x;
   insert into league_ops.lineups values(fid,t,roster,a.uid,now()) on conflict(fixture_id,team) do update set players=excluded.players,actor=excluded.actor,updated_at=now();
  end if;
 elsif action='submit_report' then
  if not a.referee or not exists(select 1 from league_ops.assignments j where j.fixture_id=fid and j.referee=a.uid) or not league_ops.report_time(m) then raise exception 'داور این مسابقه یا زمان ثبت نتیجه معتبر نیست.' using errcode='42501';end if;
  if coalesce(payload->>'home_score','')!~'^\d{1,2}$' or coalesce(payload->>'away_score','')!~'^\d{1,2}$' then raise exception 'نتیجه معتبر نیست.';end if;
  h:=(payload->>'home_score')::int;aw:=(payload->>'away_score')::int;v:=btrim(coalesce(payload->>'body',''));if char_length(v)>1500 then raise exception 'گزارش طولانی است.';end if;
  if exists(select 1 from league_ops.reports r where r.fixture_id=fid and r.referee=a.uid and r.status<>'pending') then raise exception 'گزارش نهایی‌شده قابل بازنویسی نیست.';end if;
  insert into league_ops.reports(fixture_id,referee,fixture_snapshot,home_score,away_score,body) values(fid,a.uid,league_ops.fixture_key(m),h,aw,v) on conflict(fixture_id,referee) do update set fixture_snapshot=excluded.fixture_snapshot,home_score=excluded.home_score,away_score=excluded.away_score,body=excluded.body,updated_at=now();
 elsif action='decide_report' then
  v:=payload->>'decision';reason:=btrim(coalesce(payload->>'reason',''));
  if v is null or v not in ('approved','rejected') or char_length(reason) not between 5 and 500 then raise exception 'تصمیم و دلیل معتبر لازم است.';end if;
  if v='approved' then
   if m->>'status'<>'scheduled' or league_ops.fixture_key(m) is distinct from report.fixture_snapshot or not exists(select 1 from league_ops.assignments j where j.fixture_id=fid and j.referee=report.referee) then raise exception 'برنامه یا وضعیت مسابقه تغییر کرده؛ نتیجه را دستی بررسی کنید.';end if;
   select jsonb_set(s.state,'{league,weeklyFixtures}',jsonb_agg(case when x->>'id'=fid then x||jsonb_build_object('status','played','homeScore',report.home_score,'awayScore',report.away_score,'scorers','[]'::jsonb,'homePenalties',null,'awayPenalties',null,'cupPenaltyFinal',false) else x end order by ord)) into n from jsonb_array_elements(league_ops.arr(s.state#>'{league,weeklyFixtures}')) with ordinality q(x,ord);
   perform set_config('league.change_reason','تأیید گزارش داور: '||reason,true);
   perform public.save_league(n,s.revision);
   perform set_config('league.change_reason','',true);
  end if;
  update league_ops.reports set status=v,decision=reason,reviewed_by=a.uid,updated_at=now() where id=rid;
 else raise exception 'عملیات معتبر نیست.';
 end if;
 return league_ops.view_ops();
end $$;
revoke all on all functions in schema league_ops from public,anon,authenticated;
grant execute on function league_ops.role_view(),league_ops.view_ops(),league_ops.act_ops(text,jsonb) to authenticated;
create or replace function public.league_ops_role() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_ops.role_view() $$;
create or replace function public.league_ops_view() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_ops.view_ops() $$;
create or replace function public.league_ops_action(action text,payload jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_ops.act_ops(action,payload) $$;
revoke all on function public.league_ops_role(),public.league_ops_view(),public.league_ops_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_ops_role(),public.league_ops_view(),public.league_ops_action(text,jsonb) to authenticated;
