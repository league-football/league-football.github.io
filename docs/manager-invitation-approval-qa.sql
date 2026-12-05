begin;

create schema league_enroll_review_qa;
create table league_enroll_review_qa.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb);
create table league_enroll_review_qa.approval_settings(primary_user uuid);
create table league_enroll_review_qa.school_authorizers(uid uuid primary key references league_enroll_review_qa.users(id));
create table league_enroll_review_qa.enrollment_queue(player_id text primary key,login_name text not null unique);
create table league_enroll_review_qa.snapshot(id integer primary key,state jsonb);
create table league_enroll_review_qa.bindings(uid uuid primary key references league_enroll_review_qa.users(id),player_id text unique);
create table league_enroll_review_qa.signup_codes(player_id text primary key references league_enroll_review_qa.enrollment_queue(player_id),digest bytea not null unique,issued_by uuid not null references league_enroll_review_qa.users(id),issued_at timestamptz default now(),expires_at timestamptz not null,status text default 'available',reservation uuid unique,reserved_at timestamptz);
CREATE OR REPLACE FUNCTION league_enroll_review_qa.enrollment_staff(u uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select exists(select 1 from league_enroll_review_qa.school_authorizers s join league_enroll_review_qa.users a on a.id=s.uid where s.uid=u and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()))
$function$;

alter table league_enroll_review_qa.signup_codes add column requires_review boolean not null default true;
create table league_enroll_review_qa.pending_signup(
 player_id text primary key references league_enroll_review_qa.enrollment_queue(player_id),
 uid uuid not null unique references league_enroll_review_qa.users(id) on delete cascade,
 lease uuid not null unique,
 created_at timestamptz not null default now()
);
alter table league_enroll_review_qa.pending_signup enable row level security;
revoke all on league_enroll_review_qa.pending_signup from public,anon,authenticated,service_role;
create function league_enroll_review_qa.enrollment_issuer(u uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select league_enroll_review_qa.enrollment_staff(u) or exists(select 1 from league_enroll_review_qa.approval_settings x join league_enroll_review_qa.users a on a.id=x.primary_user where x.primary_user=u and a.raw_app_meta_data->>'league_admin'='true' and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()))
$$;
revoke all on function league_enroll_review_qa.enrollment_issuer(uuid) from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION league_enroll_review_qa.enrollment_admin(u uuid, op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare l jsonb; pid text; c text; n text; issuer boolean:=league_enroll_review_qa.enrollment_issuer(u); reviewer boolean:=league_enroll_review_qa.enrollment_staff(u);
begin
 if u is null or not issuer then raise exception 'not authorized' using errcode='42501';end if;
 select state->'league' into l from league_enroll_review_qa.snapshot where id=1;
 if op='list' then
 return jsonb_build_object('can_issue',issuer,'can_approve',reviewer,'players',(select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','team',p->>'team','login_name',q.login_name,'status',case when b.uid is not null then 'linked' when z.uid is not null then 'pending_verification' when v.status='reserved' then 'reserved' when v.status='available' and v.expires_at>now() then 'issued' else 'ready' end) order by p->>'team',p->>'name'),'[]'::jsonb) from jsonb_array_elements(l->'players') p join league_enroll_review_qa.enrollment_queue q on q.player_id=p->>'id' left join league_enroll_review_qa.bindings b on b.player_id=q.player_id left join league_enroll_review_qa.signup_codes v on v.player_id=q.player_id left join league_enroll_review_qa.pending_signup z on z.player_id=q.player_id));
 elsif op='issue' then
 if not issuer then raise exception 'verified issuer required' using errcode='42501';end if;
 if args->>'consent' is distinct from 'true' then raise exception 'confirm consent';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 select q.login_name into n from league_enroll_review_qa.enrollment_queue q where q.player_id=pid;
 if n is null or not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) or exists(select 1 from league_enroll_review_qa.bindings b where b.player_id=pid) or exists(select 1 from league_enroll_review_qa.pending_signup z where z.player_id=pid) then raise exception 'unavailable player';end if;
 if exists(select 1 from league_enroll_review_qa.signup_codes z where z.player_id=pid and z.status='reserved') then raise exception 'activation pending';end if;
 c:=encode(extensions.gen_random_bytes(24),'hex');
 insert into league_enroll_review_qa.signup_codes(player_id,digest,issued_by,expires_at,requires_review) values(pid,extensions.digest(c,'sha256'),u,now()+interval '1 day',not reviewer)
 on conflict(player_id) do update set digest=excluded.digest,issued_by=excluded.issued_by,issued_at=now(),expires_at=excluded.expires_at,requires_review=excluded.requires_review,status='available',reservation=null,reserved_at=null;
 return jsonb_build_object('code',c,'login_name',n,'hours',24,'requires_review',not reviewer);
 elsif op='approve' then
 if not reviewer or args->>'consent' is distinct from 'true' then raise exception 'independent identity verification required' using errcode='42501';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 if not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) then raise exception 'unavailable player';end if;
 insert into league_enroll_review_qa.bindings(uid,player_id)
 select z.uid,z.player_id from league_enroll_review_qa.pending_signup z
 join league_enroll_review_qa.signup_codes v on v.player_id=z.player_id and v.reservation=z.lease and v.status='consumed' and v.requires_review
 join league_enroll_review_qa.users a on a.id=z.uid and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now())
 where z.player_id=pid and v.issued_by<>u and z.uid<>u
 on conflict do nothing;
 if not found then raise exception 'approval unavailable';end if;
 delete from league_enroll_review_qa.pending_signup where player_id=pid;
 return jsonb_build_object('status','linked');
 else raise exception 'unknown operation';end if;
end $function$;
CREATE OR REPLACE FUNCTION league_enroll_review_qa.enrollment_claim(code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare p text; q league_enroll_review_qa.signup_codes%rowtype; lease uuid:=gen_random_uuid(); n text;
begin
 if code is null or code !~ '^[0-9a-f]{48}$' then return null;end if;
 select player_id into p from league_enroll_review_qa.signup_codes where digest=extensions.digest(code,'sha256');
 if p is null then return null;end if;
 perform pg_advisory_xact_lock(734210,hashtext(p));
 select * into q from league_enroll_review_qa.signup_codes where player_id=p and digest=extensions.digest(code,'sha256') and status='available' and expires_at>now() for update;
 if not found or not league_enroll_review_qa.enrollment_issuer(q.issued_by) or (not q.requires_review and not league_enroll_review_qa.enrollment_staff(q.issued_by)) or exists(select 1 from league_enroll_review_qa.bindings where player_id=p) or not exists(select 1 from league_enroll_review_qa.snapshot s cross join lateral jsonb_array_elements(s.state#>'{league,players}') v where s.id=1 and v->>'id'=p) then return null;end if;
 select login_name into n from league_enroll_review_qa.enrollment_queue where player_id=p;
 update league_enroll_review_qa.signup_codes set status='reserved',reservation=lease,reserved_at=now() where player_id=p;
 return jsonb_build_object('reservation',lease,'login_name',n);
end $function$;
CREATE OR REPLACE FUNCTION league_enroll_review_qa.enrollment_finish(lease uuid, new_uid uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare p text; n text; st text; issuer uuid; review_required boolean;
begin
 select player_id into p from league_enroll_review_qa.signup_codes where reservation=lease and status in ('reserved','consumed');
 if p is null then return false;end if;
 perform pg_advisory_xact_lock(734210,hashtext(p));
 select e.login_name,c.status,c.issued_by,c.requires_review into n,st,issuer,review_required from league_enroll_review_qa.enrollment_queue e join league_enroll_review_qa.signup_codes c on c.player_id=e.player_id where e.player_id=p and c.status in ('reserved','consumed') and c.reservation=lease;
 if n is null then return false;end if;
 if st='consumed' then return exists(select 1 from league_enroll_review_qa.bindings b where b.uid=new_uid and b.player_id=p) or exists(select 1 from league_enroll_review_qa.pending_signup z where z.uid=new_uid and z.player_id=p and z.lease=enrollment_finish.lease);end if;
 if not league_enroll_review_qa.enrollment_issuer(issuer) or (not review_required and not league_enroll_review_qa.enrollment_staff(issuer)) then return false;end if;
 if not exists(select 1 from league_enroll_review_qa.users a where a.id=new_uid and a.email=n||'@league-player.example.com' and a.raw_app_meta_data->>'league_enrollment_reservation'=lease::text and a.raw_app_meta_data->>'league_admin' is distinct from 'true' and a.email_confirmed_at is not null and a.deleted_at is null) then return false;end if;
 if not exists(select 1 from league_enroll_review_qa.snapshot s cross join lateral jsonb_array_elements(s.state#>'{league,players}') v where s.id=1 and v->>'id'=p) then return false;end if;
 if exists(select 1 from league_enroll_review_qa.bindings where uid=new_uid or player_id=p) then return false;end if;
 if review_required then
 insert into league_enroll_review_qa.pending_signup(player_id,uid,lease) values(p,new_uid,lease) on conflict do nothing;
 else
 insert into league_enroll_review_qa.bindings(uid,player_id) values(new_uid,p) on conflict do nothing;
 end if;
 if not found then return false;end if;
 update league_enroll_review_qa.signup_codes set status='consumed' where player_id=p and reservation=lease;
 return true;
end $function$;

create temp table counts(k text primary key,n int);
create function pg_temp.ck(k0 text,ok boolean) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'test failed: %',k0;end if;insert into counts values(k0,1) on conflict(k) do update set n=counts.n+1;end$$;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid; i int; r jsonb; v jsonb; code text; lease uuid; name text; denied boolean; ok boolean;
begin
 insert into league_enroll_review_qa.users values(a,'a@example.com',now(),null,null,'{"league_admin":true}'),(b,'b@example.com',now(),null,null,'{}'),(c,'c@example.com',now(),null,null,'{}');
 insert into league_enroll_review_qa.approval_settings values(a);
 insert into league_enroll_review_qa.school_authorizers values(c);
 insert into league_enroll_review_qa.enrollment_queue values('p1','p-0000000000000001'),('p2','p-0000000000000002');
 insert into league_enroll_review_qa.snapshot values(1,'{"league":{"players":[{"id":"p1","name":"Synthetic 1","team":"A"},{"id":"p2","name":"Synthetic 2","team":"B"}]}}');
 for i in 1..100 loop
 delete from league_enroll_review_qa.bindings;delete from league_enroll_review_qa.pending_signup;delete from league_enroll_review_qa.signup_codes;delete from league_enroll_review_qa.users where id not in(a,b,c);
 v:=league_enroll_review_qa.enrollment_admin(a,'list','{}');perform pg_temp.ck('manager can invite not approve',v->>'can_issue'='true' and v->>'can_approve'='false');
 perform pg_temp.ck('no private role escalation',not league_enroll_review_qa.enrollment_staff(a));
 denied:=false;begin perform league_enroll_review_qa.enrollment_admin(b,'issue','{"player_id":"p1","consent":true}');exception when insufficient_privilege then denied:=true;end;perform pg_temp.ck('ordinary user denied',denied);
 denied:=false;begin perform league_enroll_review_qa.enrollment_admin(a,'issue','{"player_id":"p1"}');exception when others then denied:=true;end;perform pg_temp.ck('consent required',denied);
 r:=league_enroll_review_qa.enrollment_admin(a,'issue','{"player_id":"p1","consent":true}');code:=r->>'code';name:=r->>'login_name';
 perform pg_temp.ck('manager invite requires review',r->>'requires_review'='true' and length(code)=48);
 r:=league_enroll_review_qa.enrollment_claim(code);lease:=(r->>'reservation')::uuid;perform pg_temp.ck('one-time claim',lease is not null and league_enroll_review_qa.enrollment_claim(code) is null);
 d:=gen_random_uuid();insert into league_enroll_review_qa.users values(d,name||'@league-player.example.com',now(),null,null,jsonb_build_object('league_enrollment_reservation',lease));
 ok:=league_enroll_review_qa.enrollment_finish(lease,d);perform pg_temp.ck('finish pending account',ok);
 perform pg_temp.ck('no player access before independent verification',not exists(select 1 from league_enroll_review_qa.bindings where uid=d) and exists(select 1 from league_enroll_review_qa.pending_signup where uid=d and player_id='p1'));
 ok:=league_enroll_review_qa.enrollment_finish(lease,d);perform pg_temp.ck('retry pending finish',ok);
 v:=league_enroll_review_qa.enrollment_admin(a,'list','{}');perform pg_temp.ck('pending status visible',v#>>'{players,0,status}'='pending_verification');
 denied:=false;begin perform league_enroll_review_qa.enrollment_admin(a,'approve','{"player_id":"p1","consent":true}');exception when insufficient_privilege then denied:=true;end;perform pg_temp.ck('manager cannot approve own invite',denied);
 denied:=false;begin perform league_enroll_review_qa.enrollment_admin(a,'issue','{"player_id":"p1","consent":true}');exception when others then denied:=true;end;perform pg_temp.ck('cannot reissue pending account',denied);
 denied:=false;begin perform league_enroll_review_qa.enrollment_admin(c,'approve','{"player_id":"p1"}');exception when insufficient_privilege then denied:=true;end;perform pg_temp.ck('review consent required',denied);
 r:=league_enroll_review_qa.enrollment_admin(c,'approve','{"player_id":"p1","consent":true}');perform pg_temp.ck('independent verified reviewer approves',r->>'status'='linked');
 perform pg_temp.ck('exact binding persists',exists(select 1 from league_enroll_review_qa.bindings where uid=d and player_id='p1') and not exists(select 1 from league_enroll_review_qa.pending_signup where player_id='p1'));
 denied:=false;begin perform league_enroll_review_qa.enrollment_admin(a,'issue','{"player_id":"p1","consent":true}');exception when others then denied:=true;end;perform pg_temp.ck('no code for existing account',denied);
 r:=league_enroll_review_qa.enrollment_admin(c,'issue','{"player_id":"p2","consent":true}');perform pg_temp.ck('verified staff invite preserves previous flow',r->>'requires_review'='false');
 end loop;
end$$;
select count(*) groups,sum(n) checks,min(n) min_per_group from counts;

rollback;