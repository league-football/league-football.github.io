-- Staged migration. Public notices are deliberately generic; detailed audit is admin-only.
create schema if not exists league_insights;
revoke all on schema league_insights from public,anon,authenticated;
grant usage on schema league_insights to anon,authenticated;
create table if not exists league_insights.notices(
 id bigint generated always as identity primary key,
 revision bigint not null,
 kind text not null check(kind in ('result','schedule','cancelled','transfer','notice','rules','draw','champion')),
 item_key text not null,
 home text, away text,
 created_at timestamptz not null default now(),
 unique(revision,kind,item_key)
);
create table if not exists league_insights.change_meta(
 revision bigint primary key, actor uuid, reason text,
 created_at timestamptz not null default now()
);
create table if not exists league_insights.admin_labels(
 actor uuid primary key,label text not null check(char_length(label) between 2 and 60)
);
alter table league_insights.notices enable row level security;
alter table league_insights.change_meta enable row level security;
alter table league_insights.admin_labels enable row level security;
revoke all on all tables in schema league_insights from public,anon,authenticated;
revoke all on all sequences in schema league_insights from public,anon,authenticated;

create or replace function league_insights.is_admin()
returns boolean language sql stable security definer set search_path=pg_catalog,league_insights as $$
 select auth.uid() is not null and exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.raw_app_meta_data->>'league_admin'='true')
 and coalesce(auth.jwt()->'app_metadata'->>'league_admin','false')='true'
$$;
create or replace function league_insights.arr(v jsonb)
returns jsonb language sql immutable set search_path=pg_catalog as $$ select case when jsonb_typeof(v)='array' then v else '[]'::jsonb end $$;
create or replace function league_insights.number(v text)
returns numeric language plpgsql immutable set search_path=pg_catalog as $$
declare n text;
begin
 n:=btrim(translate(coalesce(v,''),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','01234567890123456789'));
 if n!~'^[0-9]{1,9}(\.[0-9]{1,4})?$' then return null;end if;
 return n::numeric;
end $$;
create or replace function league_insights.player_price(s jsonb,pid text)
returns numeric language sql immutable set search_path=pg_catalog,league_insights as $$
 select league_insights.number(case when (s->'profiles'->pid) ? 'price' then s->'profiles'->pid->>'price' else p->>'price' end)
 from jsonb_array_elements(league_insights.arr(s#>'{league,players}')) p where p->>'id'=pid limit 1
$$;
create or replace function league_insights.team_name(s jsonb,t text)
returns text language sql immutable set search_path=pg_catalog,league_insights as $$
 select case when exists(select 1 from jsonb_array_elements(league_insights.arr(s#>'{league,teams}')) x where x->>'name'=t) then left(t,24) else null end
$$;
create or replace function league_insights.add_notice(rev bigint,k text,item text,h text default null,a text default null)
returns void language sql set search_path=pg_catalog,league_insights as $$
 insert into league_insights.notices(revision,kind,item_key,home,away) values(rev,k,left(item,160),h,a) on conflict do nothing
$$;
create or replace function league_insights.capture_change()
returns trigger language plpgsql security definer set search_path=pg_catalog,league_insights as $$
declare m jsonb; prior jsonb; h text; a text; mid text; reason text; target numeric; contenders text[]; old_count int;
begin
 if new.id<>1 or old.revision=new.revision or new.state is not distinct from old.state then return new;end if;
 reason:=nullif(left(btrim(coalesce(current_setting('league.change_reason',true),'')),500),'');
 insert into league_insights.change_meta(revision,actor,reason) values(new.revision,auth.uid(),reason) on conflict do nothing;
 for m in select value from jsonb_array_elements(league_insights.arr(new.state#>'{league,weeklyFixtures}')) loop
  mid:=m->>'id';if mid is null or char_length(mid)>160 then continue;end if;
  select value into prior from jsonb_array_elements(league_insights.arr(old.state#>'{league,weeklyFixtures}')) where value->>'id'=mid limit 1;
  h:=league_insights.team_name(new.state,m->>'home');a:=league_insights.team_name(new.state,m->>'away');
  if m->>'status'='played' and (prior is null or prior->>'status' is distinct from 'played' or prior->'homeScore' is distinct from m->'homeScore' or prior->'awayScore' is distinct from m->'awayScore' or prior->'scorers' is distinct from m->'scorers' or prior->'homePenalties' is distinct from m->'homePenalties' or prior->'awayPenalties' is distinct from m->'awayPenalties') then
   perform league_insights.add_notice(new.revision,'result',mid,h,a);
  elsif m->>'status'='cancelled' and (prior is null or prior->>'status' is distinct from 'cancelled') then
   perform league_insights.add_notice(new.revision,'cancelled',mid,h,a);
  elsif prior is null or prior->>'date' is distinct from m->>'date' or prior->>'slot' is distinct from m->>'slot' or prior->>'home' is distinct from m->>'home' or prior->>'away' is distinct from m->>'away' or prior->>'kickoffTime' is distinct from m->>'kickoffTime' or prior->>'status' is distinct from m->>'status' or prior->>'stage' is distinct from m->>'stage' then
   perform league_insights.add_notice(new.revision,'schedule',mid,h,a);
  end if;
 end loop;
 for m in select value from jsonb_array_elements(league_insights.arr(old.state#>'{league,weeklyFixtures}')) loop
  mid:=m->>'id';if mid is not null and not exists(select 1 from jsonb_array_elements(league_insights.arr(new.state#>'{league,weeklyFixtures}')) x where x->>'id'=mid) then perform league_insights.add_notice(new.revision,'schedule',mid,league_insights.team_name(new.state,m->>'home'),league_insights.team_name(new.state,m->>'away'));end if;
 end loop;
 if new.state->'news' is distinct from old.state->'news' or new.state#>'{league,quickNotes}' is distinct from old.state#>'{league,quickNotes}' then perform league_insights.add_notice(new.revision,'notice','news');end if;
 if new.state#>'{league,gameRules}' is distinct from old.state#>'{league,gameRules}' or new.state#>'{league,transferRules}' is distinct from old.state#>'{league,transferRules}' then perform league_insights.add_notice(new.revision,'rules','rules');end if;
 if new.state->'draws' is distinct from old.state->'draws' or new.state#>'{league,activeFixtureWeek}' is distinct from old.state#>'{league,activeFixtureWeek}' then perform league_insights.add_notice(new.revision,'draw','draw');end if;
 if new.state#>'{league,transferHistory}' is distinct from old.state#>'{league,transferHistory}' or new.state#>'{league,latestTransfers}' is distinct from old.state#>'{league,latestTransfers}' then perform league_insights.add_notice(new.revision,'transfer','transfer');end if;
 target:=league_insights.number(new.state#>>'{league,meta,championTarget}');
 if target>0 and target=league_insights.number(old.state#>>'{league,meta,championTarget}') then
  select count(*) into old_count from jsonb_array_elements(league_insights.arr(old.state#>'{league,teams}')) x where league_insights.number(x->>'points')>=target;
  select array_agg(x->>'name') into contenders from jsonb_array_elements(league_insights.arr(new.state#>'{league,teams}')) x where league_insights.number(x->>'points')>=target;
  if old_count=0 and cardinality(contenders)=1 then perform league_insights.add_notice(new.revision,'champion','target',league_insights.team_name(new.state,contenders[1]),null);end if;
 end if;
 return new;
end $$;
drop trigger if exists league_insights_capture on league_private.snapshot;
create trigger league_insights_capture after update on league_private.snapshot for each row execute function league_insights.capture_change();

create or replace function league_insights.view_notices()
returns jsonb language sql stable security definer set search_path=pg_catalog,league_insights as $$
 select coalesce(jsonb_agg(to_jsonb(n) order by n.id desc),'[]'::jsonb) from (select id,kind,home,away,created_at from league_insights.notices order by id desc limit 100) n
$$;
create or replace function league_insights.value_history(pid text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_insights as $$
declare cur league_private.snapshot%rowtype; output jsonb;
begin
 select * into cur from league_private.snapshot where id=1;
 if cur.state is null or not (coalesce(cur.state->>'publishPlayers','false')='true' or league_insights.is_admin()) or not exists(select 1 from jsonb_array_elements(league_insights.arr(cur.state#>'{league,players}')) p where p->>'id'=pid) then return '[]'::jsonb;end if;
 with old_states as (select distinct on (revision) revision-1 rev,previous_state s from league_private.audit order by revision,id desc),
 samples as (select rev,s from old_states where rev<cur.revision union all select cur.revision,cur.state),
 vals as (select rev,league_insights.player_price(s,pid) price from samples),
 changes as (select rev,price,lag(price) over(order by rev) old_price,row_number() over(order by rev) rn from vals),
 kept as (select c.rev,c.price,c.old_price,(select max(a.changed_at) from league_private.audit a where a.revision=c.rev) changed_at,m.reason from changes c left join league_insights.change_meta m on m.revision=c.rev where c.price is not null and (c.rn=1 or c.price is distinct from c.old_price) order by c.rev desc limit 150)
 select coalesce(jsonb_agg(jsonb_build_object('revision',rev,'price',price,'old_price',old_price,'date',changed_at,'reason',case when league_insights.is_admin() then reason else null end) order by rev),'[]'::jsonb) into output from kept;
 return output;
end $$;
create or replace function league_insights.admin_label(uid uuid)
returns text language sql stable security definer set search_path=pg_catalog,league_insights as $$
 select case when uid is null then 'ثبت بدون شناسه مدیر' else coalesce((select label from league_insights.admin_labels where actor=uid),'مدیر (نام رسمی ثبت نشده)') end
$$;
create or replace function league_insights.audit_entries(before_revision bigint default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_insights as $$
declare output jsonb;
begin
 if not league_insights.is_admin() then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('revision',a.revision,'date',a.changed_at,'actor',league_insights.admin_label(a.actor),'reason',m.reason) order by a.revision desc),'[]'::jsonb) into output from (select * from league_private.audit where before_revision is null or revision<before_revision order by revision desc limit 30) a left join league_insights.change_meta m on m.revision=a.revision;
 return output;
end $$;
create or replace function league_insights.audit_detail(rev_arg bigint)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_insights as $$
declare prev jsonb; nxt jsonb; result jsonb;
begin
 if not league_insights.is_admin() then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
 select previous_state into prev from league_private.audit where revision=rev_arg order by id desc limit 1;
 select previous_state into nxt from league_private.audit where revision=rev_arg+1 order by id desc limit 1;
 if nxt is null then select state into nxt from league_private.snapshot where id=1 and revision=rev_arg;end if;
 if prev is null or nxt is null then return jsonb_build_object('available',false);end if;
 with sections as (select key,prev#>array['league',key] old_value,nxt#>array['league',key] new_value from unnest(array['teams','weeklyFixtures','players','transferHistory','gameRules','transferRules','weeklyAwards']) key
 union all select key,prev->key,nxt->key from unnest(array['news','draws','publishPlayers','publishContacts']) key),
 profiles as (select k as pid,prev->'profiles'->k o,nxt->'profiles'->k n from (select jsonb_object_keys(case when jsonb_typeof(prev->'profiles')='object' then prev->'profiles' else '{}'::jsonb end) k union select jsonb_object_keys(case when jsonb_typeof(nxt->'profiles')='object' then nxt->'profiles' else '{}'::jsonb end) k) ids),
 fields as (select 'profiles.'||pid||'.'||k as key,o->k as old_value,n->k as new_value from profiles cross join unnest(array['team','price','goals','cups','position','previous','joined','lastTransfer','captainHistory']) k where o->k is distinct from n->k)
 select coalesce(jsonb_agg(jsonb_build_object('section',key,'old',old_value,'new',new_value)),'[]'::jsonb) into result from (select * from sections where old_value is distinct from new_value union all select * from fields) x;
 return jsonb_build_object('available',true,'changes',result);
end $$;
create or replace function league_insights.set_admin_label(label_arg text)
returns boolean language plpgsql security definer set search_path=pg_catalog,league_insights as $$
begin
 if not league_insights.is_admin() then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
 if char_length(btrim(coalesce(label_arg,''))) not between 2 and 60 then raise exception 'نام رسمی معتبر نیست.';end if;
 insert into league_insights.admin_labels(actor,label) values(auth.uid(),btrim(label_arg)) on conflict(actor) do update set label=excluded.label;
 return true;
end $$;
revoke all on all functions in schema league_insights from public,anon,authenticated;
grant execute on function league_insights.view_notices() to anon,authenticated;
grant execute on function league_insights.value_history(text) to anon,authenticated;
grant execute on function league_insights.audit_entries(bigint),league_insights.audit_detail(bigint),league_insights.set_admin_label(text) to authenticated;
create or replace function public.league_notices()
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_insights.view_notices() $$;
create or replace function public.league_value_history(player_id_arg text)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_insights.value_history(player_id_arg) $$;
create or replace function public.league_admin_activity(before_revision bigint default null)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_insights.audit_entries(before_revision) $$;
create or replace function public.league_admin_activity_detail(rev_arg bigint)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_insights.audit_detail(rev_arg) $$;
create or replace function public.league_admin_label(label_arg text)
returns boolean language sql security invoker set search_path=pg_catalog as $$ select league_insights.set_admin_label(label_arg) $$;
create or replace function public.league_save_reasoned(new_state jsonb,expected_revision bigint,reason_arg text default null)
returns bigint language plpgsql security invoker set search_path=pg_catalog as $$
declare rev bigint; prior text;
begin
 if char_length(coalesce(reason_arg,''))>500 then raise exception 'دلیل اصلاح طولانی است.';end if;
 prior:=coalesce(current_setting('league.change_reason',true),'');
 perform set_config('league.change_reason',coalesce(reason_arg,''),true);
 rev:=public.save_league(new_state,expected_revision);
 perform set_config('league.change_reason',prior,true);
 return rev;
end $$;
revoke all on function public.league_notices(),public.league_value_history(text),public.league_admin_activity(bigint),public.league_admin_activity_detail(bigint),public.league_admin_label(text),public.league_save_reasoned(jsonb,bigint,text) from public,anon,authenticated;
grant execute on function public.league_notices(),public.league_value_history(text) to anon,authenticated;
grant execute on function public.league_admin_activity(bigint),public.league_admin_activity_detail(bigint),public.league_admin_label(text),public.league_save_reasoned(jsonb,bigint,text) to authenticated;
