-- Release candidate; do not apply to production until approved and tested.
begin;
alter table league_ops.referees add column if not exists active boolean not null default true;
create table if not exists league_ops.referee_applications(
 user_id uuid primary key references auth.users(id) on delete cascade,
 player_id text unique,
 applicant_name text check(char_length(applicant_name) between 2 and 60),
 note text not null default '' check(char_length(note)<=250),
 letter text not null default '' check(char_length(letter)<=1500),
 status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn','revoked')),
 decision text check(char_length(decision)<=250),
 reviewed_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table league_ops.referee_applications add column if not exists letter text not null default '' check(char_length(letter)<=1500);
alter table league_ops.referee_applications alter column player_id drop not null;
alter table league_ops.referee_applications add column if not exists applicant_name text check(char_length(applicant_name) between 2 and 60);
alter table league_ops.referee_applications enable row level security;
revoke all on league_ops.referee_applications from public,anon,authenticated;
create or replace function league_ops.referee_application(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare who uuid:=league_player_v1.active_uid(); a record; pid text; snap jsonb; my_team text;
 target uuid; app league_ops.referee_applications%rowtype; input_note text; nm text; registered boolean; official_letter text; eligible boolean; target_admin boolean;
begin
 if who is null then raise exception 'authentication required' using errcode='42501';end if;
 select * into a from league_ops.role_info();
 if a.uid is distinct from who then raise exception 'authentication required' using errcode='42501';end if;
 if args is null or jsonb_typeof(args)<>'object' or pg_column_size(args)>4096 then raise exception 'invalid request';end if;
 select b.player_id into pid from league_player_v1.bindings b where b.uid=who;
 select state into snap from league_private.snapshot where id=1;
 my_team:=league_ops.player_team(snap,pid);
 eligible:=coalesce(a.admin,false) or (pid is not null and my_team is not null);
 select exists(select 1 from league_ops.referees r where r.user_id=who and r.active) into registered;
 if op in ('preview','apply') then
  if not eligible or registered then raise exception 'eligible player required' using errcode='42501';end if;
  input_note:=btrim(coalesce(args->>'note',''));
  if char_length(input_note)>250 then raise exception 'invalid note';end if;
  select coalesce(snap->'profiles'->pid->>'name',x->>'name') into nm from jsonb_array_elements(league_ops.arr(snap#>'{league,players}')) x where x->>'id'=pid limit 1;
  if pid is null and a.admin then nm:=btrim(coalesce(args->>'name',''));end if;
  if char_length(coalesce(nm,'')) not between 2 and 60 then raise exception 'invalid name';end if;
  official_letter:='موضوع: درخواست عضویت در تیم داوران لیگ فوتبال'||E'\n\n'||'مسئول محترم لیگ فوتبال مدرسه،'||E'\n'||'با سلام و احترام،'||E'\n'||'اینجانب '||nm||case when my_team is not null then '، بازیکن تیم '||my_team else '، مدیر لیگ فوتبال' end||'، درخواست عضویت داوطلبانه در تیم داوران لیگ فوتبال را دارم. در صورت پذیرش، متعهد می‌شوم قوانین مسابقات، اصول بی‌طرفی و احترام به بازیکنان را رعایت کنم و از داوری مسابقات تیم خود خودداری نمایم.'||case when input_note<>'' then E'\n'||'دلیل علاقه به داوری: '||input_note else '' end||E'\n'||'خواهشمندم درخواست اینجانب را بررسی فرمایید.'||E'\n\n'||'با احترام،'||E'\n'||nm;
  if op='preview' then return jsonb_build_object('letter',official_letter);end if;
 end if;
 if op='mine' then
  if not eligible then raise exception 'verified player required' using errcode='42501';end if;
  select * into app from league_ops.referee_applications q where q.user_id=who;
  return jsonb_build_object('status',coalesce(app.status,'none'),'decision',app.decision,'letter',app.letter,'referee',a.referee,'registered',registered,'eligible',eligible,'needs_name',pid is null and a.admin,'captain',a.captain_team is not null);
 elsif op='apply' then
  if not eligible or registered then raise exception 'eligible player required' using errcode='42501';end if;
  if args->'consent' is distinct from 'true'::jsonb then raise exception 'consent required';end if;
  input_note:=btrim(coalesce(args->>'note',''));
  if char_length(input_note)>250 then raise exception 'invalid note';end if;
  if args->>'confirmed_letter' is distinct from official_letter then raise exception 'confirm preview';end if;
  insert into league_ops.referee_applications(user_id,player_id,applicant_name,note,letter) values(who,pid,nm,input_note,official_letter) on conflict(user_id) do nothing;
  select * into app from league_ops.referee_applications q where q.user_id=who for update;
  if app.player_id is distinct from pid then raise exception 'binding changed' using errcode='42501';end if;
  if app.status in ('withdrawn','rejected','revoked') then
   if app.updated_at>now()-interval '24 hours' then raise exception 'retry after 24 hours';end if;
   update league_ops.referee_applications q set status='pending',applicant_name=nm,note=input_note,letter=official_letter,decision=null,reviewed_by=null,updated_at=now() where q.user_id=who;
  elsif app.status<>'pending' then raise exception 'already approved';end if;
  return jsonb_build_object('status','pending');
 elsif op='withdraw' then
  update league_ops.referee_applications q set status='withdrawn',updated_at=now() where q.user_id=who and q.player_id is not distinct from pid and q.status='pending';
  if not found then raise exception 'no pending application';end if;
  return jsonb_build_object('status','withdrawn');
 elsif op='list' then
  if not coalesce(a.admin,false) then raise exception 'manager required' using errcode='42501';end if;
  return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object(
   'id',q.user_id,'self',q.user_id=who,'name',coalesce(snap->'profiles'->q.player_id->>'name',p->>'name',q.applicant_name,'بازیکن'),
   'team',league_ops.player_team(snap,q.player_id),'status',q.status,'note',q.note,'letter',q.letter,'decision',q.decision,
   'can_approve',q.status='pending' and q.user_id<>who
    and exists(select 1 from auth.users u where u.id=q.user_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and
      ((q.player_id is null and u.raw_app_meta_data->>'league_admin'='true' and q.applicant_name is not null and not exists(select 1 from league_player_v1.bindings b where b.uid=u.id)) or
       (q.player_id is not null and exists(select 1 from league_player_v1.bindings b where b.uid=u.id and b.player_id=q.player_id) and (u.raw_app_meta_data->>'league_admin'='true' or league_ops.player_team(snap,q.player_id) is not null))))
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
  select coalesce(u.raw_app_meta_data->>'league_admin','false')='true' into target_admin from auth.users u where u.id=target and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
  if not found then raise exception 'verified account required';end if;
  if app.player_id is null then
   if not target_admin or exists(select 1 from league_player_v1.bindings b where b.uid=target) then raise exception 'verified manager required' using errcode='42501';end if;
   nm:=app.applicant_name;
  else
   if not exists(select 1 from league_player_v1.bindings b where b.uid=target and b.player_id=app.player_id) then raise exception 'verified player required';end if;
   if not target_admin and league_ops.player_team(snap,app.player_id) is null then raise exception 'active team required';end if;
   select coalesce(snap->'profiles'->app.player_id->>'name',x->>'name') into nm from jsonb_array_elements(league_ops.arr(snap#>'{league,players}')) x where x->>'id'=app.player_id limit 1;
  end if;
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
 select exists(select 1 from league_ops.referees r join auth.users u on u.id=r.user_id where r.user_id=ref_id and r.active and u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())) and m is not null and coalesce(m->>'home','')<>'' and coalesce(m->>'away','')<>'' 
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
 (r.user_id is not null and r.active)
 from auth.users u left join league_market.captain_accounts c on c.user_id=u.id left join league_ops.referees r on r.user_id=u.id where u.id=league_player_v1.active_uid()
$function$
;

-- Structured discipline and private, match-linked appeals.
alter table league_ops.reports add column if not exists cards jsonb not null default '[]'::jsonb;
create table if not exists league_ops.referee_appeals(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references auth.users(id) on delete cascade,
 player_id text not null, fixture_id text not null, team text not null,
 fixture_label text not null,
 category text not null check(category in ('decision','card','score','other')),
 body text not null check(char_length(body) between 5 and 500),
 status text not null default 'pending' check(status in ('pending','reviewing','approved','rejected')),
 referee_response text check(char_length(referee_response)<=500),
 decision text check(char_length(decision)<=500),
 reviewed_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(owner,fixture_id)
);
alter table league_ops.referee_appeals enable row level security;
revoke all on league_ops.referee_appeals from public,anon,authenticated;
create or replace function league_ops.validate_report_cards() returns trigger
language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare snap jsonb; m jsonb; item jsonb; pid text; t text; seen text[]:='{}'; y int; red boolean;
begin
 if jsonb_typeof(new.cards) is distinct from 'array' or jsonb_array_length(new.cards)>60 or pg_column_size(new.cards)>16000 then raise exception 'invalid cards';end if;
 select state into snap from league_private.snapshot where id=1;
 select value into m from jsonb_array_elements(league_ops.arr(snap#>'{league,weeklyFixtures}')) where value->>'id'=new.fixture_id limit 1;
 if m is null then raise exception 'invalid fixture';end if;
 for item in select value from jsonb_array_elements(new.cards) loop
  pid:=item->>'player_id';t:=league_ops.player_team(snap,pid);
  if jsonb_typeof(item)<>'object' or pid is null or pid=any(seen) or t is null or t not in (m->>'home',m->>'away') or coalesce(item->>'yellow','')!~'^[012]$' or jsonb_typeof(item->'yellow') is distinct from 'number' or jsonb_typeof(item->'red') is distinct from 'boolean' then raise exception 'invalid card player or value';end if;
  y:=(item->>'yellow')::int;red:=(item->>'red')::boolean;
  if (y=0 and not red) or (y=2 and red) then raise exception 'invalid card combination';end if;
  seen:=array_append(seen,pid);
 end loop;
 select coalesce(jsonb_agg(jsonb_build_object('player_id',x->>'player_id','yellow',(x->>'yellow')::int,'red',(x->>'red')::boolean)),'[]') into new.cards from jsonb_array_elements(new.cards) x;
 return new;
end $$;
revoke all on function league_ops.validate_report_cards() from public,anon,authenticated;
drop trigger if exists validate_report_cards on league_ops.reports;
create trigger validate_report_cards before insert or update of cards on league_ops.reports for each row execute function league_ops.validate_report_cards();

create or replace function league_ops.appeal_referee_allowed(who uuid,fid text,snap jsonb)
returns boolean language sql stable security definer set search_path=pg_catalog,league_ops as $$
 select exists(select 1 from league_ops.assignments a
 join lateral (select x from jsonb_array_elements(league_ops.arr(snap#>'{league,weeklyFixtures}')) x where x->>'id'=fid limit 1) f on true
 where a.fixture_id=fid and a.referee=who and league_ops.referee_fixture_allowed(who,f.x,snap))
$$;
revoke all on function league_ops.appeal_referee_allowed(uuid,text,jsonb) from public,anon,authenticated;
create or replace function league_ops.appeals_view(who uuid,is_admin boolean,is_referee boolean,snap jsonb)
returns jsonb language sql stable security definer set search_path=pg_catalog,league_ops as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'fixture_id',q.fixture_id,'fixture_label',q.fixture_label,
 'category',q.category,'status',q.status,'team',case when is_admin then q.team else null end,
 'body',case when is_admin or q.owner=who then q.body else null end,
 'referee_response',q.referee_response,'decision',case when is_admin or q.owner=who then q.decision else null end,
 'can_decide',is_admin and q.owner<>who and not exists(select 1 from league_ops.assignments a where a.fixture_id=q.fixture_id and a.referee=who),'can_reply',is_referee and q.owner<>who and q.status in ('pending','reviewing') and league_ops.appeal_referee_allowed(who,q.fixture_id,snap),
 'updated_at',q.updated_at) order by q.updated_at desc),'[]'::jsonb)
 from league_ops.referee_appeals q where is_admin or (is_referee and league_ops.appeal_referee_allowed(who,q.fixture_id,snap))
$$;
revoke all on function league_ops.appeals_view(uuid,boolean,boolean,jsonb) from public,anon,authenticated;

create or replace function league_ops.player_appeal(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare who uuid:=league_player_v1.active_uid(); pid text; snap jsonb; t text; m jsonb; fid text; category text; msg text;
begin
 if who is null then raise exception 'authentication required' using errcode='42501';end if;
 select b.player_id into pid from league_player_v1.bindings b where b.uid=who;
 if pid is null then raise exception 'verified player required' using errcode='42501';end if;
 if args is null or jsonb_typeof(args)<>'object' or pg_column_size(args)>4096 then raise exception 'invalid request';end if;
 select state into snap from league_private.snapshot where id=1;
 t:=league_ops.player_team(snap,pid);
 if op='submit' then
  fid:=args->>'fixture_id';category:=args->>'category';msg:=btrim(coalesce(args->>'body',''));
  select value into m from jsonb_array_elements(league_ops.arr(snap#>'{league,weeklyFixtures}')) where value->>'id'=fid limit 1;
  if t is null or m is null or m->>'status' is distinct from 'played' or t not in (m->>'home',m->>'away') then raise exception 'not your completed match' using errcode='42501';end if;
  if category is null or category not in ('decision','card','score','other') or char_length(msg) not between 5 and 500 then raise exception 'invalid appeal';end if;
  insert into league_ops.referee_appeals(owner,player_id,fixture_id,team,fixture_label,category,body)
  values(who,pid,fid,t,(m->>'home')||' – '||(m->>'away')||' · '||coalesce(m->>'date',''),category,msg) on conflict(owner,fixture_id) do nothing;
 elsif op<>'mine' then raise exception 'unsupported operation';end if;
 return jsonb_build_object(
 'items',(select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'fixture_id',q.fixture_id,'fixture_label',q.fixture_label,'category',q.category,'body',q.body,'status',q.status,'decision',q.decision) order by q.updated_at desc),'[]'::jsonb) from league_ops.referee_appeals q where q.owner=who and q.player_id=pid),
 'fixtures',(select coalesce(jsonb_agg(jsonb_build_object('id',x->>'id','home',x->>'home','away',x->>'away','date',x->>'date') order by x->>'date' desc),'[]'::jsonb) from jsonb_array_elements(league_ops.arr(snap#>'{league,weeklyFixtures}')) x where x->>'status'='played' and t in (x->>'home',x->>'away') and not exists(select 1 from league_ops.referee_appeals q where q.owner=who and q.fixture_id=x->>'id')),
 'cards',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',r.fixture_id,'fixture_label',(r.fixture_snapshot->>'home')||' – '||(r.fixture_snapshot->>'away'),'yellow',x->'yellow','red',x->'red')),'[]'::jsonb) from league_ops.reports r cross join lateral jsonb_array_elements(r.cards) x where r.status='approved' and x->>'player_id'=pid)
 );
end $$;
revoke all on function league_ops.player_appeal(text,jsonb) from public,anon,authenticated;
grant execute on function league_ops.player_appeal(text,jsonb) to authenticated;
create or replace function public.league_referee_appeal_v1(op text,args jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_ops.player_appeal(op,args) $$;
revoke all on function public.league_referee_appeal_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_referee_appeal_v1(text,jsonb) to authenticated;

create or replace function league_ops.act_appeal(who uuid,is_admin boolean,is_referee boolean,action text,payload jsonb,snap jsonb)
returns void language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare q league_ops.referee_appeals%rowtype; msg text; next_status text;
begin
 select * into q from league_ops.referee_appeals where id=(payload->>'appeal_id')::uuid for update;
 if not found or q.status not in ('pending','reviewing') then raise exception 'appeal not open';end if;
 msg:=btrim(coalesce(payload->>'response',''));
 if action='reply_appeal' then
  if not is_referee or who=q.owner or not league_ops.appeal_referee_allowed(who,q.fixture_id,snap) then raise exception 'not assigned referee' using errcode='42501';end if;
  if char_length(msg) not between 5 and 500 then raise exception 'response required';end if;
  update league_ops.referee_appeals set referee_response=msg,status='reviewing',updated_at=now() where id=q.id;
 elsif action='decide_appeal' then
  if not is_admin or who=q.owner or exists(select 1 from league_ops.assignments a where a.fixture_id=q.fixture_id and a.referee=who) then raise exception 'independent manager required' using errcode='42501';end if;
  next_status:=payload->>'status';
  if next_status is null or next_status not in ('approved','rejected') or char_length(msg) not between 5 and 500 then raise exception 'decision required';end if;
  update league_ops.referee_appeals set decision=msg,status=next_status,reviewed_by=who,updated_at=now() where id=q.id;
 else raise exception 'unsupported operation';end if;
end $$;
revoke all on function league_ops.act_appeal(uuid,boolean,boolean,text,jsonb,jsonb) from public,anon,authenticated;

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
 if action in ('reply_appeal','decide_appeal') then perform league_ops.act_appeal(a.uid,a.admin,a.referee,action,payload,s.state);return league_ops.view_ops();end if;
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
  if not found or report.status<>'pending' then raise exception 'گزارش در انتظار بررسی یافت نشد.';end if;if report.referee=a.uid then raise exception 'self report decision forbidden' using errcode='42501';end if;fid:=report.fixture_id;
 end if;
 select value into m from jsonb_array_elements(league_ops.arr(s.state#>'{league,weeklyFixtures}')) where value->>'id'=fid limit 1;
 if m is null then raise exception 'مسابقه یافت نشد.';end if;
 if action='assign_referee' then
  if not a.admin then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
  if m->>'status'<>'scheduled' or exists(select 1 from league_ops.reports where fixture_id=fid and status='pending') then raise exception 'تخصیص داور برای این بازی قابل تغییر نیست.';end if;
  refid:=(payload->>'referee_id')::uuid;
  if refid=a.uid then raise exception 'self assignment forbidden' using errcode='42501';end if;
  if not exists(select 1 from league_ops.referees r join auth.users u on u.id=r.user_id where r.user_id=refid and r.active and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())) then raise exception 'داور معتبر نیست.';end if;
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
  insert into league_ops.reports(fixture_id,referee,fixture_snapshot,home_score,away_score,body,cards) values(fid,a.uid,league_ops.fixture_key(m),h,aw,v,coalesce(payload->'cards',(select r.cards from league_ops.reports r where r.fixture_id=fid and r.referee=a.uid),'[]'::jsonb)) on conflict(fixture_id,referee) do update set fixture_snapshot=excluded.fixture_snapshot,home_score=excluded.home_score,away_score=excluded.away_score,body=excluded.body,cards=excluded.cards,updated_at=now();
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
 from jsonb_array_elements(league_ops.arr(s#>'{league,players}')) p where league_ops.player_team(s,p->>'id') is not null and (a.admin or league_ops.player_team(s,p->>'id')=a.captain_team or (a.referee and exists(select 1 from jsonb_array_elements(fs) m join league_ops.assignments j on j.fixture_id=m->>'id' and j.referee=a.uid where league_ops.referee_fixture_allowed(a.uid,m,s) and league_ops.player_team(s,p->>'id') in (m->>'home',m->>'away'))));
 return jsonb_build_object('admin',a.admin,'captain_team',a.captain_team,'referee',a.referee,'fixtures',fs,'players',roster,'appeals',league_ops.appeals_view(a.uid,a.admin,a.referee,s),
 'referees',case when a.admin then (select coalesce(jsonb_agg(jsonb_build_object('id',r.user_id,'self',r.user_id=a.uid,'label',r.label,'active',r.active,'confirmed',r.active and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()),'player_team',(select league_ops.player_team(s,b.player_id) from league_player_v1.bindings b where b.uid=r.user_id),'captain_team',(select c.team from league_market.captain_accounts c where c.user_id=r.user_id))),'[]') from league_ops.referees r join auth.users u on u.id=r.user_id) else '[]'::jsonb end,
 'assignments',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',j.fixture_id,'referee',j.referee,'mine',a.referee and j.referee=a.uid and exists(select 1 from jsonb_array_elements(league_ops.arr(s#>'{league,weeklyFixtures}')) m where m->>'id'=j.fixture_id and league_ops.referee_fixture_allowed(a.uid,m,s)))),'[]') from league_ops.assignments j where a.admin or (a.referee and j.referee=a.uid and exists(select 1 from jsonb_array_elements(league_ops.arr(s#>'{league,weeklyFixtures}')) m where m->>'id'=j.fixture_id and league_ops.referee_fixture_allowed(a.uid,m,s)))),
 'eligibility',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',e.fixture_id,'team',e.team,'player_id',e.player_id,'eligible',e.eligible)),'[]') from league_ops.eligibility e where e.fixture_id=any(ids) and (a.admin or e.team=a.captain_team)),
 'attendance',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',p.fixture_id,'team',p.team,'player_id',p.player_id,'status',p.status)),'[]') from league_ops.attendance p where p.fixture_id=any(ids) and (a.admin or p.team=a.captain_team)),
 'lineups',(select coalesce(jsonb_agg(jsonb_build_object('fixture_id',l.fixture_id,'team',l.team,'players',l.players,'updated_at',l.updated_at)),'[]') from league_ops.lineups l where l.fixture_id=any(ids) and (a.admin or l.team=a.captain_team)),
 'reports',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'mine',r.referee=a.uid,'can_decide',a.admin and r.referee<>a.uid,'fixture_id',r.fixture_id,'home_score',r.home_score,'away_score',r.away_score,'body',r.body,'cards',r.cards,'status',r.status,'decision',r.decision,'updated_at',r.updated_at,'referee_label',(select label from league_ops.referees f where f.user_id=r.referee)) order by r.updated_at desc),'[]') from league_ops.reports r where a.admin or (a.referee and r.referee=a.uid)));
end $function$
;
commit;
