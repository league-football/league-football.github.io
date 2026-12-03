create or replace function league_contracts.dispatch_v52(s jsonb,d date,adm boolean,cap text,primary_approver boolean,action text,payload jsonb)
returns jsonb language plpgsql set search_path=pg_catalog as $$
declare r jsonb; o league_contracts.offers%rowtype; c league_contracts.contracts%rowtype; amt numeric; player_team text; sid text:=league_contracts.sid(s); pid text:=payload->>'player'; cfg league_contracts.seasons%rowtype; idv uuid;
begin
 if not coalesce(adm,false) and cap is null then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 if action in ('approve','reject','sign_once','sign_clause_once') and not (coalesce(adm,false) and coalesce(primary_approver,false)) then raise exception 'فقط مدیر اول مجاز به تأیید یا رد قرارداد است.' using errcode='42501';end if;
 if action in ('sign_once','sign_clause_once') then
   player_team:=league_market.player(s,pid)->>'team';
   if cap is distinct from '۸/۲' or player_team is distinct from cap then raise exception 'ثبت یک‌مرحله‌ای فقط برای تیم ۸/۲ مجاز است.' using errcode='42501';end if;
   if payload->'player_consent' is distinct from 'true'::jsonb or payload->'captain_consent' is distinct from 'true'::jsonb then raise exception 'رضایت بازیکن و کاپیتان لازم است.';end if;
   r:=league_contracts.dispatch_v52(s,d,adm,cap,primary_approver,case when action='sign_once' then 'offer' else 'offer_clause' end,payload);
   return league_contracts.dispatch_v52(s,d,adm,cap,primary_approver,'approve',jsonb_build_object('offer',r->>'id','player_consent',true,'captain_consent',true));
 end if;
 if action='offer' then
   amt:=league_contracts.clause_amount(payload);
   r:=league_contracts.dispatch_v51(s,d,adm,cap,primary_approver,action,payload);
   update league_contracts.offers set release_clause=amt where id=(r->>'id')::uuid;
   return r;
 end if;
 if action='offer_clause' then
   perform league_contracts.sync(s,d);
   select * into cfg from league_contracts.seasons where season_id=sid;
   if cfg.closed_at is not null then raise exception 'فصل بسته است.';end if;
   player_team:=league_market.player(s,pid)->>'team';
   if player_team is null or (not adm and cap is distinct from player_team) then raise exception 'دسترسی به تیم دیگر مجاز نیست.' using errcode='42501';end if;
   if not (payload ? 'release_clause') then raise exception 'مبلغ بند فسخ را مشخص کنید.';end if;
   amt:=league_contracts.clause_amount(payload);
   select * into c from league_contracts.contracts x where x.season_id=sid and x.player_id=pid and x.team=player_team and x.status='signed' for update;
   if not found then raise exception 'قرارداد فعال وجود ندارد.';end if;
   if c.release_clause is not distinct from amt then raise exception 'مبلغ بند فسخ تغییری نکرده است.';end if;
   if exists(select 1 from league_contracts.offers x where x.season_id=sid and x.player_id=pid and x.status='pending') then raise exception 'پیشنهاد در انتظار وجود دارد.';end if;
   insert into league_contracts.offers(season_id,player_id,team,duration,base_id,created_on,release_clause,kind) values(sid,pid,player_team,c.duration,c.id,d,amt,'clause') returning id into idv;
   return jsonb_build_object('ok',true,'id',idv);
 end if;
 if action='approve' then
   select * into o from league_contracts.offers x where x.id=(payload->>'offer')::uuid and x.season_id=sid and x.status='pending' for update;
   if not found then raise exception 'پیشنهاد معتبر نیست.';end if;
   if o.kind='clause' then
     perform league_contracts.sync(s,d);
     select * into cfg from league_contracts.seasons where season_id=sid;
     if cfg.closed_at is not null then raise exception 'فصل بسته است.';end if;
     if payload->'player_consent' is distinct from 'true'::jsonb or payload->'captain_consent' is distinct from 'true'::jsonb then raise exception 'رضایت بازیکن و کاپیتان لازم است.';end if;
     if (league_market.player(s,o.player_id)->>'team') is distinct from o.team then raise exception 'عضویت بازیکن تغییر کرده است.';end if;
     select * into c from league_contracts.contracts x where x.id=o.base_id and x.season_id=sid and x.player_id=o.player_id and x.team=o.team and x.status='signed' for update;
     if not found then raise exception 'قرارداد قبلی تغییر کرده است.';end if;
     insert into league_contracts.clause_history(contract_id,offer_id,prior_amount,new_amount,changed_on) values(c.id,o.id,c.release_clause,o.release_clause,d);
     update league_contracts.contracts set release_clause=o.release_clause where id=c.id;
     update league_contracts.offers set status='approved',decided_on=d where id=o.id;
     return jsonb_build_object('ok',true,'id',c.id);
   end if;
   r:=league_contracts.dispatch_v51(s,d,adm,cap,primary_approver,action,payload);
   update league_contracts.contracts set release_clause=o.release_clause where id=(r->>'id')::uuid;
   return r;
 end if;
 return league_contracts.dispatch_v51(s,d,adm,cap,primary_approver,action,payload);
end $$;
