begin;

create schema league_signup_qa;
create table league_signup_qa.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb);
create table league_signup_qa.school_authorizers(uid uuid primary key references league_signup_qa.users(id));
create table league_signup_qa.enrollment_queue(player_id text primary key,enrollment_id uuid not null unique default gen_random_uuid());
create table league_signup_qa.bindings(uid uuid primary key references league_signup_qa.users(id),player_id text unique);
create table league_signup_qa.approval_settings(primary_user uuid);
create table league_signup_qa.snapshot(id integer primary key,state jsonb);
create function league_signup_qa.active_uid() returns uuid language sql as $$select null::uuid$$;

alter table league_signup_qa.enrollment_queue add column login_name text generated always as ('p-'||substring(replace(enrollment_id::text,'-','') from 1 for 16)) stored unique;
create table league_signup_qa.signup_codes(
 player_id text primary key references league_signup_qa.enrollment_queue(player_id),
 digest bytea not null unique, issued_by uuid not null references league_signup_qa.users(id),
 issued_at timestamptz not null default now(), expires_at timestamptz not null,
 status text not null default 'available' check(status in ('available','reserved','consumed','revoked')),
 reservation uuid unique, reserved_at timestamptz
);
alter table league_signup_qa.signup_codes enable row level security;
revoke all on league_signup_qa.signup_codes from public,anon,authenticated;
create function league_signup_qa.enrollment_staff(u uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from league_signup_qa.school_authorizers s join league_signup_qa.users a on a.id=s.uid where s.uid=u and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()))
$$;
create function league_signup_qa.enrollment_admin(u uuid, op text, args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare l jsonb; pid text; c text; n text; issuer boolean:=league_signup_qa.enrollment_staff(u);
begin
 if u is null or not (issuer or exists(select 1 from league_signup_qa.approval_settings a join league_signup_qa.users au on au.id=a.primary_user where a.primary_user=u and au.raw_app_meta_data->>'league_admin'='true' and au.deleted_at is null and au.email_confirmed_at is not null and (au.banned_until is null or au.banned_until<=now()))) then raise exception 'not authorized' using errcode='42501';end if;
 select state->'league' into l from league_signup_qa.snapshot where id=1;
 if op='list' then
 return jsonb_build_object('can_issue',issuer,'players',(select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','team',p->>'team','login_name',q.login_name,'status',case when b.uid is not null then 'linked' when v.status='reserved' then 'reserved' when v.status='available' and v.expires_at>now() then 'issued' else 'ready' end) order by p->>'team',p->>'name'),'[]'::jsonb) from jsonb_array_elements(l->'players') p join league_signup_qa.enrollment_queue q on q.player_id=p->>'id' left join league_signup_qa.bindings b on b.player_id=q.player_id left join league_signup_qa.signup_codes v on v.player_id=q.player_id));
 elsif op='issue' then
 if not issuer then raise exception 'verified issuer required' using errcode='42501';end if;
 if args->>'consent' is distinct from 'true' then raise exception 'confirm consent';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 select q.login_name into n from league_signup_qa.enrollment_queue q where q.player_id=pid;
 if n is null or not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) or exists(select 1 from league_signup_qa.bindings b where b.player_id=pid) then raise exception 'unavailable player';end if;
 if exists(select 1 from league_signup_qa.signup_codes z where z.player_id=pid and z.status='reserved') then raise exception 'activation pending';end if;
 c:=encode(extensions.gen_random_bytes(24),'hex');
 insert into league_signup_qa.signup_codes(player_id,digest,issued_by,expires_at) values(pid,extensions.digest(c,'sha256'),u,now()+interval '1 day')
 on conflict(player_id) do update set digest=excluded.digest,issued_by=excluded.issued_by,issued_at=now(),expires_at=excluded.expires_at,status='available',reservation=null,reserved_at=null;
 return jsonb_build_object('code',c,'login_name',n,'hours',24);
 else raise exception 'unknown operation';end if;
end $$;
create function league_signup_qa.enrollment_claim(code text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare p text; q league_signup_qa.signup_codes%rowtype; lease uuid:=gen_random_uuid(); n text;
begin
 if code is null or code !~ '^[0-9a-f]{48}$' then return null;end if;
 select player_id into p from league_signup_qa.signup_codes where digest=extensions.digest(code,'sha256');
 if p is null then return null;end if;
 perform pg_advisory_xact_lock(734210,hashtext(p));
 select * into q from league_signup_qa.signup_codes where player_id=p and digest=extensions.digest(code,'sha256') and status='available' and expires_at>now() for update;
 if not found or not league_signup_qa.enrollment_staff(q.issued_by) or exists(select 1 from league_signup_qa.bindings where player_id=p) or not exists(select 1 from league_signup_qa.snapshot s cross join lateral jsonb_array_elements(s.state#>'{league,players}') v where s.id=1 and v->>'id'=p) then return null;end if;
 select login_name into n from league_signup_qa.enrollment_queue where player_id=p;
 update league_signup_qa.signup_codes set status='reserved',reservation=lease,reserved_at=now() where player_id=p;
 return jsonb_build_object('reservation',lease,'login_name',n);
end $$;
create function league_signup_qa.enrollment_finish(lease uuid, new_uid uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare p text; n text; st text; issuer uuid;
begin
 select player_id into p from league_signup_qa.signup_codes where reservation=lease and status in ('reserved','consumed');
 if p is null then return false;end if;
 perform pg_advisory_xact_lock(734210,hashtext(p));
 select e.login_name,c.status,c.issued_by into n,st,issuer from league_signup_qa.enrollment_queue e join league_signup_qa.signup_codes c on c.player_id=e.player_id where e.player_id=p and c.status in ('reserved','consumed') and c.reservation=lease;
 if n is null then return false;end if;
 if st='consumed' then return exists(select 1 from league_signup_qa.bindings where uid=new_uid and player_id=p);end if;
 if not league_signup_qa.enrollment_staff(issuer) then return false;end if;
 if not exists(select 1 from league_signup_qa.users a where a.id=new_uid and a.email=n||'@league-player.example.com' and a.raw_app_meta_data->>'league_enrollment_reservation'=lease::text and a.raw_app_meta_data->>'league_admin' is distinct from 'true' and a.email_confirmed_at is not null and a.deleted_at is null) then return false;end if;
 if not exists(select 1 from league_signup_qa.snapshot s cross join lateral jsonb_array_elements(s.state#>'{league,players}') v where s.id=1 and v->>'id'=p) then return false;end if;
 insert into league_signup_qa.bindings(uid,player_id) values(new_uid,p) on conflict do nothing;
 if not found then return false;end if;
 update league_signup_qa.signup_codes set status='consumed' where player_id=p and reservation=lease;
 return true;
end $$;
create function league_signup_qa.enrollment_abort(lease uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
begin update league_signup_qa.signup_codes set status='revoked' where reservation=lease and status='reserved'; return found;end $$;
revoke all on function league_signup_qa.enrollment_staff(uuid),league_signup_qa.enrollment_admin(uuid,text,jsonb),league_signup_qa.enrollment_claim(text),league_signup_qa.enrollment_finish(uuid,uuid),league_signup_qa.enrollment_abort(uuid) from public,anon,authenticated,service_role;
create function public.league_player_enroll_qa_admin(op text,args jsonb default '{}'::jsonb) returns jsonb language sql security definer set search_path=pg_catalog as $$select league_signup_qa.enrollment_admin(league_signup_qa.active_uid(),op,args)$$;
create function public.league_player_enroll_qa_claim(code text) returns jsonb language sql security definer set search_path=pg_catalog as $$select league_signup_qa.enrollment_claim(code)$$;
create function public.league_player_enroll_qa_finish(lease uuid,new_uid uuid) returns boolean language sql security definer set search_path=pg_catalog as $$select league_signup_qa.enrollment_finish(lease,new_uid)$$;
create function public.league_player_enroll_qa_abort(lease uuid) returns boolean language sql security definer set search_path=pg_catalog as $$select league_signup_qa.enrollment_abort(lease)$$;
revoke all on function public.league_player_enroll_qa_admin(text,jsonb),public.league_player_enroll_qa_claim(text),public.league_player_enroll_qa_finish(uuid,uuid),public.league_player_enroll_qa_abort(uuid) from public,anon,authenticated,service_role;
grant execute on function public.league_player_enroll_qa_admin(text,jsonb) to authenticated;
grant execute on function public.league_player_enroll_qa_claim(text),public.league_player_enroll_qa_finish(uuid,uuid),public.league_player_enroll_qa_abort(uuid) to service_role;

create temp table results(name text primary key,n int);
create function pg_temp.ok(k text,b boolean) returns void language plpgsql as $$begin if b is distinct from true then raise exception 'FAIL %',k;end if; insert into results values(k,1) on conflict(name) do update set n=results.n+1;end$$;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); p uuid; o jsonb; old_code text; c text; r jsonb; lease uuid; name text; denied boolean; passed boolean; j int;
begin
 insert into league_signup_qa.users values(a,'a@example.com',now(),null,null,'{"league_admin":true}'),(b,'b@example.com',now(),null,null,'{}'),(s,'issuer@example.com',now(),null,null,'{}');
 insert into league_signup_qa.school_authorizers values(s);
 insert into league_signup_qa.approval_settings values(a);
 insert into league_signup_qa.enrollment_queue(player_id) values('p1'),('p2');
 insert into league_signup_qa.snapshot values(1,'{"league":{"players":[{"id":"p1","name":"Synthetic Player A","team":"A"},{"id":"p2","name":"Synthetic Player B","team":"B"}]}}');
 for j in 1..100 loop
 delete from league_signup_qa.bindings;delete from league_signup_qa.signup_codes;delete from league_signup_qa.users where id not in(a,b,s);
 denied:=false;begin perform league_signup_qa.enrollment_admin(b,'list','{}');exception when insufficient_privilege then denied:=true;end;perform pg_temp.ok('ordinary list denied',denied);
 denied:=false;begin perform league_signup_qa.enrollment_admin(b,'issue','{"player_id":"p1","consent":true}');exception when insufficient_privilege then denied:=true;end;perform pg_temp.ok('ordinary issue denied',denied);
 denied:=false;begin perform league_signup_qa.enrollment_admin(a,'issue','{"player_id":"p1","consent":true}');exception when insufficient_privilege then denied:=true;end;perform pg_temp.ok('manager cannot bypass issuer',denied);
 denied:=false;begin perform league_signup_qa.enrollment_admin(s,'issue','{"player_id":"p1"}');exception when others then denied:=true;end;perform pg_temp.ok('consent required',denied);
 o:=league_signup_qa.enrollment_admin(a,'list','{}');perform pg_temp.ok('admin sees two independent slots',jsonb_array_length(o->'players')=2 and o#>>'{players,0,login_name}'<>o#>>'{players,1,login_name}' and o->>'can_issue'='false');
 old_code:=league_signup_qa.enrollment_admin(s,'issue','{"player_id":"p1","consent":true}')->>'code';
 o:=league_signup_qa.enrollment_admin(s,'issue','{"player_id":"p1","consent":true}');c:=o->>'code';name:=o->>'login_name';
 perform pg_temp.ok('rotating code',length(c)=48 and old_code<>c and name like 'p-%');
 perform pg_temp.ok('no plaintext storage',not exists(select 1 from league_signup_qa.signup_codes x where x::text like '%'||c||'%'));
 perform pg_temp.ok('old code invalid',league_signup_qa.enrollment_claim(old_code) is null);
 perform pg_temp.ok('garbage code invalid',league_signup_qa.enrollment_claim('garbage') is null);
 o:=league_signup_qa.enrollment_admin(s,'issue','{"player_id":"p2","consent":true}');
 update league_signup_qa.signup_codes set expires_at=now()-interval '1 second' where player_id='p2';
 perform pg_temp.ok('expired code invalid',league_signup_qa.enrollment_claim(o->>'code') is null);
 r:=league_signup_qa.enrollment_claim(c);lease:=(r->>'reservation')::uuid;
 perform pg_temp.ok('claim once',lease is not null and r->>'login_name'=name and league_signup_qa.enrollment_claim(c) is null);
 perform pg_temp.ok('cannot bind unrelated user',not league_signup_qa.enrollment_finish(lease,b));
 denied:=false;begin perform league_signup_qa.enrollment_admin(s,'issue','{"player_id":"p1","consent":true}');exception when others then denied:=true;end;perform pg_temp.ok('cannot reissue during reservation',denied);
 p:=gen_random_uuid();insert into league_signup_qa.users values(p,name||'@league-player.example.com',now(),null,null,jsonb_build_object('league_enrollment_reservation',lease));
 perform pg_temp.ok('wrong reservation cannot bind',not league_signup_qa.enrollment_finish(gen_random_uuid(),p));
 delete from league_signup_qa.school_authorizers where uid=s;
 perform pg_temp.ok('revoked issuer prevents finish',not league_signup_qa.enrollment_finish(lease,p));
 insert into league_signup_qa.school_authorizers values(s);
 passed:=league_signup_qa.enrollment_finish(lease,p);perform pg_temp.ok('bind exact reserved new identity',passed);
 perform pg_temp.ok('binding persisted',exists(select 1 from league_signup_qa.bindings where uid=p and player_id='p1'));
 perform pg_temp.ok('consumed code denied',league_signup_qa.enrollment_claim(c) is null);
 perform pg_temp.ok('same finish retry idempotent',league_signup_qa.enrollment_finish(lease,p) and not league_signup_qa.enrollment_finish(lease,b));
 denied:=false;begin perform league_signup_qa.enrollment_admin(s,'issue','{"player_id":"p1","consent":true}');exception when others then denied:=true;end;perform pg_temp.ok('linked account cannot get new code',denied);
 o:=league_signup_qa.enrollment_admin(s,'issue','{"player_id":"p2","consent":true}');r:=league_signup_qa.enrollment_claim(o->>'code');lease:=(r->>'reservation')::uuid;
 passed:=league_signup_qa.enrollment_abort(lease);perform pg_temp.ok('abort removes claim',passed and league_signup_qa.enrollment_claim(o->>'code') is null);
 perform pg_temp.ok('independent other slot still unbound',not exists(select 1 from league_signup_qa.bindings where player_id='p2'));
 end loop;
end$$;
select count(*) as groups,sum(n) as tests,min(n) as minimum from results;

rollback;