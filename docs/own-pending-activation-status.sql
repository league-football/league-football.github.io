CREATE OR REPLACE FUNCTION league_player_v1.run(op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare u uuid:=league_player_v1.active_uid(); staff boolean; cap text; admin boolean; pid text; p jsonb; prof jsonb; l jsonb; snap jsonb; k text; f jsonb; fix jsonb; con uuid; letter text; key_id uuid; rr league_player_v1.requests%rowtype; i league_player_v1.invites%rowtype; code text; intended uuid; target_player text; attempts int; outrows jsonb; oldfields jsonb;
begin
 if u is null then raise exception 'authentication required' using errcode='42501'; end if;
 if args is null or jsonb_typeof(args)<>'object' or length(args::text)>12000 then raise exception 'invalid request'; end if;
 select exists(select 1 from league_player_v1.school_authorizers a where a.uid=u) into staff;
 select exists(select 1 from auth.users a where a.id=u and a.raw_app_meta_data->>'league_admin'='true') into admin;
 select c.team into cap from league_market.captain_accounts c where c.user_id=u;
 select b.player_id into pid from league_player_v1.bindings b where b.uid=u;
 select state into snap from league_private.snapshot where id=1; l:=snap->'league';
 select x into p from jsonb_array_elements(l->'players') x where x->>'id'=pid;
 if p is null then pid:=null; end if;
 if op='issue' then
  if not staff then raise exception 'school authorization required' using errcode='42501'; end if;
  intended:=(args->>'uid')::uuid; target_player:=args->>'player_id';
  if not exists(select 1 from auth.users a where a.id=intended and a.email_confirmed_at is not null and a.deleted_at is null) or not exists(select 1 from jsonb_array_elements(l->'players') x where x->>'id'=target_player) then raise exception 'invalid verified account or player'; end if;
  perform pg_advisory_xact_lock(734210,hashtext(target_player));
  if exists(select 1 from league_player_v1.bindings b where b.uid=intended or b.player_id=target_player) then raise exception 'already linked'; end if;
  update league_player_v1.invites set used_at=now() where used_at is null and (uid=intended or player_id=target_player);
  code:=encode(extensions.gen_random_bytes(24),'hex');
  insert into league_player_v1.invites(uid,player_id,digest,expires_at,issued_by) values(intended,target_player,extensions.digest(code,'sha256'),now()+interval '15 minutes',u);
  return jsonb_build_object('code',code,'expires_minutes',15);
 elsif op='redeem' then
  if pid is not null then return jsonb_build_object('status','already_linked'); end if;
  insert into league_player_v1.limits(uid,window_start,attempts) values(u,now(),1)
  on conflict(uid) do update set attempts=case when league_player_v1.limits.window_start<now()-interval '15 minutes' then 1 else least(1000,league_player_v1.limits.attempts+1) end, window_start=case when league_player_v1.limits.window_start<now()-interval '15 minutes' then now() else league_player_v1.limits.window_start end returning league_player_v1.limits.attempts into attempts;
  if attempts>8 then return jsonb_build_object('status','rate_limited'); end if;
  code:=coalesce(args->>'code','');
  if code !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status','invalid_code'); end if;
  select * into i from league_player_v1.invites v where v.digest=extensions.digest(code,'sha256') and v.uid=u and v.used_at is null and v.expires_at>now() for update;
  if not found or not exists(select 1 from league_player_v1.school_authorizers a where a.uid=i.issued_by) or not exists(select 1 from jsonb_array_elements(l->'players') x where x->>'id'=i.player_id) then return jsonb_build_object('status','invalid_code'); end if;
  insert into league_player_v1.bindings(uid,player_id) values(u,i.player_id) on conflict do nothing;
  if not found then return jsonb_build_object('status','invalid_code'); end if;
  update league_player_v1.invites set used_at=now() where uid=u or player_id=i.player_id;
  return jsonb_build_object('status','linked');
 elsif op='view' then
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'letter',r.letter,'status',r.status,'captain_reply',r.captain_reply,'decision',r.decision,'own',r.owner=u,'can_decide',staff and r.owner<>u and r.status='pending','can_reply',cap is not null and r.target=cap and r.kind='offer' and r.owner<>u and r.status='pending' and r.captain_reply is null) order by r.created_at desc),'[]'::jsonb) into outrows
  from (select * from league_player_v1.requests z where z.created_at>now()-interval '90 days' and (z.owner=u or staff or (z.kind='offer' and z.target=cap)) order by z.created_at desc limit 200) r;
  prof:=snap->'profiles'->pid;
  return jsonb_build_object('linked',pid is not null,'pending_verification',pid is null and exists(select 1 from league_player_v1.pending_signup z where z.uid=u),'admin',admin,'captain_team',cap,'school_staff',staff,'profile',case when pid is not null then jsonb_build_object('name',p->>'name','team',p->>'team','goals',prof->'goals','cups',prof->'cups') else null end,
  'teams',(select coalesce(jsonb_agg(x->>'name'),'[]'::jsonb) from jsonb_array_elements(l->'teams') x),
  'fixtures',case when pid is not null then (select coalesce(jsonb_agg(jsonb_build_object('id',x->>'id','date',x->>'date','home',x->>'home','away',x->>'away','status',x->>'status')),'[]'::jsonb) from jsonb_array_elements(coalesce(l->'weeklyFixtures','[]'::jsonb)) x where x->>'home'=p->>'team' or x->>'away'=p->>'team') else '[]'::jsonb end,
  'contracts',case when pid is not null then (select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'team',c.team,'duration',c.duration,'status',c.status,'release_clause',c.release_clause,'start_date',c.start_date,'end_date',c.end_date)),'[]'::jsonb) from league_contracts.contracts c where c.player_id=pid) else '[]'::jsonb end,
  'requests',outrows);
 elsif op in ('preview','submit') then
  if pid is null then raise exception 'player link required' using errcode='42501'; end if;
  k:=args->>'kind'; oldfields:=args->'fields';
  if jsonb_typeof(oldfields) is distinct from 'object' then raise exception 'invalid fields'; end if;
  f:=jsonb_build_object('note',coalesce(oldfields->>'note',''),'reason',coalesce(oldfields->>'reason',''));
  if k='offer' then
   if not exists(select 1 from jsonb_array_elements(l->'teams') x where x->>'name'=oldfields->>'target' and x->>'name'<>p->>'team') then raise exception 'invalid team'; end if;
   f:=f||jsonb_build_object('target',oldfields->>'target','duration',oldfields->>'duration','clause',oldfields->>'clause');
  elsif k in ('appeal_referee','appeal_result') then
   select x into fix from jsonb_array_elements(coalesce(l->'weeklyFixtures','[]'::jsonb)) x where x->>'id'=oldfields->>'fixture' and (x->>'home'=p->>'team' or x->>'away'=p->>'team') and x->>'status'='played';
   if fix is null then raise exception 'invalid match'; end if;
   f:=f||jsonb_build_object('fixture',fix->>'id','fixture_label',(fix->>'home')||' - '||(fix->>'away')||' ('||(fix->>'date')||')');
  elsif k in ('renew','release') then
   con:=(oldfields->>'contract')::uuid;
   if not exists(select 1 from league_contracts.contracts c where c.id=con and c.player_id=pid and c.status='active') then raise exception 'invalid contract'; end if;
   f:=f||jsonb_build_object('contract',con);
   if k='renew' then f:=f||jsonb_build_object('duration',oldfields->>'duration','clause',oldfields->>'clause'); end if;
  end if;
  letter:=league_player_v1.letter_for(k,p->>'name',p->>'team',f);
  if op='preview' then return jsonb_build_object('letter',letter); end if;
  key_id:=(args->>'request_key')::uuid;
  if key_id is null or args->>'confirmed_letter' is distinct from letter then raise exception 'confirm preview first'; end if;
  perform pg_advisory_xact_lock(734211,hashtext(u::text));
  select * into rr from league_player_v1.requests r where r.owner=u and r.request_key=key_id;
  if found then
   if rr.kind<>k or rr.fields<>f then raise exception 'request key already used'; end if;
   return jsonb_build_object('id',rr.id,'status',rr.status);
  end if;
  if (select count(*) from league_player_v1.requests r where r.owner=u and r.created_at>now()-interval '1 day')>=10 then raise exception 'daily request limit'; end if;
  insert into league_player_v1.requests(owner,player_id,kind,fields,letter,target,request_key) values(u,pid,k,f,letter,case when k='offer' then f->>'target' end,key_id) returning * into rr;
  return jsonb_build_object('id',rr.id,'status',rr.status);
 elsif op in ('decide','reply') then
  select * into rr from league_player_v1.requests r where r.id=(args->>'id')::uuid and r.created_at>now()-interval '90 days' for update;
  if not found or rr.owner=u or rr.status<>'pending' then raise exception 'request not available' using errcode='42501'; end if;
  if op='decide' then
   if not staff or coalesce(args->>'status','') not in ('accepted','rejected') or length(btrim(coalesce(args->>'reason',''))) not between 5 and 500 then raise exception 'not permitted or invalid decision' using errcode='42501'; end if;
   update league_player_v1.requests set status=args->>'status',decision=btrim(args->>'reason'),updated_at=now() where id=rr.id;
  else
   if cap is null or rr.target is distinct from cap or rr.kind<>'offer' or rr.captain_reply is not null or coalesce(args->>'reply','') not in ('interested','declined') then raise exception 'not permitted' using errcode='42501'; end if;
   update league_player_v1.requests set captain_reply=args->>'reply',updated_at=now() where id=rr.id;
  end if;
  return jsonb_build_object('status','saved');
 else raise exception 'unknown operation'; end if;
end $function$;