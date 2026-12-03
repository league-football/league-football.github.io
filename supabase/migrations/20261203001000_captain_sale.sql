-- V55: sporting captain succession and listing in one transaction.
-- Team account authorization remains separate from the sporting designation.
create function league_market.captain_sale_state(s jsonb, ct text, outgoing_id text, successor_id text)
returns jsonb language plpgsql immutable set search_path=pg_catalog as $$
declare p jsonb; q jsonb; t jsonb; n jsonb;
begin
 p:=league_market.player(s,outgoing_id);q:=league_market.player(s,successor_id);
 if ct is null or p is null or q is null or outgoing_id=successor_id or p->>'team' is distinct from ct or q->>'team' is distinct from ct or q->>'base_team' is distinct from ct or p->>'base_team' is distinct from ct then
  raise exception 'جانشین باید بازیکن دیگری از همان تیم باشد.' using errcode='42501';
 end if;
 select x into t from jsonb_array_elements(s#>'{league,teams}') x where x->>'name'=ct;
 if t is null or not coalesce(t->>'captain' in (p->>'name',p->>'base_name'),false) then raise exception 'بازیکن دیگر کاپیتان فعلی نیست.';end if;
 if nullif(trim(q->>'name'),'') is null or q->>'name' in (p->>'name',p->>'base_name') or exists(select 1 from jsonb_array_elements(s#>'{league,players}') x where x->>'id'<>successor_id and league_market.player(s,x->>'id')->>'team'=ct and league_market.player(s,x->>'id')->>'name'=q->>'name') then raise exception 'نام جانشین باید یکتا باشد.';end if;
 if coalesce(q->>'contract','') like '%قرض%' or exists(select 1 from jsonb_array_elements(coalesce(s#>'{league,loans}','[]')) l where l->>'player' in (q->>'name',q->>'base_name') and coalesce(l->>'state','') !~ '(پایان|تمام|بازگشت|لغو|منقضی|خاتمه)') then raise exception 'بازیکن قرضی فعال نمی‌تواند جانشین شود.';end if;
 n:=jsonb_set(s,'{league,teams}',(select jsonb_agg(case when x->>'name'=ct then x||jsonb_build_object('captain',q->>'name') else x end order by ord) from jsonb_array_elements(s#>'{league,teams}') with ordinality z(x,ord)));
 n:=jsonb_set(n,'{league,captains}',coalesce((select jsonb_agg(case when x->>'team'=ct then x||jsonb_build_object('name',q->>'name','note','کاپیتان فعلی تیم') else x end order by ord) from jsonb_array_elements(coalesce(n#>'{league,captains}','[]')) with ordinality z(x,ord)),'[]'),true);
 if not exists(select 1 from jsonb_array_elements(n#>'{league,captains}') x where x->>'team'=ct) then n:=jsonb_set(n,'{league,captains}',(n#>'{league,captains}')||jsonb_build_array(jsonb_build_object('team',ct,'name',q->>'name','note','کاپیتان فعلی تیم')));end if;
 if not league_market.eligible(n,league_market.player(n,outgoing_id)) then raise exception 'قیمت، تیم یا قرارداد بازیکن برای فروش معتبر نیست.';end if;
 return n;
end $$;
create function league_market.captain_sale(player_id_arg text,successor_id_arg text,consent_arg boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=auth.uid();ct text;snap league_private.snapshot%rowtype;n jsonb;
begin
 if u is null or consent_arg is not true then raise exception 'ورود و موافقت کاپیتان بعدی لازم است.' using errcode='42501';end if;
 select c.team into ct from league_market.captain_accounts c join auth.users a on a.id=c.user_id where c.user_id=u and a.email_confirmed_at is not null;
 if ct is null then raise exception 'فقط حساب کاپیتان همان تیم مجاز است.' using errcode='42501';end if;
 select * into snap from league_private.snapshot where id=1 for update;
 if coalesce(snap.state->>'publishPlayers','false')<>'true' then raise exception 'پرونده‌ها منتشر نشده‌اند.';end if;
 if exists(select 1 from league_market.listings where player_id in (player_id_arg,successor_id_arg)) then raise exception 'ابتدا لیست فروش فعال بازیکن یا جانشین را تعیین تکلیف کنید.';end if;
 if exists(select 1 from league_market.requests where player_id=successor_id_arg and status in ('seller_pending','admin_pending')) then raise exception 'جانشین درخواست انتقال فعال دارد.';end if;
 n:=league_market.captain_sale_state(snap.state,ct,player_id_arg,successor_id_arg);
 -- Legacy sale marker is replaced by the real listing so unlisting does not leave a phantom listing.
 n:=jsonb_set(n,'{league,statuses}',coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(n#>'{league,statuses}','[]')) x where not coalesce(trim(x->>'text')='در لیست فروش' and (coalesce(x->>'player_id'=player_id_arg,false) or (x->>'player_id' is null and x->>'title' in (league_market.player(n,player_id_arg)->>'name',league_market.player(n,player_id_arg)->>'base_name'))),false)),'[]'),true);
 insert into league_private.audit(actor,revision,previous_state) values(u,snap.revision+1,snap.state);
 update league_private.snapshot set state=n,revision=snap.revision+1,updated_at=now() where id=1;
 return league_market.act_market('list',player_id_arg,null,false);
end $$;
create function public.league_captain_sale(player_id_arg text,successor_id_arg text,consent_arg boolean)
returns jsonb language sql set search_path=pg_catalog as $$select league_market.captain_sale(player_id_arg,successor_id_arg,consent_arg)$$;
revoke all on function league_market.captain_sale_state(jsonb,text,text,text),league_market.captain_sale(text,text,boolean),public.league_captain_sale(text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function league_market.captain_sale(text,text,boolean),public.league_captain_sale(text,text,boolean) to authenticated;
notify pgrst,'reload schema';
