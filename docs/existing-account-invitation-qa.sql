begin;
create schema league_existing_qa;
create table league_existing_qa.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb);
create table league_existing_qa.approval_settings(primary_user uuid);
create table league_existing_qa.school_authorizers(uid uuid primary key);
create table league_existing_qa.enrollment_queue(player_id text primary key,login_name text not null unique);
create table league_existing_qa.snapshot(id integer primary key,state jsonb);
create table league_existing_qa.bindings(uid uuid primary key,player_id text unique);
create table league_existing_qa.signup_codes(player_id text primary key,digest bytea not null unique,issued_by uuid not null,issued_at timestamptz default now(),expires_at timestamptz not null,status text default 'available',reservation uuid unique,reserved_at timestamptz,requires_review boolean not null default true);
create table league_existing_qa.pending_signup(player_id text primary key,uid uuid not null unique,lease uuid not null unique);
create table league_existing_qa.limits(uid uuid primary key,window_start timestamptz,attempts integer);
CREATE OR REPLACE FUNCTION league_existing_qa.enrollment_staff(u uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select exists(select 1 from league_existing_qa.school_authorizers s join league_existing_qa.users a on a.id=s.uid where s.uid=u and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()))
$function$;
CREATE OR REPLACE FUNCTION league_existing_qa.enrollment_issuer(u uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select league_existing_qa.enrollment_staff(u) or exists(select 1 from league_existing_qa.approval_settings x join league_existing_qa.users a on a.id=x.primary_user where x.primary_user=u and a.raw_app_meta_data->>'league_admin'='true' and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()))
$function$;
alter table league_existing_qa.signup_codes add column account_kind text not null default 'new' check(account_kind in ('new','existing'));
create function league_existing_qa.claim_existing(u uuid,args jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare c text; pid text; q league_existing_qa.signup_codes%rowtype; lease uuid:=gen_random_uuid(); tries integer;
begin
 if u is null or not exists(select 1 from league_existing_qa.users a where a.id=u and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now())) then raise exception 'authentication required' using errcode='42501';end if;
 if exists(select 1 from league_existing_qa.bindings b where b.uid=u) then return jsonb_build_object('status','already_linked');end if;
 if exists(select 1 from league_existing_qa.pending_signup z where z.uid=u) then return jsonb_build_object('status','pending_verification');end if;
 if args->>'consent' is distinct from 'true' then return jsonb_build_object('status','consent_required');end if;
 perform pg_advisory_xact_lock(734212,hashtext(u::text));
 insert into league_existing_qa.limits(uid,window_start,attempts) values(u,now(),1)
 on conflict(uid) do update set attempts=case when league_existing_qa.limits.window_start<now()-interval '15 minutes' then 1 else least(1000,league_existing_qa.limits.attempts+1) end,window_start=case when league_existing_qa.limits.window_start<now()-interval '15 minutes' then now() else league_existing_qa.limits.window_start end returning attempts into tries;
 if tries>8 then return jsonb_build_object('status','rate_limited');end if;
 c:=coalesce(args->>'code','');
 if c !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status','invalid_code');end if;
 select v.player_id into pid from league_existing_qa.signup_codes v where v.digest=extensions.digest(c,'sha256');
 if pid is null then return jsonb_build_object('status','invalid_code');end if;
 perform pg_advisory_xact_lock(734210,hashtext(pid));
 select * into q from league_existing_qa.signup_codes v where v.player_id=pid and v.digest=extensions.digest(c,'sha256') and v.status='available' and v.expires_at>now() and v.account_kind='existing' and v.requires_review for update;
 if not found or not league_existing_qa.enrollment_issuer(q.issued_by) or not exists(select 1 from league_existing_qa.snapshot s cross join lateral jsonb_array_elements(s.state#>'{league,players}') v where s.id=1 and v->>'id'=pid) or exists(select 1 from league_existing_qa.bindings b where b.uid=u or b.player_id=pid) then return jsonb_build_object('status','invalid_code');end if;
 insert into league_existing_qa.pending_signup(player_id,uid,lease) values(pid,u,lease) on conflict do nothing;
 if not found then return jsonb_build_object('status','invalid_code');end if;
 update league_existing_qa.signup_codes v set status='consumed',reservation=lease,reserved_at=now() where v.player_id=pid;
 return jsonb_build_object('status','pending_verification');
end$$;
revoke all on function league_existing_qa.claim_existing(uuid,jsonb) from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION league_existing_qa.enrollment_admin(u uuid, op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare l jsonb; pid text; c text; n text; issuer boolean:=league_existing_qa.enrollment_issuer(u); reviewer boolean:=league_existing_qa.enrollment_staff(u); account_kind text;
begin
 if u is null or not issuer then raise exception 'not authorized' using errcode='42501';end if;
 select state->'league' into l from league_existing_qa.snapshot where id=1;
 if op='list' then
 return jsonb_build_object('can_issue',issuer,'can_approve',reviewer,'players',(select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','team',p->>'team','login_name',q.login_name,'account_kind',v.account_kind,'status',case when b.uid is not null then 'linked' when z.uid is not null then 'pending_verification' when v.status='reserved' then 'reserved' when v.status='available' and v.expires_at>now() then 'issued' else 'ready' end) order by p->>'team',p->>'name'),'[]'::jsonb) from jsonb_array_elements(l->'players') p join league_existing_qa.enrollment_queue q on q.player_id=p->>'id' left join league_existing_qa.bindings b on b.player_id=q.player_id left join league_existing_qa.signup_codes v on v.player_id=q.player_id left join league_existing_qa.pending_signup z on z.player_id=q.player_id));
 elsif op='issue' then
 if not issuer then raise exception 'verified issuer required' using errcode='42501';end if;
 if args->>'consent' is distinct from 'true' then raise exception 'confirm consent';end if;
 account_kind:=coalesce(args->>'account_kind','new');if account_kind not in ('new','existing') then raise exception 'invalid account kind';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 select q.login_name into n from league_existing_qa.enrollment_queue q where q.player_id=pid;
 if n is null or not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) or exists(select 1 from league_existing_qa.bindings b where b.player_id=pid) or exists(select 1 from league_existing_qa.pending_signup z where z.player_id=pid) then raise exception 'unavailable player';end if;
 if exists(select 1 from league_existing_qa.signup_codes z where z.player_id=pid and z.status='reserved') then raise exception 'activation pending';end if;
 c:=encode(extensions.gen_random_bytes(24),'hex');
 insert into league_existing_qa.signup_codes(player_id,digest,issued_by,expires_at,requires_review,account_kind) values(pid,extensions.digest(c,'sha256'),u,now()+interval '1 day',not reviewer or account_kind='existing',account_kind)
 on conflict(player_id) do update set digest=excluded.digest,issued_by=excluded.issued_by,issued_at=now(),expires_at=excluded.expires_at,requires_review=excluded.requires_review,account_kind=excluded.account_kind,status='available',reservation=null,reserved_at=null;
 return jsonb_build_object('code',c,'login_name',case when account_kind='new' then n else null end,'hours',24,'requires_review',not reviewer or account_kind='existing','account_kind',account_kind);
 elsif op='approve' then
 if not reviewer or args->>'consent' is distinct from 'true' then raise exception 'independent identity verification required' using errcode='42501';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 if not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) then raise exception 'unavailable player';end if;
 insert into league_existing_qa.bindings(uid,player_id)
 select z.uid,z.player_id from league_existing_qa.pending_signup z
 join league_existing_qa.signup_codes v on v.player_id=z.player_id and v.reservation=z.lease and v.status='consumed' and v.requires_review
 join league_existing_qa.users a on a.id=z.uid and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now())
 where z.player_id=pid and v.issued_by<>u and z.uid<>u
 on conflict do nothing;
 if not found then raise exception 'approval unavailable';end if;
 delete from league_existing_qa.pending_signup where player_id=pid;
 return jsonb_build_object('status','linked');
 else raise exception 'unknown operation';end if;
end $function$;
CREATE OR REPLACE FUNCTION league_existing_qa.enrollment_claim(code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare p text; q league_existing_qa.signup_codes%rowtype; lease uuid:=gen_random_uuid(); n text;
begin
 if code is null or code !~ '^[0-9a-f]{48}$' then return null;end if;
 select player_id into p from league_existing_qa.signup_codes where digest=extensions.digest(code,'sha256');
 if p is null then return null;end if;
 perform pg_advisory_xact_lock(734210,hashtext(p));
 select * into q from league_existing_qa.signup_codes where player_id=p and digest=extensions.digest(code,'sha256') and status='available' and expires_at>now() and account_kind='new' for update;
 if not found or not league_existing_qa.enrollment_issuer(q.issued_by) or (not q.requires_review and not league_existing_qa.enrollment_staff(q.issued_by)) or exists(select 1 from league_existing_qa.bindings where player_id=p) or not exists(select 1 from league_existing_qa.snapshot s cross join lateral jsonb_array_elements(s.state#>'{league,players}') v where s.id=1 and v->>'id'=p) then return null;end if;
 select login_name into n from league_existing_qa.enrollment_queue where player_id=p;
 update league_existing_qa.signup_codes set status='reserved',reservation=lease,reserved_at=now() where player_id=p;
 return jsonb_build_object('reservation',lease,'login_name',n);
end $function$;

create temp table counts(k text primary key,n int);
create function pg_temp.ck(k0 text,ok boolean) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'test failed: %',k0;end if;insert into counts values(k0,1) on conflict(k) do update set n=counts.n+1;end$$;
do $$
declare a uuid:=gen_random_uuid(); reviewer uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); i integer; v jsonb; code text; oldcode text; denied boolean;
begin
 insert into league_existing_qa.users values(a,now(),null,null,'{"league_admin":true}'),(reviewer,now(),null,null,'{}'),(b,now(),null,null,'{}'),(c,now(),null,null,'{}');
 insert into league_existing_qa.approval_settings values(a);insert into league_existing_qa.school_authorizers values(reviewer);
 insert into league_existing_qa.enrollment_queue values('p1','p-0000000000000001'),('p2','p-0000000000000002');
 insert into league_existing_qa.snapshot values(1,'{"league":{"players":[{"id":"p1","name":"Synthetic 1","team":"A"},{"id":"p2","name":"Synthetic 2","team":"B"}]}}');
 for i in 1..100 loop
 delete from league_existing_qa.bindings;delete from league_existing_qa.pending_signup;delete from league_existing_qa.signup_codes;delete from league_existing_qa.limits;
 v:=league_existing_qa.enrollment_admin(a,'issue','{"player_id":"p1","account_kind":"existing","consent":true}');code:=v->>'code';
 perform pg_temp.ck('existing invitation correct kind',v->>'account_kind'='existing' and v->>'requires_review'='true' and v->>'login_name' is null);
 perform pg_temp.ck('existing invite cannot create new account',league_existing_qa.enrollment_claim(code) is null);
 v:=league_existing_qa.claim_existing(b,jsonb_build_object('code',code));perform pg_temp.ck('consent required',v->>'status'='consent_required');
 v:=league_existing_qa.claim_existing(b,jsonb_build_object('code',code,'consent',true));perform pg_temp.ck('existing account submitted',v->>'status'='pending_verification');
 perform pg_temp.ck('no binding before approval',not exists(select 1 from league_existing_qa.bindings where uid=b) and exists(select 1 from league_existing_qa.pending_signup where uid=b and player_id='p1'));
 v:=league_existing_qa.claim_existing(c,jsonb_build_object('code',code,'consent',true));perform pg_temp.ck('second account cannot redeem',v->>'status'='invalid_code');
 v:=league_existing_qa.claim_existing(b,jsonb_build_object('code',code,'consent',true));perform pg_temp.ck('idempotent pending',v->>'status'='pending_verification');
 denied:=false;begin perform league_existing_qa.enrollment_admin(a,'approve','{"player_id":"p1","consent":true}');exception when insufficient_privilege then denied:=true;end;perform pg_temp.ck('issuer not reviewer',denied);
 v:=league_existing_qa.enrollment_admin(reviewer,'approve','{"player_id":"p1","consent":true}');perform pg_temp.ck('independent approval',v->>'status'='linked');
 perform pg_temp.ck('exact existing uid retained',exists(select 1 from league_existing_qa.bindings where uid=b and player_id='p1') and not exists(select 1 from league_existing_qa.pending_signup where uid=b));
 v:=league_existing_qa.enrollment_admin(a,'issue','{"player_id":"p2","account_kind":"new","consent":true}');oldcode:=v->>'code';
 v:=league_existing_qa.claim_existing(c,jsonb_build_object('code',oldcode,'consent',true));perform pg_temp.ck('new invite cannot bind existing',v->>'status'='invalid_code');
 v:=league_existing_qa.enrollment_admin(a,'issue','{"player_id":"p2","account_kind":"existing","consent":true}');code:=v->>'code';
 update league_existing_qa.signup_codes set expires_at=now()-interval '1 second' where player_id='p2';
 v:=league_existing_qa.claim_existing(c,jsonb_build_object('code',code,'consent',true));perform pg_temp.ck('expired rejected',v->>'status'='invalid_code');
 v:=league_existing_qa.claim_existing(b,jsonb_build_object('code',code,'consent',true));perform pg_temp.ck('linked uid cannot switch',v->>'status'='already_linked');
 end loop;
end$$;
select count(*) groups,sum(n) checks,min(n) min_per_group from counts;
rollback;