-- Test is deliberately rollback-only and uses fixture accounts and records.
-- Test cases against an integrated PostgreSQL or PGlite engine.
create function public.qa_core_payload(n int,sid text) returns jsonb language sql as $$
select jsonb_build_object('id',sid,'title','Synthetic season','startDate',(now() at time zone 'Asia/Tehran')::date,'requestKey','10000000-0000-0000-0000-00000000000'||n,'rules',jsonb_build_object('approved',true,'budgetCarryover','none','contractCarryover','reviewed','contractPolicy',jsonb_build_object('approved',true,'approvalMode','any-manager','durations',jsonb_build_array('14','season'),'oneStepTeamIds','[]'::jsonb),'suspensionCarryover','reviewed','competitionFormat','single round','tieBreakers',jsonb_build_array('goalDifference'),'minRoster',1,'allowedSlots',jsonb_build_array(2,3),'allowedWeekdays',jsonb_build_array(0,6),'excludedDates','[]'::jsonb,'cupFormat',jsonb_build_object('legs',1,'penaltyPolicy','allowed'),'championTarget',100,'win',3,'draw',1,'loss',0,'requireApprovedLineups',true,'awardWeekBasis','season_start','awardPositions',jsonb_build_array('FW','GK')),'teams',(select jsonb_agg(jsonb_build_object('id','t'||i,'name','Team '||i,'captainId','p'||i,'playerIds',jsonb_build_array('p'||i),'initialBudget',i,'initialPoints',0)) from generate_series(1,n)i))$$;
-- The canonical contract matches the downstream ranking, lineup and award services.
do $$declare r jsonb:=public.qa_core_payload(5,'test')->'rules'; bad jsonb;begin
 if not league_seasons.core_rules_valid(r) or not league_seasons.core_rules_valid(r||'{"maxMeetings":null}') or not league_seasons.core_rules_valid(r||'{"maxMeetings":2,"requireApprovedLineups":false}') then raise exception 'explicit valid policy rejected';end if;
 for bad in select value from jsonb_array_elements(jsonb_build_array(r-'contractPolicy',r||'{"contractPolicy":null}',r||'{"contractPolicy":{"approved":true,"approvalMode":"any-manager","durations":["14","14"],"oneStepTeamIds":[]}}',r-'requireApprovedLineups',r||'{"requireApprovedLineups":null}',r||'{"requireApprovedLineups":"true"}',r-'awardWeekBasis',r||'{"awardWeekBasis":"other"}',r-'awardPositions',r||'{"awardPositions":[]}',r||'{"awardPositions":[" "]}',r||'{"awardPositions":["FW","fw"]}',r||'{"awardPositions":[1]}',r||'{"tieBreakers":["goalsDifference"]}',r||'{"tieBreakers":["goalDifference","goalDifference"]}',r||'{"tieBreakers":[null]}',r||'{"maxMeetings":0}',r||'{"maxMeetings":21}',r||'{"maxMeetings":"1"}')) loop
  if league_seasons.core_rules_valid(bad) then raise exception 'invalid policy accepted: %',bad;end if;
 end loop;
end $$;
select set_config('app.uid','00000000-0000-0000-0000-000000000003',false);
set role authenticated;
do $$ begin begin perform public.league_season_core_action('create',public.qa_core_payload(5,'denied'));raise exception 'ordinary user authorized';exception when sqlstate '42501' then null;end;end $$;
reset role;
set role anon;
do $$begin if public.league_season_core_view(null)->>'status'<>'closed' then raise exception 'current fallback';end if;begin perform public.league_season_core_action('create',public.qa_core_payload(5,'denied'));raise exception 'anon authorized';exception when sqlstate '42501' then null;end;end $$;
reset role;
select set_config('app.uid','00000000-0000-0000-0000-000000000001',false);
select set_config('app.session','expired',false);
set role authenticated;
do $$begin begin perform public.league_season_core_catalog();raise exception 'stale session allowed';exception when sqlstate '42501' then null;end;end $$;
reset role;select set_config('app.session','active',false);select set_config('app.admin','false',false);select set_config('app.user_metadata','true',false);
set role authenticated;
do $$begin begin perform public.league_season_core_catalog();raise exception 'forged user metadata allowed';exception when sqlstate '42501' then null;end;end $$;
reset role;select set_config('app.admin','true',false);
set role authenticated;
do $$declare result jsonb;p jsonb;begin
 result:=public.league_season_core_action('create',public.qa_core_payload(5,'s5'));
 if result->>'status'<>'draft' or jsonb_array_length(result->'teams')<>5 then raise exception 'create 5';end if;
 -- idempotent retry does not increase revision.
 result:=public.league_season_core_action('create',public.qa_core_payload(5,'s5'));if (result->>'revision')::int<>0 then raise exception 'retry';end if;
 result:=public.league_season_core_action('create',public.qa_core_payload(6,'s6'));
 if jsonb_array_length(result->'teams')<>6 then raise exception 'create 6';end if;
 -- An incomplete policy may be saved as a draft, but ordinary manager ready must refuse it.
 result:=public.league_season_core_action('update',jsonb_build_object('id','s6','expectedRevision',0,'requestKey','20000000-0000-0000-0000-000000000009','rules',(public.qa_core_payload(6,'s6')->'rules')-'requireApprovedLineups'));
 if result->>'status'<>'draft' then raise exception 'incomplete policy draft not saved';end if;
 begin perform public.league_season_core_action('ready','{"id":"s6","expectedRevision":1,"requestKey":"20000000-0000-0000-0000-000000000010"}');raise exception 'incomplete policy accepted';exception when raise_exception then if sqlerrm<>'Explicit approved policy required' then raise;end if;end;

 -- A stale team label from another season cannot enable one-step authority.
 result:=public.league_season_core_action('update',jsonb_build_object('id','s6','expectedRevision',1,'requestKey','20000000-0000-0000-0000-000000000012','rules',jsonb_set(public.qa_core_payload(6,'s6')->'rules','{contractPolicy,oneStepTeamIds}','["other-season-team"]')));
 begin perform public.league_season_core_action('ready','{"id":"s6","expectedRevision":2,"requestKey":"20000000-0000-0000-0000-000000000013"}');raise exception 'foreign one-step team accepted';exception when raise_exception then if sqlerrm<>'Explicit approved policy required' then raise;end if;end;
 begin p:=jsonb_set(public.qa_core_payload(7,'bad'),'{teams,1,playerIds}',jsonb_build_array('p1'));perform public.league_season_core_action('create',p);raise exception 'duplicate accepted';exception when unique_violation then null;end;
 begin perform public.league_season_core_action('ready','{"id":"s5","expectedRevision":99,"requestKey":"20000000-0000-0000-0000-000000000001"}');raise exception 'stale accepted';exception when sqlstate 'PT409' then null;end;
 result:=public.league_season_core_action('ready','{"id":"s5","expectedRevision":0,"requestKey":"20000000-0000-0000-0000-000000000002"}');if result->>'status'<>'ready' then raise exception 'ready';end if;
 begin perform public.league_season_core_action('activate','{"id":"s5","expectedRevision":1,"expectedSnapshotRevision":7,"confirm":true,"requestKey":"20000000-0000-0000-0000-000000000003"}');raise exception 'uncertified activation allowed';exception when raise_exception then if sqlerrm='uncertified activation allowed' then raise;end if;end;
 if public.league_season_core_view('s5') is not null then raise exception 'draft publicly exposed';end if;
 begin select next_state into p from league_seasons.release_certificates;raise exception 'release certificate accessible';exception when sqlstate '42501' then null;end;
end $$;
reset role;
-- Simulated independent operator certificate for only this synthetic test fixture.
insert into league_seasons.release_certificates values('s5',1,7,repeat('a',40),'synthetic restore evidence','synthetic complete suite','synthetic role adapters',jsonb_build_object('league',jsonb_build_object('meta',jsonb_build_object('seasonId','s5','seasonTitle','Synthetic season','seasonStatus','active'),'weeklyFixtures','[]'::jsonb,'teams',(select jsonb_agg(jsonb_build_object('id',team_id,'name',name,'points',initial_points,'initialBudget',initial_budget)) from league_seasons.season_teams where season_id='s5'),'players',(select jsonb_agg(jsonb_build_object('id','p'||i,'team',case when i<=5 then 'Team '||i else '' end)) from generate_series(1,14)i)),'profiles','{}'::jsonb),now());
-- A malformed certificate is still rejected atomically.
update league_seasons.release_certificates set next_state=next_state||'{"unexpectedGlobal":"drop"}' where season_id='s5';
set role authenticated;
do $$begin begin perform public.league_season_core_action('activate','{"id":"s5","expectedRevision":1,"expectedSnapshotRevision":7,"confirm":true,"requestKey":"20000000-0000-0000-0000-000000000008"}');raise exception 'invalid certificate accepted';exception when raise_exception then if sqlerrm='invalid certificate accepted' then raise;end if;end;end $$;
reset role;
do $$begin if exists(select 1 from league_seasons.season_initial_ledger) or exists(select 1 from league_seasons.activation_baseline) or (select revision from league_private.snapshot where id=1)<>7 then raise exception 'failed activation state changed';end if;end $$;
update league_seasons.release_certificates set next_state=next_state-'unexpectedGlobal' where season_id='s5';
-- Simulate a pre-existing malformed ready row with a matching synthetic certificate.
update league_seasons.season_registry set rules=rules-'awardPositions' where season_id='s5';
set role authenticated;
do $$begin begin perform public.league_season_core_action('activate','{"id":"s5","expectedRevision":1,"expectedSnapshotRevision":7,"confirm":true,"requestKey":"20000000-0000-0000-0000-000000000011"}');raise exception 'invalid ready policy accepted';exception when raise_exception then if sqlerrm<>'Explicit approved policy required' then raise;end if;end;end $$;
reset role;
do $$begin if exists(select 1 from league_seasons.season_initial_ledger) or exists(select 1 from league_seasons.activation_baseline) or (select revision from league_private.snapshot where id=1)<>7 then raise exception 'invalid policy activation changed state';end if;end $$;
update league_seasons.season_registry set rules=rules||'{"awardPositions":["FW","GK"]}'::jsonb where season_id='s5';
update league_seasons.season_registry set rules=jsonb_set(rules,'{contractPolicy,oneStepTeamIds}','["unknown-team"]') where season_id='s5';
set role authenticated;
do $$begin begin perform public.league_season_core_action('activate','{"id":"s5","expectedRevision":1,"expectedSnapshotRevision":7,"confirm":true,"requestKey":"20000000-0000-0000-0000-000000000014"}');raise exception 'invalid contract team activated';exception when raise_exception then if sqlerrm<>'Explicit approved policy required' then raise;end if;end;end $$;
reset role;
update league_seasons.season_registry set rules=jsonb_set(rules,'{contractPolicy,oneStepTeamIds}','[]') where season_id='s5';

select set_config('app.uid','00000000-0000-0000-0000-000000000002',false);
set role authenticated;
do $$declare result jsonb;begin
 result:=public.league_season_core_action('activate','{"id":"s5","expectedRevision":1,"expectedSnapshotRevision":7,"confirm":true,"requestKey":"20000000-0000-0000-0000-000000000004"}');if result->>'status'<>'active' or public.league_season_core_view(null)->>'id'<>'s5' then raise exception 'activation';end if;
 result:=public.league_season_core_action('activate','{"id":"s5","expectedRevision":1,"expectedSnapshotRevision":7,"confirm":true,"requestKey":"20000000-0000-0000-0000-000000000004"}');if (result->>'revision')::int<>2 then raise exception 'activation retry';end if;
 if public.league_season_core_view(null)#>'{teams,0,captainId}' is not null then raise exception 'private roster leaked';end if;
 result:=public.league_season_core_action('pause','{"id":"s5","expectedRevision":2,"expectedSnapshotRevision":8,"confirm":true,"requestKey":"20000000-0000-0000-0000-000000000005"}');if result->>'status'<>'paused' then raise exception 'pause';end if;
end $$;
reset role;
do $$begin if (select count(*) from league_seasons.season_initial_ledger where season_id='s5')<>10 or (select revision from league_private.snapshot where id=1)<>9 or (select count(*) from league_seasons.activation_baseline where season_id='s5')<>1 or not exists(select 1 from league_seasons.archives where season_id='old') then raise exception 'atomic ledger, revision or historical preservation failed';end if;end $$;
-- A stale legacy writer cannot relabel a newly activated season or reset its status.
do $$begin begin update league_private.snapshot set state=jsonb_set(state,'{league,meta,seasonId}','"old"') where id=1;raise exception 'stale legacy update accepted';exception when sqlstate 'PT409' then null;end;end $$;
select set_config('app.uid','00000000-0000-0000-0000-000000000001',false);
set role authenticated;
do $$begin begin perform public.league_season_core_action('resume','{"id":"s5","expectedRevision":2,"expectedSnapshotRevision":9,"confirm":true,"requestKey":"20000000-0000-0000-0000-000000000006"}');raise exception 'stale second manager accepted';exception when sqlstate 'PT409' then null;end;end $$;
reset role;
set role authenticated;
do $$declare result jsonb;begin
 result:=public.league_season_core_action('create',jsonb_set(public.qa_core_payload(4,'s-incomplete'),'{teams}','[]'));
 if result->>'status'<>'draft' then raise exception 'incomplete draft unavailable';end if;
 begin perform public.league_season_core_action('ready','{"id":"s-incomplete","expectedRevision":0,"requestKey":"20000000-0000-0000-0000-000000000007"}');raise exception 'incomplete accepted';exception when raise_exception then if sqlerrm='incomplete accepted' then raise;end if;end;
 if jsonb_array_length(public.league_season_core_catalog()->'seasons')<>3 then raise exception 'manager catalog incomplete';end if;
end $$;
reset role;
