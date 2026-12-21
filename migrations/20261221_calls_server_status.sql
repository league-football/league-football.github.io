begin;
create or replace function public.league_calls_feed() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg((to_jsonb(c) || jsonb_build_object('status',case when now()<c.starts then 'scheduled' when now()>=c.ends then 'ended' else 'active' end)) order by created desc),'[]'::jsonb) from public.league_calls c
$$;
create or replace function public.league_calls_publish(item jsonb) returns void language plpgsql security definer set search_path='' as $$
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
commit;
