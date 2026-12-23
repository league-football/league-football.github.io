-- Staged Season 2 P02/U02 addition; preserves existing pins and public feed.
-- One global optimistic revision serializes all manager pin changes; stale UI writes never overwrite.
begin;
create table public.league_news_pin_revision_v2 (
 id boolean primary key default true check(id),
 revision bigint not null default 0 check(revision>=0)
);
insert into public.league_news_pin_revision_v2(id,revision) values(true,0);
alter table public.league_news_pin_revision_v2 enable row level security;
revoke all on public.league_news_pin_revision_v2 from public,anon,authenticated;
grant select on public.league_news_pin_revision_v2 to anon,authenticated;
create policy news_pin_revision_public_read on public.league_news_pin_revision_v2 for select to anon,authenticated using(id);
-- Block direct table writes that would evade the optimistic revision; existing manager RPC remains compatible.
revoke insert(news_key) on public.league_news_pins from authenticated;
revoke delete on public.league_news_pins from authenticated;
create function league_private.apply_news_pin_v2(key_arg text,pinned_arg boolean,expected_revision_arg bigint)
returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare current_revision bigint; currently_active boolean; changed boolean;
begin
 if auth.uid() is null or not public.league_news_pin_admin_v1() or league_player_v1.active_uid() is distinct from auth.uid() then raise exception 'admin required' using errcode='42501';end if;
 if pinned_arg is null or key_arg is null or key_arg !~ '^(static:[a-z0-9-]{1,80}|news:[a-f0-9-]{36}|legacy:[a-f0-9]{32}|call:[a-f0-9]{32})$' then raise exception 'invalid pin' using errcode='22023';end if;
 select revision into current_revision from public.league_news_pin_revision_v2 where id for update;
 if not found then raise exception 'pin revision unavailable' using errcode='55000';end if;
 if expected_revision_arg is not null and expected_revision_arg is distinct from current_revision then raise exception 'Pin revision conflict' using errcode='PT409';end if;
 select public.league_news_pin_active_v1(p.expires_at,p.referee_opens_at) into currently_active from public.league_news_pins p where p.news_key=key_arg;
 if pinned_arg and coalesce(currently_active,false) then return current_revision;end if;
 delete from public.league_news_pins where news_key=key_arg; changed:=found;
 if pinned_arg then insert into public.league_news_pins(news_key) values(key_arg);changed:=true;end if;
 if changed then update public.league_news_pin_revision_v2 set revision=revision+1 where id returning revision into current_revision;end if;
 return current_revision;
end $$;
revoke all on function league_private.apply_news_pin_v2(text,boolean,bigint) from public,anon,authenticated;
create or replace function public.league_news_pins_feed_v1()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('server_now',now(),'revision',(select revision from public.league_news_pin_revision_v2 where id),'items',coalesce(jsonb_agg(to_jsonb(p) order by p.pinned_at desc,p.news_key),'[]'::jsonb))
 from public.league_news_pins p where public.league_news_pin_active_v1(p.expires_at,p.referee_opens_at)
$$;
create or replace function public.league_news_pin_set_v1(key_arg text,pinned_arg boolean)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
begin perform league_private.apply_news_pin_v2(key_arg,pinned_arg,null);return pinned_arg;end $$;
create function public.league_news_pin_set_v2(key_arg text,pinned_arg boolean,expected_revision_arg bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare next_revision bigint;
begin
 if expected_revision_arg is null or expected_revision_arg<0 then raise exception 'Pin revision required' using errcode='22023';end if;
 next_revision:=league_private.apply_news_pin_v2(key_arg,pinned_arg,expected_revision_arg);
 return jsonb_build_object('pinned',pinned_arg,'revision',next_revision);
end $$;
revoke all on function public.league_news_pin_set_v2(text,boolean,bigint),public.league_news_pin_set_v1(text,boolean) from public,anon,authenticated;
grant execute on function public.league_news_pin_set_v2(text,boolean,bigint),public.league_news_pin_set_v1(text,boolean) to authenticated;
commit;
