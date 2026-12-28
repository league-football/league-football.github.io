-- One eligible manager may approve a valid claimant, including the code issuer.
-- Historical binding rows and pending claims are not rewritten.
ALTER TABLE league_player_v1.bindings ADD COLUMN IF NOT EXISTS approved_by uuid, ADD COLUMN IF NOT EXISTS approved_at timestamptz;
CREATE OR REPLACE FUNCTION league_player_v1.enrollment_admin(u uuid, op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare l jsonb; pid text; c text; n text; issuer boolean:=league_player_v1.enrollment_issuer(u); reviewer boolean:=league_player_v1.enrollment_reviewer(u) or league_player_v1.enrollment_issuer(u); account_kind text;
begin
 if u is null or not (issuer or reviewer) then raise exception 'not authorized' using errcode='42501';end if;
 select state->'league' into l from league_private.snapshot where id=1;
 if op='list' then
 return jsonb_build_object('can_issue',issuer,'can_approve',reviewer,'reviewer_configured',exists(select 1 from auth.users a where league_player_v1.enrollment_reviewer(a.id) or league_player_v1.enrollment_issuer(a.id)),'players',(select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','team',p->>'team','login_name',q.login_name,'account_kind',v.account_kind,'own_pending',coalesce(z.uid=u,false),'manager_reviewed',z.manager_reviewed_at is not null,'can_precheck',z.uid is not null and z.uid<>u and v.issued_by=u and z.manager_reviewed_at is null,'can_finalize',coalesce(reviewer and z.uid<>u and v.status='consumed' and v.requires_review and v.reservation=z.lease and exists(select 1 from auth.users a where a.id=z.uid and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now())),false),'status',case when b.uid is not null then 'linked' when z.uid is not null then 'pending_verification' when v.status='reserved' then 'reserved' when v.status='available' and v.expires_at>now() then 'issued' else 'ready' end) order by p->>'team',p->>'name'),'[]'::jsonb) from jsonb_array_elements(l->'players') p join league_player_v1.enrollment_queue q on q.player_id=p->>'id' left join league_player_v1.bindings b on b.player_id=q.player_id left join league_player_v1.signup_codes v on v.player_id=q.player_id left join league_player_v1.pending_signup z on z.player_id=q.player_id));
 elsif op='issue' then
 if not issuer then raise exception 'verified issuer required' using errcode='42501';end if;
 if args->>'consent' is distinct from 'true' then raise exception 'confirm consent';end if;
 account_kind:=coalesce(args->>'account_kind','new');if account_kind not in ('new','existing') then raise exception 'invalid account kind';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 select q.login_name into n from league_player_v1.enrollment_queue q where q.player_id=pid;
 if n is null or not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) or exists(select 1 from league_player_v1.bindings b where b.player_id=pid) or exists(select 1 from league_player_v1.pending_signup z where z.player_id=pid) then raise exception 'unavailable player';end if;
 if exists(select 1 from league_player_v1.signup_codes z where z.player_id=pid and z.status='reserved') then raise exception 'activation pending';end if;
 c:=encode(extensions.gen_random_bytes(24),'hex');
 insert into league_player_v1.signup_codes(player_id,digest,issued_by,expires_at,requires_review,account_kind) values(pid,extensions.digest(c,'sha256'),u,now()+interval '1 day',true,account_kind)
 on conflict(player_id) do update set digest=excluded.digest,issued_by=excluded.issued_by,issued_at=now(),expires_at=excluded.expires_at,requires_review=excluded.requires_review,account_kind=excluded.account_kind,status='available',reservation=null,reserved_at=null;
 return jsonb_build_object('code',c,'login_name',case when account_kind='new' then n else null end,'hours',24,'requires_review',true,'account_kind',account_kind);
 elsif op='precheck' then
 if args->>'consent' is distinct from 'true' then raise exception 'confirm consent';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 if not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) then raise exception 'unavailable player';end if;
 update league_player_v1.pending_signup z set manager_reviewed_at=coalesce(z.manager_reviewed_at,now()),manager_reviewed_by=u
 from league_player_v1.signup_codes v
 where z.player_id=pid and z.uid<>u and v.player_id=z.player_id and v.reservation=z.lease and v.status='consumed' and v.requires_review and v.issued_by=u
 and exists(select 1 from auth.users a where a.id=z.uid and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()));
 if not found then raise exception 'precheck unavailable' using errcode='42501';end if;
 return jsonb_build_object('status','manager_reviewed');
 elsif op='approve' then
 if not reviewer or args->>'consent' is distinct from 'true' then raise exception 'manager identity verification required' using errcode='42501';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 if not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) then raise exception 'unavailable player';end if;
 insert into league_player_v1.bindings(uid,player_id,approved_by,approved_at)
 select z.uid,z.player_id,u,now() from league_player_v1.pending_signup z
 join league_player_v1.signup_codes v on v.player_id=z.player_id and v.reservation=z.lease and v.status='consumed' and v.requires_review
 join auth.users a on a.id=z.uid and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now())
 where z.player_id=pid and z.uid<>u
 on conflict do nothing;
 if not found then raise exception 'approval unavailable';end if;
 delete from league_player_v1.pending_signup where player_id=pid;
 return jsonb_build_object('status','linked');
 else raise exception 'unknown operation';end if;
end $function$
;
