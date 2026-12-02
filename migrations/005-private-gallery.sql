-- Stage only. Gallery is private until consent and school approval are both recorded.
create schema if not exists league_gallery;
revoke all on schema league_gallery from public,anon,authenticated;
grant usage on schema league_gallery to anon,authenticated;
create table if not exists league_gallery.images(
 id uuid primary key default gen_random_uuid(), object_path text not null unique check(object_path~'^[0-9a-f-]{36}\.jpg$'),
 title text not null check(char_length(title) between 2 and 100), caption text not null default '' check(char_length(caption)<=500),
 season_id text not null check(season_id~'^[A-Za-z0-9_-]{1,40}$'), match_date date not null, fixture_id text,
 consent boolean not null default false, school_approved boolean not null default false, published boolean not null default false,
 actor uuid not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(not published or (consent and school_approved))
);
alter table league_gallery.images enable row level security;
revoke all on league_gallery.images from public,anon,authenticated;
create or replace function league_gallery.is_admin() returns boolean language sql stable security definer set search_path=pg_catalog,league_gallery as $$
 select auth.uid() is not null and exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.raw_app_meta_data->>'league_admin'='true') and coalesce(auth.jwt()->'app_metadata'->>'league_admin','false')='true'
$$;
create or replace function league_gallery.can_read(path_arg text) returns boolean language sql stable security definer set search_path=pg_catalog,league_gallery as $$
 select league_gallery.is_admin() or exists(select 1 from league_gallery.images i where i.object_path=path_arg and i.published and i.consent and i.school_approved)
$$;
create or replace function league_gallery.gallery_view() returns jsonb language sql stable security definer set search_path=pg_catalog,league_gallery as $$
 select jsonb_build_object('admin',league_gallery.is_admin(),'images',coalesce(jsonb_agg(jsonb_build_object('id',i.id,'path',i.object_path,'title',i.title,'caption',i.caption,'season',i.season_id,'date',i.match_date,'fixture_id',i.fixture_id,'published',i.published,'consent',i.consent,'school_approved',i.school_approved) order by i.match_date desc,i.created_at desc),'[]')) from (select * from league_gallery.images where league_gallery.is_admin() or (published and consent and school_approved) order by match_date desc,created_at desc limit 200) i
$$;
create or replace function league_gallery.gallery_action(action text,payload jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,league_gallery as $$
declare path text; ttl text; cap text; season text; dt date; fixture text; image_id uuid; s jsonb;
begin
 if not league_gallery.is_admin() then raise exception 'فقط مدیر مجاز است.' using errcode='42501';end if;
 if action='register' then
 path:=payload->>'path';ttl:=btrim(coalesce(payload->>'title',''));cap:=btrim(coalesce(payload->>'caption',''));season:=btrim(coalesce(payload->>'season',''));fixture:=nullif(btrim(coalesce(payload->>'fixture_id','')),'');
 if path is null or path!~'^[0-9a-f-]{36}\.jpg$' or char_length(ttl) not between 2 and 100 or char_length(cap)>500 or season!~'^[A-Za-z0-9_-]{1,40}$' or coalesce(payload->>'date','')!~'^\d{4}-\d{2}-\d{2}$' then raise exception 'مشخصات تصویر معتبر نیست.';end if;
 if payload->'consent' is distinct from 'true'::jsonb or payload->'school_approved' is distinct from 'true'::jsonb then raise exception 'رضایت لازم و هماهنگی مدرسه باید پیش از ثبت تصویر تأیید شود.';end if;
 dt:=(payload->>'date')::date;select state into s from league_private.snapshot where id=1;
 if season<>coalesce(s#>>'{league,meta,seasonId}','1405') and not exists(select 1 from league_seasons.archives a where a.season_id=season) then raise exception 'فصل معتبر نیست.';end if;
 if fixture is not null and (season<>coalesce(s#>>'{league,meta,seasonId}','1405') or not exists(select 1 from jsonb_array_elements(coalesce(s#>'{league,weeklyFixtures}','[]')) m where m->>'id'=fixture and m->>'date'=dt::text)) then raise exception 'مسابقه و تاریخ تطابق ندارند.';end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='league-gallery-private' and o.name=path) then raise exception 'فایل خصوصی ثبت نشده است.';end if;
 insert into league_gallery.images(object_path,title,caption,season_id,match_date,fixture_id,consent,school_approved,actor) values(path,ttl,cap,season,dt,fixture,true,true,auth.uid()) on conflict(object_path) do nothing;
 elsif action='approve' then
 image_id:=(payload->>'id')::uuid;
 if payload->'consent' is distinct from 'true'::jsonb or payload->'school_approved' is distinct from 'true'::jsonb then raise exception 'تأیید مجدد رضایت و مدرسه لازم است.';end if;
 update league_gallery.images set consent=true,school_approved=true,published=true,updated_at=now() where id=image_id;
 if not found then raise exception 'تصویر پیدا نشد.';end if;
 elsif action='unpublish' then
 image_id:=(payload->>'id')::uuid;update league_gallery.images set published=false,consent=false,school_approved=false,updated_at=now() where id=image_id;
 if not found then raise exception 'تصویر پیدا نشد.';end if;
 else raise exception 'عملیات معتبر نیست.';
 end if;
 return league_gallery.gallery_view();
end $$;
revoke all on all functions in schema league_gallery from public,anon,authenticated;
grant execute on function league_gallery.is_admin(),league_gallery.can_read(text),league_gallery.gallery_view() to anon,authenticated;
grant execute on function league_gallery.gallery_action(text,jsonb) to authenticated;
create or replace function public.league_gallery_view() returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_gallery.gallery_view() $$;
create or replace function public.league_gallery_action(action text,payload jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_gallery.gallery_action(action,payload) $$;
revoke all on function public.league_gallery_view(),public.league_gallery_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_gallery_view() to anon,authenticated;
grant execute on function public.league_gallery_action(text,jsonb) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('league-gallery-private','league-gallery-private',false,5242880,array['image/jpeg']) on conflict(id) do nothing;
do $$ begin if exists(select 1 from storage.buckets where id='league-gallery-private' and public) then raise exception 'Gallery bucket must remain private';end if;end $$;
create policy league_gallery_insert on storage.objects for insert to authenticated with check(bucket_id='league-gallery-private' and name~'^[0-9a-f-]{36}\.jpg$' and league_gallery.is_admin());
create policy league_gallery_read on storage.objects for select to anon,authenticated using(bucket_id='league-gallery-private' and league_gallery.can_read(name) and (league_gallery.is_admin() or storage.allow_any_operation(array['object.get_authenticated_info','object.get_authenticated'])));
-- No public update/delete policy; no file overwrite. Unpublish first; physical removal is a separate admin storage operation.
