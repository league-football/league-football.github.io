begin;
create schema league_review_qa;
create table league_review_qa.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb);
create table league_review_qa.approval_settings(primary_user uuid);
create table league_review_qa.school_authorizers(uid uuid primary key);
create table league_review_qa.enrollment_queue(player_id text primary key,login_name text not null unique);
create table league_review_qa.snapshot(id integer primary key,state jsonb);
create table league_review_qa.bindings(uid uuid primary key,player_id text unique);
create table league_review_qa.signup_codes(player_id text primary key,digest bytea not null unique,issued_by uuid not null,issued_at timestamptz default now(),expires_at timestamptz not null,status text default 'available',reservation uuid unique,reserved_at timestamptz,requires_review boolean not null default true,account_kind text not null default 'new');
create table league_review_qa.pending_signup(player_id text primary key,uid uuid not null unique,lease uuid not null unique);
CREATE OR REPLACE FUNCTION league_review_qa.enrollment_staff(u uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select exists(select 1 from league_review_qa.school_authorizers s join league_review_qa.users a on a.id=s.uid where s.uid=u and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()))
$function$;
CREATE OR REPLACE FUNCTION league_review_qa.enrollment_issuer(u uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 select league_review_qa.enrollment_staff(u) or exists(select 1 from league_review_qa.approval_settings x join league_review_qa.users a on a.id=x.primary_user where x.primary_user=u and a.raw_app_meta_data->>'league_admin'='true' and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()))
$function$;
alter table league_review_qa.pending_signup add column manager_reviewed_at timestamptz, add column manager_reviewed_by uuid references league_review_qa.users(id) on delete set null;
CREATE OR REPLACE FUNCTION league_review_qa.enrollment_admin(u uuid, op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare l jsonb; pid text; c text; n text; issuer boolean:=league_review_qa.enrollment_issuer(u); reviewer boolean:=league_review_qa.enrollment_staff(u); account_kind text;
begin
 if u is null or not issuer then raise exception 'not authorized' using errcode='42501';end if;
 select state->'league' into l from league_review_qa.snapshot where id=1;
 if op='list' then
 return jsonb_build_object('can_issue',issuer,'can_approve',reviewer,'reviewer_configured',exists(select 1 from league_review_qa.school_authorizers sa where league_review_qa.enrollment_staff(sa.uid)),'players',(select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','team',p->>'team','login_name',q.login_name,'account_kind',v.account_kind,'own_pending',coalesce(z.uid=u,false),'manager_reviewed',z.manager_reviewed_at is not null,'can_precheck',z.uid is not null and z.uid<>u and v.issued_by=u and z.manager_reviewed_at is null,'can_finalize',reviewer and z.uid is not null and z.uid<>u and v.issued_by<>u,'status',case when b.uid is not null then 'linked' when z.uid is not null then 'pending_verification' when v.status='reserved' then 'reserved' when v.status='available' and v.expires_at>now() then 'issued' else 'ready' end) order by p->>'team',p->>'name'),'[]'::jsonb) from jsonb_array_elements(l->'players') p join league_review_qa.enrollment_queue q on q.player_id=p->>'id' left join league_review_qa.bindings b on b.player_id=q.player_id left join league_review_qa.signup_codes v on v.player_id=q.player_id left join league_review_qa.pending_signup z on z.player_id=q.player_id));
 elsif op='issue' then
 if not issuer then raise exception 'verified issuer required' using errcode='42501';end if;
 if args->>'consent' is distinct from 'true' then raise exception 'confirm consent';end if;
 account_kind:=coalesce(args->>'account_kind','new');if account_kind not in ('new','existing') then raise exception 'invalid account kind';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 select q.login_name into n from league_review_qa.enrollment_queue q where q.player_id=pid;
 if n is null or not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) or exists(select 1 from league_review_qa.bindings b where b.player_id=pid) or exists(select 1 from league_review_qa.pending_signup z where z.player_id=pid) then raise exception 'unavailable player';end if;
 if exists(select 1 from league_review_qa.signup_codes z where z.player_id=pid and z.status='reserved') then raise exception 'activation pending';end if;
 c:=encode(extensions.gen_random_bytes(24),'hex');
 insert into league_review_qa.signup_codes(player_id,digest,issued_by,expires_at,requires_review,account_kind) values(pid,extensions.digest(c,'sha256'),u,now()+interval '1 day',not reviewer or account_kind='existing',account_kind)
 on conflict(player_id) do update set digest=excluded.digest,issued_by=excluded.issued_by,issued_at=now(),expires_at=excluded.expires_at,requires_review=excluded.requires_review,account_kind=excluded.account_kind,status='available',reservation=null,reserved_at=null;
 return jsonb_build_object('code',c,'login_name',case when account_kind='new' then n else null end,'hours',24,'requires_review',not reviewer or account_kind='existing','account_kind',account_kind);
 elsif op='precheck' then
 if args->>'consent' is distinct from 'true' then raise exception 'confirm consent';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 if not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) then raise exception 'unavailable player';end if;
 update league_review_qa.pending_signup z set manager_reviewed_at=coalesce(z.manager_reviewed_at,now()),manager_reviewed_by=u
 from league_review_qa.signup_codes v
 where z.player_id=pid and z.uid<>u and v.player_id=z.player_id and v.reservation=z.lease and v.status='consumed' and v.requires_review and v.issued_by=u
 and exists(select 1 from league_review_qa.users a where a.id=z.uid and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()));
 if not found then raise exception 'precheck unavailable' using errcode='42501';end if;
 return jsonb_build_object('status','manager_reviewed');
 elsif op='approve' then
 if not reviewer or args->>'consent' is distinct from 'true' then raise exception 'independent identity verification required' using errcode='42501';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 if not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) then raise exception 'unavailable player';end if;
 insert into league_review_qa.bindings(uid,player_id)
 select z.uid,z.player_id from league_review_qa.pending_signup z
 join league_review_qa.signup_codes v on v.player_id=z.player_id and v.reservation=z.lease and v.status='consumed' and v.requires_review
 join league_review_qa.users a on a.id=z.uid and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now())
 where z.player_id=pid and v.issued_by<>u and z.uid<>u
 on conflict do nothing;
 if not found then raise exception 'approval unavailable';end if;
 delete from league_review_qa.pending_signup where player_id=pid;
 return jsonb_build_object('status','linked');
 else raise exception 'unknown operation';end if;
end $function$;
create temp table counts(k text primary key,n int);
create function pg_temp.ck(k0 text,ok boolean) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'test failed: %',k0;end if;insert into counts values(k0,1) on conflict(k) do update set n=counts.n+1;end$$;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); lease1 uuid:=gen_random_uuid(); lease2 uuid:=gen_random_uuid(); i int; v jsonb; e jsonb; denied boolean;
begin
 insert into league_review_qa.users values(a,now(),null,null,'{"league_admin":true}'),(b,now(),null,null,'{}'),(c,now(),null,null,'{}');
 insert into league_review_qa.approval_settings values(a);
 insert into league_review_qa.enrollment_queue values('p1','p-0000000000000001'),('p2','p-0000000000000002');
 insert into league_review_qa.snapshot values(1,'{"league":{"players":[{"id":"p1","name":"Synthetic 1","team":"A"},{"id":"p2","name":"Synthetic 2","team":"B"}]}}');
 for i in 1..100 loop
 delete from league_review_qa.bindings;delete from league_review_qa.pending_signup;delete from league_review_qa.signup_codes;delete from league_review_qa.school_authorizers;
 insert into league_review_qa.signup_codes(player_id,digest,issued_by,expires_at,status,reservation,requires_review) values('p1',extensions.digest('one','sha256'),a,now()+interval '1 day','consumed',lease1,true),('p2',extensions.digest('two','sha256'),a,now()+interval '1 day','consumed',lease2,true);
 insert into league_review_qa.pending_signup(player_id,uid,lease) values('p1',a,lease1),('p2',b,lease2);
 v:=league_review_qa.enrollment_admin(a,'list','{}');select x into e from jsonb_array_elements(v->'players') x where x->>'id'='p1';
 perform pg_temp.ck('no reviewer shown',v->>'reviewer_configured'='false');perform pg_temp.ck('own pending shown',e->>'own_pending'='true' and e->>'can_precheck'='false' and e->>'can_finalize'='false');
 select x into e from jsonb_array_elements(v->'players') x where x->>'id'='p2';perform pg_temp.ck('other precheck allowed',e->>'can_precheck'='true' and e->>'can_finalize'='false');
 denied:=false;begin perform league_review_qa.enrollment_admin(a,'precheck','{"player_id":"p1","consent":true}');exception when insufficient_privilege then denied:=true;end;perform pg_temp.ck('self precheck denied',denied);
 denied:=false;begin perform league_review_qa.enrollment_admin(b,'precheck','{"player_id":"p2","consent":true}');exception when insufficient_privilege then denied:=true;end;perform pg_temp.ck('ordinary user denied',denied);
 v:=league_review_qa.enrollment_admin(a,'precheck','{"player_id":"p2","consent":true}');perform pg_temp.ck('precheck stored',v->>'status'='manager_reviewed' and exists(select 1 from league_review_qa.pending_signup where player_id='p2' and manager_reviewed_by=a));
 perform pg_temp.ck('precheck does not bind',not exists(select 1 from league_review_qa.bindings));
 denied:=false;begin perform league_review_qa.enrollment_admin(a,'approve','{"player_id":"p2","consent":true}');exception when insufficient_privilege then denied:=true;end;perform pg_temp.ck('issuer cannot finalize',denied);
 insert into league_review_qa.school_authorizers values(c);
 v:=league_review_qa.enrollment_admin(c,'list','{}');select x into e from jsonb_array_elements(v->'players') x where x->>'id'='p1';perform pg_temp.ck('reviewer can finalize manager',v->>'reviewer_configured'='true' and e->>'can_finalize'='true');
 v:=league_review_qa.enrollment_admin(c,'approve','{"player_id":"p1","consent":true}');perform pg_temp.ck('independent self-account review',v->>'status'='linked' and exists(select 1 from league_review_qa.bindings where uid=a and player_id='p1'));
 v:=league_review_qa.enrollment_admin(c,'approve','{"player_id":"p2","consent":true}');perform pg_temp.ck('independent other account review',v->>'status'='linked' and exists(select 1 from league_review_qa.bindings where uid=b and player_id='p2'));
 end loop;
end$$;select count(*) groups,sum(n) checks,min(n) min_per_group from counts;
rollback;