-- Release candidate; do not apply to production until approved and tested.
begin;
alter table league_ops.referees add column if not exists active boolean not null default true;
create table if not exists league_ops.referee_applications(
 user_id uuid primary key references auth.users(id) on delete cascade,
 player_id text not null unique,
 note text not null default '' check(char_length(note)<=250),
 status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn','revoked')),
 decision text check(char_length(decision)<=250),
 reviewed_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table league_ops.referee_applications enable row level security;
revoke all on league_ops.referee_applications from public,anon,authenticated;
create or replace function league_ops.referee_application(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare who uuid:=league_player_v1.active_uid(); a record; pid text; snap jsonb; my_team text;
 target uuid; app league_ops.referee_applications%rowtype; input_note text; nm text; registered boolean;
begin
 if who is null then raise exception 'authentication required' using errcode='42501';end if;
 select * into a from league_ops.role_info();
 if a.uid is distinct from who then raise exception 'authentication required' using errcode='42501';end if;
 if args is null or jsonb_typeof(args)<>'object' or pg_column_size(args)>4096 then raise exception 'invalid request';end if;
 select b.player_id into pid from league_player_v1.bindings b where b.uid=who;
 select state into snap from league_private.snapshot where id=1;
 my_team:=league_ops.player_team(snap,pid);
 select exists(select 1 from league_ops.referees r where r.user_id=who and r.active) into registered;
 if op='mine' then
  if pid is null then raise exception 'verified player required' using errcode='42501';end if;
  select * into app from league_ops.referee_applications q where q.user_id=who;
  return jsonb_build_object('status',coalesce(app.status,'none'),'decision',app.decision,'referee',a.referee,'registered',registered,'eligible',my_team is not null and not a.admin,'captain',a.captain_team is not null);
 elsif op='apply' then
  if pid is null or my_team is null or a.admin or registered then raise exception 'eligible player required' using errcode='42501';end if;
  if args->'consent' is distinct from 'true'::jsonb then raise exception 'consent required';end if;
  input_note:=btrim(coalesce(args->>'note',''));
  if char_length(input_note)>250 then raise exception 'invalid note';end if;
  insert into league_ops.referee_applications(user_id,player_id,note) values(who,pid,input_note) on conflict(user_id) do nothing;
  select * into app from league_ops.referee_applications q where q.user_id=who for update;
  if app.player_id is distinct from pid then raise exception 'binding changed' using errcode='42501';end if;
  if app.status in ('withdrawn','rejected','revoked') then
   if app.updated_at>now()-interval '24 hours' then raise exception 'retry after 24 hours';end if;
   update league_ops.referee_applications q set status='pending',note=input_note,decision=null,reviewed_by=null,updated_at=now() where q.user_id=who;
  elsif app.status<>'pending' then raise exception 'already approved';end if;
  return jsonb_build_object('status','pending');
 elsif op='withdraw' then
  update league_ops.referee_applications q set status='withdrawn',updated_at=now() where q.user_id=who and q.player_id=pid and q.status='pending';
  if not found then raise exception 'no pending application';end if;
  return jsonb_build_object('status','withdrawn');
 elsif op='list' then
  if not coalesce(a.admin,false) then raise exception 'manager required' using errcode='42501';end if;
  return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object(
   'id',q.user_id,'name',coalesce(snap->'profiles'->q.player_id->>'name',p->>'name','بازیکن'),
   'team',league_ops.player_team(snap,q.player_id),'status',q.status,'note',q.note,'decision',q.decision,
   'can_approve',q.status='pending' and q.user_id<>who and league_ops.player_team(snap,q.player_id) is not null
    and exists(select 1 from league_player_v1.bindings b join auth.users u on u.id=b.uid where b.uid=q.user_id and b.player_id=q.player_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true')
)
   order by q.updated_at desc) from league_ops.referee_applications q
   left join lateral (select x from jsonb_array_elements(league_ops.arr(snap#>'{league,players}')) x where x->>'id'=q.player_id limit 1) player(p) on true
   where q.status<>'withdrawn'),'[]'::jsonb));
 elsif op in ('approve','reject','revoke') then
  if not coalesce(a.admin,false) then raise exception 'manager required' using errcode='42501';end if;
  target:=(args->>'id')::uuid;
  if target=who then raise exception 'self approval forbidden' using errcode='42501';end if;
  select * into app from league_ops.referee_applications q where q.user_id=target for update;
  if op='revoke' then
   if not found or app.status<>'approved' then raise exception 'no approved application';end if;
   input_note:=btrim(coalesce(args->>'decision',''));
   if char_length(input_note) not between 3 and 250 then raise exception 'decision required';end if;
   update league_ops.referee_applications q set status='revoked',decision=input_note,reviewed_by=who,updated_at=now() where q.user_id=target;
   update league_ops.referees r set active=false where r.user_id=target;
   return jsonb_build_object('status','revoked');
  end if;
  if not found or app.status<>'pending' then raise exception 'no pending application';end if;
  if op='reject' then
   input_note:=btrim(coalesce(args->>'decision',''));
   if char_length(input_note) not between 3 and 250 then raise exception 'decision required';end if;
   update league_ops.referee_applications q set status='rejected',decision=input_note,reviewed_by=who,updated_at=now() where q.user_id=target;
   return jsonb_build_object('status','rejected');
  end if;
  if args->'consent' is distinct from 'true'::jsonb then raise exception 'manager confirmation required';end if;
  if not exists(select 1 from league_player_v1.bindings b join auth.users u on u.id=b.uid where b.uid=target and b.player_id=app.player_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true') then raise exception 'verified player required';end if;
  if league_ops.player_team(snap,app.player_id) is null then raise exception 'active team required';end if;
  select coalesce(snap->'profiles'->app.player_id->>'name',x->>'name') into nm from jsonb_array_elements(league_ops.arr(snap#>'{league,players}')) x where x->>'id'=app.player_id limit 1;
  if char_length(coalesce(nm,'')) not between 2 and 60 then raise exception 'invalid name';end if;
  update league_ops.referee_applications q set status='approved',decision=null,reviewed_by=who,updated_at=now() where q.user_id=target;
  insert into league_ops.referees(user_id,label,active) values(target,nm,true) on conflict(user_id) do update set label=excluded.label,active=true;
  return jsonb_build_object('status','approved');
 end if;
 raise exception 'unsupported operation';
end $$;
revoke all on function league_ops.referee_application(text,jsonb) from public,anon,authenticated;
grant execute on function league_ops.referee_application(text,jsonb) to authenticated;
create or replace function public.league_referee_application_v1(op text,args jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_ops.referee_application(op,args) $$;
revoke all on function public.league_referee_application_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_referee_application_v1(text,jsonb) to authenticated;

create or replace function league_ops.require_referee_application() returns trigger language plpgsql security definer set search_path=pg_catalog,league_ops as $$
begin
 if new.active and exists(select 1 from league_player_v1.bindings b where b.uid=new.user_id)
 and not exists(select 1 from league_ops.referee_applications q join league_player_v1.bindings b on b.uid=q.user_id and b.player_id=q.player_id where q.user_id=new.user_id and q.status='approved') then
  raise exception 'player referee application must be approved' using errcode='42501';end if;
 return new;
end $$;
revoke all on function league_ops.require_referee_application() from public,anon,authenticated;
drop trigger if exists require_referee_application on league_ops.referees;
create trigger require_referee_application before insert or update of active on league_ops.referees for each row execute function league_ops.require_referee_application();
create or replace function league_ops.referee_fixture_allowed(ref_id uuid, m jsonb, snap jsonb)
returns boolean language sql stable security definer set search_path=pg_catalog,league_ops as $$
 select exists(select 1 from league_ops.referees r where r.user_id=ref_id and r.active) and m is not null and coalesce(m->>'home','')<>'' and coalesce(m->>'away','')<>'' 
 and not exists(select 1 from league_market.captain_accounts c where c.user_id=ref_id and c.team in (m->>'home',m->>'away'))
 and not exists(select 1 from league_player_v1.bindings b where b.uid=ref_id and (league_ops.player_team(snap,b.player_id) is null or league_ops.player_team(snap,b.player_id) in (m->>'home',m->>'away')))
$$;
revoke all on function league_ops.referee_fixture_allowed(uuid,jsonb,jsonb) from public,anon,authenticated;
create or replace function league_ops.guard_referee_team_conflict() returns trigger language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare snap jsonb; m jsonb;
begin
 select state into snap from league_private.snapshot where id=1;
 select value into m from jsonb_array_elements(league_ops.arr(snap#>'{league,weeklyFixtures}')) where value->>'id'=new.fixture_id limit 1;
 if not league_ops.referee_fixture_allowed(new.referee,m,snap) then raise exception 'داوری مسابقه تیم خودتان مجاز نیست.' using errcode='42501';end if;
 return new;
end $$;
revoke all on function league_ops.guard_referee_team_conflict() from public,anon,authenticated;
drop trigger if exists guard_referee_team_conflict on league_ops.assignments;
create trigger guard_referee_team_conflict before insert or update of referee,fixture_id on league_ops.assignments for each row execute function league_ops.guard_referee_team_conflict();
drop trigger if exists guard_referee_team_conflict on league_ops.reports;
create trigger guard_referee_team_conflict before insert or update of referee,fixture_id,home_score,away_score,body on league_ops.reports for each row execute function league_ops.guard_referee_team_conflict();
CREATE OR REPLACE FUNCTION league_ops.role_info()
 RETURNS TABLE(uid uuid, admin boolean, captain_team text, referee boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'league_ops'
AS $function$
 select u.id,(coalesce(u.raw_app_meta_data->>'league_admin','false')='true' and coalesce(auth.jwt()->'app_metadata'->>'league_admin','false')='true'),c.team,
 (r.user_id is not null and r.active and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true')
 from auth.users u left join league_market.captain_accounts c on c.user_id=u.id left join league_ops.referees r on r.user_id=u.id where u.id=league_player_v1.active_uid()
$function$
;
CREATE OR REPLACE FUNCTION league_ops.act_ops(action text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'league_ops'
AS $function$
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
  select u.id into refid from auth.users u where lower(u.email)=lower(btrim(coalesce(payload->>'email',''))) and (u.email_confirmed_at is not null or u.invited_at is not null) and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true' and not exists(select 1 from league_market.captain_accounts c where c.user_id=u.id) and not exists(select 1 from league_player_v1.bindings b where b.uid=u.id) and exists(select 1 from league_ops.referees rr where rr.user_id=u.id);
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
  if not exists(select 1 from league_ops.referees r join auth.users u on u.id=r.user_id where r.user_id=refid and r.active and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true' and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())) then raise exception 'داور معتبر نیست.';end if;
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
  if not a.referee or not exists(select 1 from league_ops.assignments j where j.fixture_id=fid and j.referee=a.uid) or not league_ops.referee_fixture_allowed(a.uid,m,s.state) or not league_ops.report_time(m) then raise exception 'داور این مسابقه یا زمان ثبت نتیجه معتبر نیست.' using errcode='42501';end if;
  if coalesce(payload->>'home_score','')!~'^\d{1,2}$' or coalesce(payload->>'away_score','')!~'^\d{1,2}$' then raise exception 'نتیجه معتبر نیست.';end if;
  h:=(payload->>'home_score')::int;aw:=(payload->>'away_score')::int;v:=btrim(coalesce(payload->>'body',''));if char_length(v)>1500 then raise exception 'گزارش طولانی است.';end if;
  if exists(select 1 from league_ops.reports r where r.fixture_id=fid and r.referee=a.uid and r.status<>'pending') then raise exception 'گزارش نهایی‌شده قابل بازنویسی نیست.';end if;
  insert into league_ops.reports(fixture_id,referee,fixture_snapshot,home_score,away_score,body) values(fid,a.uid,league_ops.fixture_key(m),h,aw,v) on conflict(fixture_id,referee) do update set fixture_snapshot=excluded.fixture_snapshot,home_score=excluded.home_score,away_score=excluded.away_score,body=excluded.body,updated_at=now();
 elsif action='decide_report' then
  v:=payload->>'decision';reason:=btrim(coalesce(payload->>'reason',''));
  if v is null or v not in ('approved','rejected') or char_length(reason) not between 5 and 500 then raise exception 'تصمیم و دلیل معتبر لازم است.';end if;
  if v='approved' then
   if m->>'status'<>'scheduled' or league_ops.fixture_key(m) is distinct from report.fixture_snapshot or not exists(select 1 from league_ops.assignments j where j.fixture_id=fid and j.referee=report.referee) or not league_ops.referee_fixture_allowed(report.referee,m,s.state) then raise exception 'برنامه یا وضعیت مسابقه تغییر کرده؛ نتیجه را دستی بررسی کنید.';end if;
   select jsonb_set(s.state,'{league,weeklyFixtures}',jsonb_agg(case when x->>'id'=fid then x||jsonb_build_object('status','played','homeScore',report.home_score,'awayScore',report.away_score,'scorers','[]'::jsonb,'homePenalties',null,'awayPenalties',null,'cupPenaltyFinal',false) else x end order by ord)) into n from jsonb_array_elements(league_ops.arr(s.state#>'{league,weeklyFixtures}')) with ordinality q(x,ord);
   perform set_config('league.change_reason','تأیید گزارش داور: '||reason,true);
   perform public.save_league(n,s.revision);
   perform set_config('league.change_reason','',true);
  end if;
  update league_ops.reports set status=v,decision=reason,reviewed_by=a.uid,updated_at=now() where id=rid;
 else raise exception 'عملیات معتبر نیست.';
 end if;
 return league_ops.view_ops();
end $function$
;
CREATE OR REPLACE FUNCTION league_ops.view_ops()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'league_ops'
AS $function$
declare a record;s jsonb; fs jsonb; ids text[]; roster jsonb;
begin
 select * into a from league_ops.role_info();
 if a.uid is null or (not a.admin and a.captain_team is null and not a.referee) then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 select state into s from league_private.snapshot where id=1;
 select coalesce(jsonb_agg(x order by x->>'date',x->>'slot'),'[]'::jsonb),array_agg(x->>'id') into fs,ids from (
 select league_ops.fixture_key(m)||jsonb_build_object('status',m->'status','homeScore',m->'homeScore','awayScore',m->'awayScore','can_edit',league_ops.before_kickoff(m),'can_report',league_ops.report_time(m)) x
 from jsonb_array_elements(league_ops.arr(s#>'{league,weeklyFixtures}')) m
 where a.admin or a.captain_team in (m->>'home',m->>'away') or (a.referee and league_ops.referee_fixture_allowed(a.uid,m,s) and exists(select 1 from league_ops.assignments j where j.fixture_id=m->>'id' and j.referee=a.uid))
 ) q;
 select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',coalesce(s->'profiles'->(p->>'id')->>'name',p->>'name'),'team',league_ops.player_team(s,p->>'id'),'position',coalesce(s->'profiles'->(p->>'id')->>'position',p->>'position'))),'[]'::jsonb) into roster
 from jsonb_array_elements(league_ops.arr(s#>'{league,players}')) p where league_ops.player_team(s,p->>'id') is not null and (a.admin or league_ops.player_team(s,p->>'id')=a.captain_team);
 return jsonb_build_object('admin',a.admin,'captain_team',a.captain_team,'referee',a.referee,'fixtures',fs,'players',roster,
 'referees',case when a.admin then (select coalesce(jsonb_agg(jsonb_build_object('id',r.user_id,'label',r.label,'active',r.active,'confirmed',r.active and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()),'player_team',(select league_ops.player_team(s,b.player_id) from league_player_v1.bindings b where b.uid=r.user_id),'captain_team',(select c.team from league_market.captain_accounts c where c.user_id=r.user_id))),'[]') from league_ops.referees r join auth.users u on u.id=r.user_id) else '[]'::jsonb end,
 'assignments',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',j.fixture_id,'referee',j.referee)),'[]') from league_ops.assignments j where a.admin or (a.referee and j.referee=a.uid and exists(select 1 from jsonb_array_elements(league_ops.arr(s#>'{league,weeklyFixtures}')) m where m->>'id'=j.fixture_id and league_ops.referee_fixture_allowed(a.uid,m,s)))),
 'eligibility',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',e.fixture_id,'team',e.team,'player_id',e.player_id,'eligible',e.eligible)),'[]') from league_ops.eligibility e where e.fixture_id=any(ids) and (a.admin or e.team=a.captain_team)),
 'attendance',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',p.fixture_id,'team',p.team,'player_id',p.player_id,'status',p.status)),'[]') from league_ops.attendance p where p.fixture_id=any(ids) and (a.admin or p.team=a.captain_team)),
 'lineups',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',l.fixture_id,'team',l.team,'players',l.players,'updated_at',l.updated_at)),'[]') from league_ops.lineups l where l.fixture_id=any(ids) and (a.admin or l.team=a.captain_team)),
 'reports',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'fixture_id',r.fixture_id,'home_score',r.home_score,'away_score',r.away_score,'body',r.body,'status',r.status,'decision',r.decision,'updated_at',r.updated_at,'referee_label',(select label from league_ops.referees f where f.user_id=r.referee)) order by r.updated_at desc),'[]') from league_ops.reports r where a.admin or (a.referee and r.referee=a.uid)));
end $function$
;
commit;
