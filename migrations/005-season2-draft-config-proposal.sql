-- Season 2 additive migration proposal ONLY. Never apply to production without a verified restore.
-- This creates private draft configuration records; it never activates a season,
-- rewrites league_private.snapshot, modifies player accounts, or touches archives.
begin;
create schema if not exists league_seasons;
create table if not exists league_seasons.draft_config (
 season_id text primary key check (season_id ~ '^[A-Za-z0-9_-]{1,40}$'),
 title text not null check (char_length(btrim(title)) between 2 and 80),
 status text not null default 'draft' check (status in ('draft','ready')),
 teams jsonb not null default '[]'::jsonb check (jsonb_typeof(teams)='array'),
 initial_budget bigint not null default 0 check (initial_budget>=0),
 initial_points bigint not null default 0 check (initial_points>=0),
 revision bigint not null default 0 check (revision>=0),
 updated_by uuid not null,
 updated_at timestamptz not null default now()
);
alter table league_seasons.draft_config enable row level security;
revoke all on league_seasons.draft_config from public,anon,authenticated;
-- RPC must use current server-side admin verifier; no client-supplied role.
create or replace function league_seasons.draft_config_action(op text, args jsonb)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,league_seasons
as $$
declare sid text; ttl text; roster jsonb; rev bigint; rec league_seasons.draft_config%rowtype; team jsonb; player jsonb; seen_team text[]:=array[]::text[]; seen_player text[]:=array[]::text[];
begin
 if auth.uid() is null or not league_seasons.is_admin() then
   raise exception 'Manager permission required' using errcode='42501';
 end if;
 if op not in ('create','update','ready','draft') then raise exception 'Unsupported action'; end if;
 sid:=btrim(coalesce(args->>'id',''));
 if sid !~ '^[A-Za-z0-9_-]{1,40}$' then raise exception 'Invalid season id'; end if;
 if op='create' then
   ttl:=btrim(coalesce(args->>'title','')); roster:=coalesce(args->'teams','[]'::jsonb);
   if char_length(ttl) not between 2 and 80 or jsonb_typeof(roster)<>'array'
      or jsonb_array_length(roster) not between 2 and 64 then raise exception 'Invalid draft'; end if;
   if exists(select 1 from league_seasons.archives a where a.season_id=sid)
      or exists(select 1 from league_seasons.drafts d where d.season_id=sid)
      or exists(select 1 from league_private.snapshot s where s.id=1 and coalesce(s.state#>>'{league,meta,seasonId}','1405')=sid)
   then raise exception 'Season id already exists'; end if;
   insert into league_seasons.draft_config(season_id,title,teams,initial_budget,initial_points,updated_by)
   values(sid,ttl,roster,coalesce((args->>'initialBudget')::bigint,0),coalesce((args->>'initialPoints')::bigint,0),auth.uid());
 else
   rev:=(args->>'expectedRevision')::bigint;
   if rev is null then raise exception 'Expected revision required'; end if;
   select * into rec from league_seasons.draft_config where season_id=sid for update;
   if not found or rec.revision<>rev then raise exception 'Draft revision conflict' using errcode='40001'; end if;
   if op='update' then
     if rec.status<>'draft' then raise exception 'Return to draft before editing'; end if;
     ttl:=btrim(coalesce(args->>'title',rec.title));roster:=coalesce(args->'teams',rec.teams);
     if char_length(ttl) not between 2 and 80 or jsonb_typeof(roster)<>'array'
       or jsonb_array_length(roster) not between 2 and 64 then raise exception 'Invalid draft'; end if;
     update league_seasons.draft_config set title=ttl,teams=roster,
       initial_budget=coalesce((args->>'initialBudget')::bigint,rec.initial_budget),
       initial_points=coalesce((args->>'initialPoints')::bigint,rec.initial_points),
       revision=revision+1,updated_by=auth.uid(),updated_at=now() where season_id=sid;
   elsif op='ready' then
     if rec.status<>'draft' then raise exception 'Invalid status'; end if;
     if jsonb_array_length(rec.teams) not between 2 and 64 then raise exception 'Invalid team count'; end if;
     for team in select value from jsonb_array_elements(rec.teams) loop
       if jsonb_typeof(team)<>'object' or coalesce(team->>'id','')='' or team->>'id'=any(seen_team) then raise exception 'Invalid or duplicate team'; end if;
       seen_team:=array_append(seen_team,team->>'id');
       if jsonb_typeof(team->'playerIds')<>'array' or jsonb_array_length(team->'playerIds')=0 then raise exception 'Empty roster'; end if;
       if coalesce(team->>'captainId','')='' then raise exception 'Missing captain'; end if;
       if not exists(select 1 from jsonb_array_elements_text(team->'playerIds') p where p=team->>'captainId') then raise exception 'Captain not in roster'; end if;
       for player in select value from jsonb_array_elements(team->'playerIds') loop
         if jsonb_typeof(player)<>'string' or btrim(player#>>'{}')='' or (player#>>'{}')=any(seen_player) then raise exception 'Duplicate or invalid player'; end if;
         seen_player:=array_append(seen_player,player#>>'{}');
       end loop;
     end loop;
     update league_seasons.draft_config set status='ready',revision=revision+1,
       updated_by=auth.uid(),updated_at=now() where season_id=sid;
   elsif op='draft' then
     update league_seasons.draft_config set status='draft',revision=revision+1,
       updated_by=auth.uid(),updated_at=now() where season_id=sid;
   end if;
 end if;
 select * into rec from league_seasons.draft_config where season_id=sid;
 return jsonb_build_object('id',rec.season_id,'title',rec.title,'status',rec.status,
 'teams',rec.teams,'initialBudget',rec.initial_budget,'initialPoints',rec.initial_points,'revision',rec.revision);
end $$;
revoke all on function league_seasons.draft_config_action(text,jsonb) from public,anon,authenticated;
grant execute on function league_seasons.draft_config_action(text,jsonb) to authenticated;
create or replace function public.league_season_draft_config_action(op text,args jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog
as $$ select league_seasons.draft_config_action(op,args) $$;
revoke all on function public.league_season_draft_config_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_season_draft_config_action(text,jsonb) to authenticated;
commit;
