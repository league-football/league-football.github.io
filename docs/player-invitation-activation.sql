
alter table league_player_v1.enrollment_queue add column login_name text generated always as ('p-'||substring(replace(enrollment_id::text,'-','') from 1 for 16)) stored unique;
create table league_player_v1.signup_codes(
 player_id text primary key references league_player_v1.enrollment_queue(player_id),
 digest bytea not null unique, issued_by uuid not null references auth.users(id),
 issued_at timestamptz not null default now(), expires_at timestamptz not null,
 status text not null default 'available' check(status in ('available','reserved','consumed','revoked')),
 reservation uuid unique, reserved_at timestamptz
);
alter table league_player_v1.signup_codes enable row level security;
revoke all on league_player_v1.signup_codes from public,anon,authenticated;
create function league_player_v1.enrollment_staff(u uuid) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from league_player_v1.school_authorizers s join auth.users a on a.id=s.uid where s.uid=u and a.email_confirmed_at is not null and a.deleted_at is null and (a.banned_until is null or a.banned_until<=now()))
$$;
create function league_player_v1.enrollment_admin(u uuid, op text, args jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare l jsonb; pid text; c text; n text; issuer boolean:=league_player_v1.enrollment_staff(u);
begin
 if u is null or not (issuer or exists(select 1 from league_contracts.approval_settings a join auth.users au on au.id=a.primary_user where a.primary_user=u and au.raw_app_meta_data->>'league_admin'='true' and au.deleted_at is null and au.email_confirmed_at is not null and (au.banned_until is null or au.banned_until<=now()))) then raise exception 'not authorized' using errcode='42501';end if;
 select state->'league' into l from league_private.snapshot where id=1;
 if op='list' then
 return jsonb_build_object('can_issue',issuer,'players',(select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','team',p->>'team','login_name',q.login_name,'status',case when b.uid is not null then 'linked' when v.status='reserved' then 'reserved' when v.status='available' and v.expires_at>now() then 'issued' else 'ready' end) order by p->>'team',p->>'name'),'[]'::jsonb) from jsonb_array_elements(l->'players') p join league_player_v1.enrollment_queue q on q.player_id=p->>'id' left join league_player_v1.bindings b on b.player_id=q.player_id left join league_player_v1.signup_codes v on v.player_id=q.player_id));
 elsif op='issue' then
 if not issuer then raise exception 'verified issuer required' using errcode='42501';end if;
 if args->>'consent' is distinct from 'true' then raise exception 'confirm consent';end if;
 pid:=args->>'player_id';perform pg_advisory_xact_lock(734210,hashtext(pid));
 select q.login_name into n from league_player_v1.enrollment_queue q where q.player_id=pid;
 if n is null or not exists(select 1 from jsonb_array_elements(l->'players') p where p->>'id'=pid) or exists(select 1 from league_player_v1.bindings b where b.player_id=pid) then raise exception 'unavailable player';end if;
 if exists(select 1 from league_player_v1.signup_codes z where z.player_id=pid and z.status='reserved') then raise exception 'activation pending';end if;
 c:=encode(extensions.gen_random_bytes(24),'hex');
 insert into league_player_v1.signup_codes(player_id,digest,issued_by,expires_at) values(pid,extensions.digest(c,'sha256'),u,now()+interval '1 day')
 on conflict(player_id) do update set digest=excluded.digest,issued_by=excluded.issued_by,issued_at=now(),expires_at=excluded.expires_at,status='available',reservation=null,reserved_at=null;
 return jsonb_build_object('code',c,'login_name',n,'hours',24);
 else raise exception 'unknown operation';end if;
end $$;
create function league_player_v1.enrollment_claim(code text) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare p text; q league_player_v1.signup_codes%rowtype; lease uuid:=gen_random_uuid(); n text;
begin
 if code is null or code !~ '^[0-9a-f]{48}$' then return null;end if;
 select player_id into p from league_player_v1.signup_codes where digest=extensions.digest(code,'sha256');
 if p is null then return null;end if;
 perform pg_advisory_xact_lock(734210,hashtext(p));
 select * into q from league_player_v1.signup_codes where player_id=p and digest=extensions.digest(code,'sha256') and status='available' and expires_at>now() for update;
 if not found or not league_player_v1.enrollment_staff(q.issued_by) or exists(select 1 from league_player_v1.bindings where player_id=p) or not exists(select 1 from league_private.snapshot s cross join lateral jsonb_array_elements(s.state#>'{league,players}') v where s.id=1 and v->>'id'=p) then return null;end if;
 select login_name into n from league_player_v1.enrollment_queue where player_id=p;
 update league_player_v1.signup_codes set status='reserved',reservation=lease,reserved_at=now() where player_id=p;
 return jsonb_build_object('reservation',lease,'login_name',n);
end $$;
create function league_player_v1.enrollment_finish(lease uuid, new_uid uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare p text; n text; st text; issuer uuid;
begin
 select player_id into p from league_player_v1.signup_codes where reservation=lease and status in ('reserved','consumed');
 if p is null then return false;end if;
 perform pg_advisory_xact_lock(734210,hashtext(p));
 select e.login_name,c.status,c.issued_by into n,st,issuer from league_player_v1.enrollment_queue e join league_player_v1.signup_codes c on c.player_id=e.player_id where e.player_id=p and c.status in ('reserved','consumed') and c.reservation=lease;
 if n is null then return false;end if;
 if st='consumed' then return exists(select 1 from league_player_v1.bindings where uid=new_uid and player_id=p);end if;
 if not league_player_v1.enrollment_staff(issuer) then return false;end if;
 if not exists(select 1 from auth.users a where a.id=new_uid and a.email=n||'@league-player.example.com' and a.raw_app_meta_data->>'league_enrollment_reservation'=lease::text and a.raw_app_meta_data->>'league_admin' is distinct from 'true' and a.email_confirmed_at is not null and a.deleted_at is null) then return false;end if;
 if not exists(select 1 from league_private.snapshot s cross join lateral jsonb_array_elements(s.state#>'{league,players}') v where s.id=1 and v->>'id'=p) then return false;end if;
 insert into league_player_v1.bindings(uid,player_id) values(new_uid,p) on conflict do nothing;
 if not found then return false;end if;
 update league_player_v1.signup_codes set status='consumed' where player_id=p and reservation=lease;
 return true;
end $$;
create function league_player_v1.enrollment_abort(lease uuid) returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
begin update league_player_v1.signup_codes set status='revoked' where reservation=lease and status='reserved'; return found;end $$;
revoke all on function league_player_v1.enrollment_staff(uuid),league_player_v1.enrollment_admin(uuid,text,jsonb),league_player_v1.enrollment_claim(text),league_player_v1.enrollment_finish(uuid,uuid),league_player_v1.enrollment_abort(uuid) from public,anon,authenticated,service_role;
create function public.league_player_enroll_admin(op text,args jsonb default '{}'::jsonb) returns jsonb language sql security definer set search_path=pg_catalog as $$select league_player_v1.enrollment_admin(league_player_v1.active_uid(),op,args)$$;
create function public.league_player_enroll_claim(code text) returns jsonb language sql security definer set search_path=pg_catalog as $$select league_player_v1.enrollment_claim(code)$$;
create function public.league_player_enroll_finish(lease uuid,new_uid uuid) returns boolean language sql security definer set search_path=pg_catalog as $$select league_player_v1.enrollment_finish(lease,new_uid)$$;
create function public.league_player_enroll_abort(lease uuid) returns boolean language sql security definer set search_path=pg_catalog as $$select league_player_v1.enrollment_abort(lease)$$;
revoke all on function public.league_player_enroll_admin(text,jsonb),public.league_player_enroll_claim(text),public.league_player_enroll_finish(uuid,uuid),public.league_player_enroll_abort(uuid) from public,anon,authenticated,service_role;
grant execute on function public.league_player_enroll_admin(text,jsonb) to authenticated;
grant execute on function public.league_player_enroll_claim(text),public.league_player_enroll_finish(uuid,uuid),public.league_player_enroll_abort(uuid) to service_role;
