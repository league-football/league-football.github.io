-- U03: additive official normalized match and private operational notices.
-- Install after matchops, roster, experience/account notice bridge and the existing league_insights feed.
-- No backfill or push delivery: applying this migration creates no notifications for historical data.
begin;
create table league_experience.normalized_match_events (
 event_key text primary key check(event_key ~ '^[a-z]+:[0-9a-f]{32}$'),
 season_id text not null,
 fixture_id text not null,
 audience text not null check(audience in ('manager','referee','captain')),
 recipient_uid uuid,
 team_id text,
 kind text not null check(kind in ('referee_assignment','referee_report','manager_match_review','manager_lineup_review','captain_lineup_review')),
 created_at timestamptz not null default now(),
 foreign key(season_id,fixture_id) references league_seasons.match_v2(season_id,fixture_id),
 check ((audience='manager' and recipient_uid is null and ((kind='manager_match_review' and team_id is null) or (kind='manager_lineup_review' and team_id is not null)))
     or (audience='referee' and recipient_uid is not null and team_id is null and kind in ('referee_assignment','referee_report'))
     or (audience='captain' and recipient_uid is not null and team_id is not null and kind='captain_lineup_review'))
);
create index normalized_match_events_recipient on league_experience.normalized_match_events(recipient_uid,created_at desc);
create index normalized_match_events_manager on league_experience.normalized_match_events(created_at desc) where audience='manager';
alter table league_experience.normalized_match_events enable row level security;
revoke all on league_experience.normalized_match_events from public,anon,authenticated;

create function league_experience.add_match_event(sid text,fid text,rev bigint,aud text,recipient uuid,tid text,k text,stamp timestamptz)
returns void language sql set search_path=pg_catalog as $$
 insert into league_experience.normalized_match_events(event_key,season_id,fixture_id,audience,recipient_uid,team_id,kind,created_at)
 values('matchnotice:'||md5(jsonb_build_array(sid,fid,rev,aud,recipient,tid,k)::text),sid,fid,aud,recipient,tid,k,stamp)
 on conflict(event_key) do nothing
$$;
revoke all on function league_experience.add_match_event(text,text,bigint,text,uuid,text,text,timestamptz) from public,anon,authenticated;

create function league_experience.capture_normalized_match()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare notice_kind text; h text; a text; changed boolean:=false; old_ref uuid;
begin
 -- Only current, official lifecycle RPC mutations can generate notifications.
 if not exists(select 1 from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id)
  where p.singleton and p.season_id=new.season_id and r.status='active') then return new;end if;
 if tg_op='INSERT' then
  if new.status='scheduled' then notice_kind:='schedule';end if;
  if new.status='scheduled' and new.referee_uid is not null then changed:=true;end if;
 else
  old_ref:=old.referee_uid;
  if new.status='approved' and ((new.status,new.home_score,new.away_score,new.home_penalties,new.away_penalties)
      is distinct from (old.status,old.home_score,old.away_score,old.home_penalties,old.away_penalties)
      or exists(select 1 from league_seasons.match_report_v2 q where q.season_id=new.season_id and q.fixture_id=new.fixture_id and q.report_revision=new.revision and q.status='approved')) then
    notice_kind:='result';
  elsif new.status='cancelled' and old.status is distinct from 'cancelled' then notice_kind:='cancelled';
  elsif new.status in ('scheduled','postponed') and (new.status,new.match_date,new.slot,new.home_team_id,new.away_team_id)
       is distinct from (old.status,old.match_date,old.slot,old.home_team_id,old.away_team_id) then notice_kind:='schedule';end if;
  changed:=new.referee_uid is distinct from old_ref or (notice_kind in ('schedule','cancelled') and old_ref is not null);
 end if;
 if notice_kind is not null then
  -- Public feed contains only registered team names and a namespaced opaque item key, never actors, player IDs, report/lineup text, or provisional scores.
  select t.name into h from league_seasons.season_teams t where t.season_id=new.season_id and t.team_id=new.home_team_id;
  select t.name into a from league_seasons.season_teams t where t.season_id=new.season_id and t.team_id=new.away_team_id;
  insert into league_insights.notices(revision,kind,item_key,home,away,created_at)
  values(new.revision,notice_kind,'normalized-match:'||md5(jsonb_build_array(new.season_id,new.fixture_id)::text),h,a,new.updated_at)
  on conflict(revision,kind,item_key) do nothing;
 end if;
 if changed then
  if old_ref is not null then perform league_experience.add_match_event(new.season_id,new.fixture_id,new.revision,'referee',old_ref,null,'referee_assignment',new.updated_at);end if;
  if new.referee_uid is not null and new.referee_uid is distinct from old_ref then perform league_experience.add_match_event(new.season_id,new.fixture_id,new.revision,'referee',new.referee_uid,null,'referee_assignment',new.updated_at);end if;
 end if;
 return new;
end $$;
revoke all on function league_experience.capture_normalized_match() from public,anon,authenticated;
create trigger league_capture_normalized_match after insert or update on league_seasons.match_v2 for each row execute function league_experience.capture_normalized_match();

create function league_experience.capture_normalized_report()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if not exists(select 1 from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton and p.season_id=new.season_id and r.status='active') then return new;end if;
 if tg_op='INSERT' then
  -- Draft reports never generate alerts. A new approved row is an official correction.
  if new.status='submitted' then perform league_experience.add_match_event(new.season_id,new.fixture_id,new.report_revision,'manager',null,null,'manager_match_review',new.updated_at);
  elsif new.status='approved' then perform league_experience.add_match_event(new.season_id,new.fixture_id,new.report_revision,'referee',new.referee_uid,null,'referee_report',new.updated_at);end if;
 elsif old.status='submitted' and new.status in ('approved','rejected','changes-requested') then
  perform league_experience.add_match_event(new.season_id,new.fixture_id,new.report_revision,'referee',new.referee_uid,null,'referee_report',new.updated_at);
 end if;
 return new;
end $$;
revoke all on function league_experience.capture_normalized_report() from public,anon,authenticated;
create trigger league_capture_normalized_report after insert or update of status on league_seasons.match_report_v2 for each row execute function league_experience.capture_normalized_report();

create function league_experience.capture_normalized_lineup()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare changed boolean; captain uuid;
begin
 if not exists(select 1 from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton and p.season_id=new.season_id and r.status='active') then return new;end if;
 if tg_op='INSERT' then changed:=new.lineup_status<>'none';
 else changed:=new.lineup_status is distinct from old.lineup_status or (new.lineup_status='submitted' and new.lineup_players is distinct from old.lineup_players);end if;
 if not changed then return new;end if;
 if new.lineup_status='submitted' then
  perform league_experience.add_match_event(new.season_id,new.fixture_id,new.revision,'manager',null,new.team_id,'manager_lineup_review',new.updated_at);
 elsif new.lineup_status in ('approved','changes-requested') then
  select b.uid into captain from league_seasons.season_teams t join league_player_v1.bindings b on b.player_id=t.captain_id
   where t.season_id=new.season_id and t.team_id=new.team_id and league_seasons.match_captain_team_v2(t.season_id,b.uid)=t.team_id;
  if captain is not null then perform league_experience.add_match_event(new.season_id,new.fixture_id,new.revision,'captain',captain,new.team_id,'captain_lineup_review',new.updated_at);end if;
 end if;
 return new;
end $$;
revoke all on function league_experience.capture_normalized_lineup() from public,anon,authenticated;
create trigger league_capture_normalized_lineup after insert or update of lineup_status,lineup_players on league_seasons.match_team_state_v2 for each row execute function league_experience.capture_normalized_lineup();

-- Supabase role grants are still evaluated on every feed read. No direct public table/trigger/helper access.
create function league_experience.normalized_match_notice_items(who uuid,review_enabled boolean)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare result jsonb;
begin
 if who is null or who is distinct from league_player_v1.active_uid() then raise exception 'authentication required' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',e.event_key,'kind',e.kind,'created',e.created_at) order by e.created_at desc,e.event_key),'[]'::jsonb) into result
 from (select n.* from league_experience.normalized_match_events n where
   (coalesce(review_enabled,false) or n.kind='referee_assignment')
   and (
     (n.audience='manager' and league_seasons.is_admin())
     or (n.audience='referee' and n.recipient_uid=who and exists(select 1 from league_ops.referees r where r.user_id=who and r.active))
     or (n.audience='captain' and n.recipient_uid=who and exists(select 1 from league_seasons.current_pointer p where p.singleton and p.season_id=n.season_id) and league_seasons.match_captain_team_v2(n.season_id,who)=n.team_id)
   ) order by n.created_at desc,n.event_key limit 100) e;
 return result;
end $$;
revoke all on function league_experience.normalized_match_notice_items(uuid,boolean) from public,anon,authenticated;
commit;
