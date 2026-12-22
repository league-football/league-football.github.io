-- Synthetic PostgreSQL instance only: no production connections or records.
\set ON_ERROR_STOP on
create schema league_private;
create table league_private.snapshot(id integer primary key,state jsonb not null,revision bigint not null);
create table league_private.audit(revision bigint primary key, previous_state jsonb not null);
create function league_private.synthetic_save(next_state jsonb, expected bigint) returns bigint language plpgsql set search_path=pg_catalog as $$
declare old league_private.snapshot%rowtype;
begin
 select * into old from league_private.snapshot where id=1 for update;
 if old.revision is distinct from expected then raise exception 'revision conflict' using errcode='40001';end if;
 insert into league_private.audit values(old.revision+1,old.state);
 update league_private.snapshot set state=next_state,revision=old.revision+1 where id=1;
 return old.revision+1;
end $$;
create function league_private.synthetic_state(n int) returns jsonb language sql immutable as $$
 select jsonb_build_object('league',jsonb_build_object('teams',(select jsonb_agg(jsonb_build_object('name','T'||i)) from generate_series(1,n)i),'weeklyFixtures','[]'::jsonb,'weeklyDrawSettings',jsonb_build_object('weekdays',jsonb_build_array(6),'slots',jsonb_build_array(2,3,4,5),'excludedDates',jsonb_build_array('2027-01-09'))),'profiles','{}'::jsonb)
$$;
create function league_private.synthetic_match(id text, dt text, z int, h text,a text,st text default 'scheduled') returns jsonb language sql immutable as $$
 select jsonb_build_object('id',id,'date',dt,'slot',z,'home',h,'away',a,'status',st,'type','لیگ')
$$;
insert into league_private.snapshot values(1,league_private.synthetic_state(6),0);
