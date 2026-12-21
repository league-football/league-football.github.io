begin;
create table public.league_calls(
 title text not null check(length(btrim(title)) between 1 and 45),
 body text not null check(length(btrim(body)) between 1 and 1400),
 starts timestamptz not null, ends timestamptz not null check(ends>starts),
 sync boolean not null, created timestamptz default now(),
 primary key (title,starts,ends));
alter table public.league_calls enable row level security;
revoke all on public.league_calls from public,anon,authenticated;
create function public.league_calls_feed() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg((to_jsonb(c) || jsonb_build_object('status',case when now()<c.starts then 'scheduled' when now()>=c.ends then 'ended' else 'active' end)) order by created desc),'[]'::jsonb) from public.league_calls c
$$;
create function public.league_calls_publish(item jsonb) returns void language plpgsql security definer set search_path='' as $$
declare a timestamptz; b timestamptz; linked boolean;
begin
 if auth.uid() is null or (public.league_player_account_v1(op=>'view',args=>'{}'::jsonb)::jsonb->'admin') is distinct from 'true'::jsonb then
 raise exception 'Forbidden' using errcode='42501';end if;
 a:=(item->>'starts')::timestamptz;b:=(item->>'ends')::timestamptz;linked:=coalesce(item->'sync' = 'true'::jsonb,false);
 insert into public.league_calls(title,body,starts,ends,sync) values(btrim(item->>'title'),btrim(item->>'body'),a,b,linked);
 if linked then
 perform public.league_referee_application_v1(op=>'set_deadline',args=>jsonb_build_object('opens_at',a,'closes_at',b));
 end if;
end $$;
revoke all on function public.league_calls_publish(jsonb),public.league_calls_feed() from public,anon,authenticated;
grant execute on function public.league_calls_publish(jsonb) to authenticated;
grant execute on function public.league_calls_feed() to anon,authenticated;
commit;
