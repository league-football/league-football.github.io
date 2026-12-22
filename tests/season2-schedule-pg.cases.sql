\set ON_ERROR_STOP on
do $$
declare n int; i int; initial jsonb; base jsonb; proposed jsonb; games jsonb; m jsonb; rejected int:=0; accepted int:=0; prior_revision bigint; prior_count bigint; msg text;
begin
 for n in 5..6 loop
  for i in 1..100 loop
   initial:=league_private.synthetic_state(n);
   games:=jsonb_build_array(
    league_private.synthetic_match('a','2027-01-02',2,'T1','T2'),
    league_private.synthetic_match('b','2027-01-02',3,'T1','T3'),
    league_private.synthetic_match('c','2027-01-02',4,'T1','T4'));
   base:=jsonb_set(initial,'{league,weeklyFixtures}',games);
   perform league_private.validate_schedule_delta_v2(initial,base);accepted:=accepted+1;
   m:=league_private.synthetic_match('d','2027-01-02',5,'T2','T5');
   perform league_private.validate_schedule_delta_v2(base,jsonb_set(base,'{league,weeklyFixtures}',games||m));accepted:=accepted+1;
   -- Each failure is checked for its exact reason, not just any exception.
   for m,msg in select * from (values
     (league_private.synthetic_match('d','2027-01-02',5,'T1','T5'),'سقف سه'),
     (league_private.synthetic_match('d','2027-01-02',4,'T2','T5'),'اشغال'),
     (league_private.synthetic_match('d','2027-01-09',5,'T2','T5'),'تعطیل'),
     (league_private.synthetic_match('d','2027-01-03',5,'T2','T5'),'روز مجاز'),
     (league_private.synthetic_match('d','2027-01-02',6,'T2','T5'),'زنگ مسابقه'),
     (league_private.synthetic_match('d','2027-01-02',5,'T5','T5'),'تیم‌های'),
     (league_private.synthetic_match('d','2027-01-02',5,'T5','T99'),'تیم‌های'),
     (league_private.synthetic_match('a','2027-01-02',5,'T2','T5'),'شناسه'),
     (league_private.synthetic_match('a','2027-01-02',2,'T1','T2'),'شناسه'),
     (league_private.synthetic_match('d','2027-01-02',5,'T2','T5','fake'),'وضعیت')
   ) as v(m,msg) loop
    begin
     perform league_private.validate_schedule_delta_v2(base,jsonb_set(base,'{league,weeklyFixtures}',games||m));
     raise exception 'Unexpected acceptance: %',msg;
    exception when sqlstate '22023' then
     if position(msg in sqlerrm)=0 then raise exception 'Unexpected error: % expected %',sqlerrm,msg;end if;rejected:=rejected+1;
    end;
   end loop;
   proposed:=jsonb_set(base,'{league,weeklyFixtures}',games||league_private.synthetic_match('d','2027-01-02',5,'T1','T5','cancelled'));
   perform league_private.validate_schedule_delta_v2(base,proposed);accepted:=accepted+1;
   begin
    perform league_private.validate_schedule_delta_v2(proposed,jsonb_set(proposed,'{league,weeklyFixtures,3,status}','"scheduled"'::jsonb));
    raise exception 'Reactivation bypass';
   exception when sqlstate '22023' then if position('سقف سه' in sqlerrm)=0 then raise;end if;rejected:=rejected+1;end;
   -- A historical four-game schedule is retained; score edits don't retroactively erase it.
   proposed:=jsonb_set(base,'{league,weeklyFixtures}',games||league_private.synthetic_match('d','2027-01-02',5,'T1','T5','played'));
   perform league_private.validate_schedule_delta_v2(proposed,jsonb_set(proposed,'{league,weeklyFixtures,3,homeScore}','2'::jsonb,true));accepted:=accepted+1;
  end loop;
 end loop;
 if accepted<>800 or rejected<>2200 then raise exception 'Unexpected case counts % %',accepted,rejected;end if;
 -- Actual table trigger and transaction rollback.
 initial:=league_private.synthetic_state(6);
 perform league_private.synthetic_save(initial,0);
 select revision into prior_revision from league_private.snapshot where id=1;
 select count(*) into prior_count from league_private.audit;
 begin
  perform league_private.synthetic_save(jsonb_set(initial,'{league,weeklyFixtures}',games||league_private.synthetic_match('d','2027-01-02',5,'T1','T5')),prior_revision);
  raise exception 'Invalid snapshot committed';
 exception when sqlstate '22023' then null;
 end;
 if (select revision from league_private.snapshot where id=1)<>prior_revision or (select count(*) from league_private.audit)<>prior_count then raise exception 'Partial transaction committed';end if;
 raise notice 'PASS SQL guard: % accepted and % denied cases; audit rollback passed',accepted,rejected;
end $$;
