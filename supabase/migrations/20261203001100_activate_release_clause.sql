-- V56: independent release-clause requests in the existing virtual transfer workflow.
alter table league_market.requests add column kind text not null default 'normal' check(kind in ('normal','release_clause')), add column contract_id uuid references league_contracts.contracts(id);
alter table league_market.requests add constraint release_contract_link check((kind='release_clause')=(contract_id is not null));
create function league_market.release_contract(s jsonb,pid text) returns uuid language sql stable set search_path=pg_catalog as $$
 select c.id from league_contracts.contracts c
 where c.player_id=pid and c.season_id=league_contracts.sid(s) and c.status='signed'
 and c.team=league_market.player(s,pid)->>'team' and c.release_clause between 1 and 12
 and (c.end_date is null or c.end_date>league_contracts.day_now())
 and not league_contracts.champion(s)
 and not exists(select 1 from league_contracts.seasons x where x.season_id=c.season_id and (x.closed_at is not null or x.planned_end<=league_contracts.day_now()))
 and not exists(select 1 from league_seasons.archives a where a.season_id=c.season_id)
 order by c.created_at desc limit 1
$$;
create function league_market.release_valid(s jsonb,r league_market.requests) returns boolean language sql stable set search_path=pg_catalog as $$
 select coalesce(r.kind='release_clause' and r.contract_id=league_market.release_contract(s,r.player_id)
 and league_market.eligible(s,league_market.player(s,r.player_id)) and league_market.player(s,r.player_id)->>'team'=r.seller
 and exists(select 1 from league_contracts.contracts c where c.id=r.contract_id and c.release_clause=r.price),false)
$$;
revoke all on function league_market.release_contract(jsonb,text),league_market.release_valid(jsonb,league_market.requests) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION league_market.act_market(action text, player_id_arg text DEFAULT NULL::text, request_id_arg uuid DEFAULT NULL::uuid, confirm_player boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'league_market'
AS $function$
declare u uuid:=auth.uid(); adm boolean:=false; ct text; snap league_private.snapshot%rowtype; s jsonb; p jsonb; l league_market.listings%rowtype; r league_market.requests%rowtype; price_now numeric; buyer_budget numeric; seller_budget numeric; i int; prof jsonb; history_item jsonb; actor_role text:='captain'; event_name text; other league_market.requests%rowtype; can_see boolean; clause_id uuid;
begin
 if u is null then raise exception 'ابتدا وارد حساب شوید.'; end if;
 select coalesce(raw_app_meta_data->>'league_admin','false')='true' into adm from auth.users where id=u and email_confirmed_at is not null;
 if not found then raise exception 'حساب معتبر نیست.'; end if;
 select team into ct from league_market.captain_accounts where user_id=u;
 if not adm and ct is null then raise exception 'حساب مجاز نیست.'; end if;
 if action='read' then
  insert into league_market.seen(user_id,last_id) values(u,coalesce((select max(id) from league_market.events where adm or ct in(buyer,seller)),0)) on conflict(user_id) do update set last_id=greatest(league_market.seen.last_id,excluded.last_id);
  return league_market.view_market();
 end if;
 -- Every market mutation and all administrator snapshot saves serialize on this row.
 select * into snap from league_private.snapshot where id=1 for update;
 if not found then raise exception 'اطلاعات لیگ یافت نشد.'; end if;
 s:=snap.state;can_see:=adm or coalesce(s->>'publishPlayers','false')='true';
 if action='activate_clause' then
  if not can_see or ct is null then raise exception 'فقط کاپیتان خریدار مجاز است.';end if;
  p:=league_market.player(s,player_id_arg);
  if p is null or ct=p->>'team' or not league_market.eligible(s,p) then raise exception 'بازیکن برای انتقال مجاز نیست؛ کاپیتان فعلی باید جانشین تعیین کند.';end if;
  clause_id:=league_market.release_contract(s,player_id_arg);
  if clause_id is null then raise exception 'بند فسخ فعال وجود ندارد.';end if;
  select release_clause into price_now from league_contracts.contracts where id=clause_id;
  if not coalesce(league_market.budget(s,ct)>=price_now,false) or league_market.budget(s,p->>'team') is null then raise exception 'بودجه مجازی کافی یا معتبر نیست.';end if;
  if exists(select 1 from league_market.requests where player_id=player_id_arg and buyer=ct and status in('seller_pending','admin_pending')) then raise exception 'درخواست فعال برای این بازیکن دارید؛ ابتدا آن را لغو کنید.';end if;
  insert into league_market.requests(player_id,player_name,buyer,seller,price,status,buyer_actor,kind,contract_id) values(player_id_arg,p->>'name',ct,p->>'team',price_now,'admin_pending',u,'release_clause',clause_id) returning * into r;
  insert into league_market.events(request_id,actor,actor_role,actor_team,event,player_id,buyer,seller,price) values(r.id,u,'captain',ct,'clause_requested',r.player_id,r.buyer,r.seller,r.price);
 elsif action in ('list','unlist','inquire') then
  if player_id_arg is null or length(player_id_arg)>80 then raise exception 'شناسه نامعتبر است.'; end if;
  p:=league_market.player(s,player_id_arg);
  select * into l from league_market.listings where player_id=player_id_arg;
  if action='unlist' then
   if l.player_id is null or (ct is distinct from l.seller and not adm) then raise exception 'فقط کاپیتان فروشنده یا مدیر مجاز است.'; end if;
   if ct is distinct from l.seller then actor_role:='admin'; end if;
   for other in update league_market.requests set status='cancelled',updated_at=now() where player_id=player_id_arg and kind='normal' and status in('seller_pending','admin_pending') returning * loop
    insert into league_market.events(request_id,actor,actor_role,actor_team,event,player_id,buyer,seller,price) values(other.id,u,actor_role,ct,'listing_removed',other.player_id,other.buyer,other.seller,other.price);
   end loop;
   delete from league_market.listings where player_id=player_id_arg;
   insert into league_market.events(actor,actor_role,actor_team,event,player_id,seller,price) values(u,actor_role,ct,'unlisted',player_id_arg,l.seller,l.price);
  else
   if not can_see then raise exception 'انتشار پرونده‌ها فعال نیست.'; end if;
   if not league_market.eligible(s,p) then raise exception 'پرونده، قیمت، کاپیتان یا قرارداد این بازیکن باید ابتدا توسط مدیر بررسی شود.'; end if;
   price_now:=league_market.num(p->>'price');
   if action='list' then
    if ct is distinct from p->>'team' and not adm then raise exception 'فقط بازیکن تیم خود را می‌توانید بفروشید.'; end if;
    if ct is distinct from p->>'team' then actor_role:='admin'; end if;
    if l.player_id is not null then raise exception 'بازیکن قبلاً در لیست فروش است؛ برای تغییر قیمت ابتدا از لیست خارج کنید.'; end if;
    insert into league_market.listings(player_id,seller,price,actor) values(player_id_arg,p->>'team',price_now,u);
    insert into league_market.events(actor,actor_role,actor_team,event,player_id,seller,price) values(u,actor_role,ct,'listed',player_id_arg,p->>'team',price_now);
   else
    if ct is null or ct=p->>'team' then raise exception 'استعلام فقط برای بازیکن تیم دیگر مجاز است.'; end if;
    if l.player_id is null or l.seller<>p->>'team' or l.price<>price_now then raise exception 'لیست فروش یا قیمت تغییر کرده است.'; end if;
    if not exists(select 1 from league_market.captain_accounts where team=l.seller) then raise exception 'حساب کاپیتان فروشنده هنوز فعال نشده است.'; end if;
    if exists(select 1 from league_market.requests where player_id=player_id_arg and buyer=ct and status in('seller_pending','admin_pending')) then raise exception 'استعلام فعال برای این بازیکن دارید.'; end if;
    insert into league_market.requests(player_id,player_name,buyer,seller,price,status,buyer_actor) values(player_id_arg,p->>'name',ct,l.seller,l.price,'seller_pending',u) returning * into r;
    insert into league_market.events(request_id,actor,actor_role,actor_team,event,player_id,buyer,seller,price) values(r.id,u,'captain',ct,'inquired',r.player_id,r.buyer,r.seller,r.price);
   end if;
  end if;
 elsif action in ('accept','reject','cancel','approve','admin_reject') then
  select * into r from league_market.requests where id=request_id_arg for update;
  if not found or r.status not in('seller_pending','admin_pending') then raise exception 'درخواست فعال نیست.'; end if;
  if action in ('accept','reject') then
   if ct is distinct from r.seller or r.status<>'seller_pending' then raise exception 'فقط کاپیتان فروشنده می‌تواند پاسخ دهد.'; end if;
   if action='accept' then
    p:=league_market.player(s,r.player_id);
    if not league_market.eligible(s,p) or p->>'team' is distinct from r.seller or league_market.num(p->>'price') is distinct from r.price or not exists(select 1 from league_market.listings where player_id=r.player_id and seller=r.seller and price=r.price) then raise exception 'پرونده یا قیمت تغییر کرده؛ درخواست را رد کنید.'; end if;
    update league_market.requests set status='admin_pending',seller_actor=u,updated_at=now() where id=r.id;
    event_name:=case when coalesce(league_market.budget(s,r.buyer)>=r.price,false) then 'seller_accepted' else 'seller_accepted_no_budget' end;
   else update league_market.requests set status='rejected',seller_actor=u,updated_at=now() where id=r.id;event_name:='seller_rejected'; end if;
  elsif action='cancel' then
   if ct is distinct from r.buyer then raise exception 'فقط کاپیتان خریدار می‌تواند لغو کند.'; end if;
   update league_market.requests set status='cancelled',updated_at=now() where id=r.id;event_name:='buyer_cancelled';
  else
   if not adm then raise exception 'فقط مدیر مجاز به تصمیم نهایی است.'; end if;
   if r.kind='release_clause' and not league_contracts.is_primary(adm) then raise exception 'فقط مدیر اول مجاز به تصمیم درباره بند فسخ است.' using errcode='42501';end if;
   actor_role:='admin';
   if action='admin_reject' then
    update league_market.requests set status='rejected',admin_actor=u,updated_at=now() where id=r.id;event_name:='admin_rejected';
   else
    if r.status<>'admin_pending' or confirm_player is not true or (r.kind='normal' and r.seller_actor is null) then raise exception 'رضایت واقعی بازیکن و برای استعلام معمولی موافقت فروشنده لازم است.'; end if;
    p:=league_market.player(s,r.player_id);
    select * into l from league_market.listings where player_id=r.player_id;
    if r.kind='release_clause' then
     if not league_market.release_valid(s,r) then raise exception 'بند فسخ، قرارداد یا مالکیت تغییر کرده؛ انتقال انجام نشد.';end if;
    elsif not league_market.eligible(s,p) or p->>'team' is distinct from r.seller or league_market.num(p->>'price') is distinct from r.price or l.player_id is null or l.seller<>r.seller or l.price<>r.price then raise exception 'قیمت یا مالکیت تغییر کرده؛ انتقال انجام نشد.'; end if;
    buyer_budget:=league_market.budget(s,r.buyer);seller_budget:=league_market.budget(s,r.seller);
    if buyer_budget is null or seller_budget is null or buyer_budget<r.price then raise exception 'بودجه خریدار کافی نیست یا بودجه تیم‌ها معتبر نیست.'; end if;
    select ord-1 into i from jsonb_array_elements(s#>'{league,players}') with ordinality x(v,ord) where v->>'id'=r.player_id;
    s:=jsonb_set(s,array['league','players',i::text,'team'],to_jsonb(r.buyer));
    prof:=coalesce(s->'profiles'->r.player_id,'{}'::jsonb)||jsonb_build_object('team',r.buyer,'contract','دائمی','lastTransfer',to_char(now() at time zone 'Asia/Tehran','YYYY-MM-DD'));
    s:=jsonb_set(s,array['profiles',r.player_id],prof,true);
    s:=jsonb_set(s,'{league,teams}',(select jsonb_agg(case when t->>'name'=r.buyer then t||jsonb_build_object('budget',trim_scale(buyer_budget-r.price)::text||' میلیون تومان') when t->>'name'=r.seller then t||jsonb_build_object('budget',trim_scale(seller_budget+r.price)::text||' میلیون تومان') else t end order by ord) from jsonb_array_elements(s#>'{league,teams}') with ordinality x(t,ord)));
    s:=jsonb_set(s,'{league,teams}',(select jsonb_agg(t||jsonb_build_object('players',coalesce((select jsonb_agg(coalesce(league_market.player(s,v->>'id')->>'name',v->>'name')) from jsonb_array_elements(s#>'{league,players}') v where league_market.player(s,v->>'id')->>'team'=t->>'name'),'[]'::jsonb)) order by ord) from jsonb_array_elements(s#>'{league,teams}') with ordinality x(t,ord)));
    history_item:=jsonb_build_object('title',p->>'name','text',(case when r.kind='release_clause' then 'انتقال با بند فسخ از ' else 'انتقال دائمی از ' end)||r.seller||' به '||r.buyer||' با مبلغ '||trim_scale(r.price)::text||' میلیون تومان؛ تأیید مدیر و رضایت بازیکن ثبت شد.','requestId',r.id,'date',now());
    s:=jsonb_set(s,'{league,latestTransfers}',coalesce(s#>'{league,latestTransfers}','[]'::jsonb)||jsonb_build_array(history_item),true);
    s:=jsonb_set(s,'{league,transferHistory}',coalesce(s#>'{league,transferHistory}','[]'::jsonb)||jsonb_build_array(history_item),true);
    s:=jsonb_set(s,'{league,statuses}',coalesce((select jsonb_agg(v) from jsonb_array_elements(coalesce(s#>'{league,statuses}','[]'::jsonb)) v where not (v->>'title' in (p->>'name',p->>'base_name') and v->>'text'='در لیست فروش')),'[]'::jsonb),true);
    insert into league_private.audit(actor,revision,previous_state) values(u,snap.revision+1,snap.state);
    update league_private.snapshot set state=s,revision=snap.revision+1,updated_at=now() where id=1;
    update league_market.requests set status='completed',admin_actor=u,updated_at=now() where id=r.id;
    for other in update league_market.requests set status='unavailable',updated_at=now() where player_id=r.player_id and id<>r.id and status in ('seller_pending','admin_pending') returning * loop
     insert into league_market.events(request_id,actor,actor_role,actor_team,event,player_id,buyer,seller,price) values(other.id,u,'admin',ct,'sold_elsewhere',other.player_id,other.buyer,other.seller,other.price);
    end loop;
    delete from league_market.listings where player_id=r.player_id;
    event_name:=case when r.kind='release_clause' then 'clause_completed' else 'completed' end;
   end if;
  end if;
  insert into league_market.events(request_id,actor,actor_role,actor_team,event,player_id,buyer,seller,price) values(r.id,u,actor_role,ct,event_name,r.player_id,r.buyer,r.seller,r.price);
 else raise exception 'عملیات نامعتبر است.'; end if;
 return league_market.view_market();
end $function$
;
CREATE OR REPLACE FUNCTION league_market.view_market()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'league_market'
AS $function$
declare u uuid:=auth.uid(); adm boolean:=false; ct text; s jsonb; can_see boolean; seen_id bigint:=0; ls jsonb; managed jsonb:='[]'::jsonb; rs jsonb; ev jsonb; unread bigint:=0; clauses jsonb:='[]'; primary_approver boolean:=false;
begin
 if u is not null then
  select coalesce(raw_app_meta_data->>'league_admin','false')='true' into adm from auth.users where id=u and email_confirmed_at is not null;
  if not found then adm:=false;u:=null; end if;
  select team into ct from league_market.captain_accounts where user_id=u;
 end if;
 select state into s from league_private.snapshot where id=1;
 can_see:=coalesce(adm,false) or coalesce(s->>'publishPlayers','false')='true';
 primary_approver:=league_contracts.is_primary(adm);
 select coalesce(jsonb_agg(jsonb_build_object('player_id',c.player_id,'seller',c.team,'price',c.release_clause,'eligible',league_market.eligible(s,league_market.player(s,c.player_id)))),'[]') into clauses
 from league_contracts.contracts c where can_see and c.id=league_market.release_contract(s,c.player_id);
 select coalesce(jsonb_agg(jsonb_build_object('player_id',l.player_id,'seller',l.seller,'price',l.price,'created_at',l.created_at) order by l.created_at desc),'[]'::jsonb) into ls
 from league_market.listings l cross join lateral (select league_market.player(s,l.player_id) p) z
 where can_see and league_market.eligible(s,z.p) and z.p->>'team'=l.seller and league_market.num(z.p->>'price')=l.price;
 if u is not null and (adm or ct is not null) then
  select coalesce(jsonb_agg(jsonb_build_object('player_id',l.player_id,'seller',l.seller,'price',l.price,'created_at',l.created_at,'valid',coalesce(can_see and league_market.eligible(s,z.p) and z.p->>'team'=l.seller and league_market.num(z.p->>'price')=l.price,false)) order by l.created_at desc),'[]'::jsonb) into managed
  from league_market.listings l cross join lateral (select league_market.player(s,l.player_id) p) z
  where adm or l.seller=ct;
  select coalesce(last_id,0) into seen_id from league_market.seen where user_id=u; seen_id:=coalesce(seen_id,0);
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'player_id',r.player_id,'player_name',case when can_see then r.player_name else 'بازیکن' end,'buyer',r.buyer,'seller',r.seller,'price',r.price,'status',r.status,'kind',r.kind,'created_at',r.created_at,'updated_at',r.updated_at,'funds_ok',coalesce(league_market.budget(s,r.buyer)>=r.price,false),'valid',case when r.kind='release_clause' then league_market.release_valid(s,r) else coalesce(league_market.eligible(s,league_market.player(s,r.player_id)) and exists(select 1 from league_market.listings l where l.player_id=r.player_id and l.seller=r.seller and l.price=r.price) and league_market.player(s,r.player_id)->>'team'=r.seller and league_market.num(league_market.player(s,r.player_id)->>'price')=r.price,false) end) order by r.created_at desc),'[]'::jsonb) into rs from league_market.requests r where (r.kind='normal' and (adm or ct in(r.buyer,r.seller))) or (r.kind='release_clause' and (primary_approver or ct=r.buyer));
  select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc),'[]'::jsonb) into ev from (select id,request_id,actor_role,actor_team,event,player_id,buyer,seller,price,created_at from league_market.events e where (not exists(select 1 from league_market.requests z where z.id=e.request_id and z.kind='release_clause') and (adm or ct in(buyer,seller))) or (exists(select 1 from league_market.requests z where z.id=e.request_id and z.kind='release_clause') and (primary_approver or ct=buyer)) order by id desc limit 200) q;
  select count(*) into unread from league_market.events e where e.id>seen_id and e.actor<>u and ((not exists(select 1 from league_market.requests z where z.id=e.request_id and z.kind='release_clause') and (adm or ct in(e.buyer,e.seller))) or (exists(select 1 from league_market.requests z where z.id=e.request_id and z.kind='release_clause') and (primary_approver or ct=e.buyer)));
 else rs:='[]'; ev:='[]'; end if;
 return jsonb_build_object('admin',coalesce(adm,false),'captain_team',ct,'listings',ls,'managed_listings',managed,'requests',rs,'events',ev,'unread',unread,'published',can_see,'release_clauses',clauses,'can_approve_clause',primary_approver);
end $function$
;
notify pgrst,'reload schema';