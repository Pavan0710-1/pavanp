begin;

-- Bring already-registered demonstrations onto their verified custom addresses.
update public.studio_websites set domain='https://plumbing.pavanp.me/',category='Demonstration',hosting='GitHub Pages'
  where id='739a37db-60d8-57e4-bdf1-1297293722d2';
update public.studio_websites set domain='https://landscaping.pavanp.me/',category='Demonstration',hosting='GitHub Pages'
  where id='d01d31b0-b517-5f00-8181-64157b3638cb';
update public.studio_websites set domain='https://ember.pavanp.me/',category='Demonstration',hosting='GitHub Pages'
  where id='10163d7c-dfe4-5ca7-8d09-403c3c223462';
update public.studio_websites set domain='https://apex.pavanp.me/',category='Demonstration',hosting='GitHub Pages'
  where id='88cc2818-1508-5a6f-962e-5bcb331f4ab8';
update public.studio_websites set domain='https://estate.pavanp.me/',category='Demonstration',hosting='GitHub Pages'
  where id='60e85e17-74b6-56d0-a353-44dce6798e67';

-- Extend the existing publishing transaction. The previous function remains the
-- source of page, component, revision and navigation validation.
alter function public.studio_save(bigint,jsonb,boolean) rename to studio_save_v2;
revoke all on function public.studio_save_v2(bigint,jsonb,boolean) from public,anon,authenticated;

create or replace function public.studio_builder_version() returns integer
language sql immutable set search_path='' as $$ select 3 $$;

create function public.studio_save(expected bigint,content jsonb,publish_now boolean) returns bigint
language plpgsql security definer set search_path='' as $$
declare next_revision bigint; portfolio jsonb := coalesce(content#>'{site,portfolio}','[]'::jsonb);
begin
  if not public.studio_is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if jsonb_typeof(portfolio)<>'array' or jsonb_array_length(portfolio)>40 or jsonb_typeof(content->'media') is distinct from 'array' then
    raise exception 'Invalid portfolio' using errcode='22023';
  end if;
  if exists (
    select from jsonb_array_elements(portfolio) project
    where jsonb_typeof(project)<>'object'
      or coalesce(project->>'id','') !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      or length(project->>'id')>64 or length(trim(coalesce(project->>'name',''))) not between 1 and 160
      or length(coalesce(project->>'industry',''))>80 or length(coalesce(project->>'overview',''))>5000
      or length(coalesce(project->>'design',''))>5000 or length(coalesce(project->>'features',''))>6000
      or length(coalesce(project->>'technology',''))>3000
      or (coalesce(project->>'domain','')<>'' and project->>'domain' !~ '^https://[^[:space:]]+$')
      or (project->>'enabled' is distinct from 'false' and (coalesce(project->>'desktopMedia','')='' or coalesce(project->>'phoneMedia','')=''))
      or (coalesce(project->>'desktopMedia','')<>'' and project->>'desktopMedia' !~ '^/assets/studies/[a-z0-9-]+[.]webp$'
        and not exists(select from jsonb_array_elements(content->'media') media where media->>'path'=project->>'desktopMedia'
          and media->>'path' ~ '^[a-z0-9-]+[.](jpg|png|webp|avif)$'))
      or (coalesce(project->>'phoneMedia','')<>'' and project->>'phoneMedia' !~ '^/assets/studies/[a-z0-9-]+[.]webp$'
        and not exists(select from jsonb_array_elements(content->'media') media where media->>'path'=project->>'phoneMedia'
          and media->>'path' ~ '^[a-z0-9-]+[.](jpg|png|webp|avif)$'))
  ) or exists (
    select project->>'id' from jsonb_array_elements(portfolio) project group by project->>'id' having count(*)>1
  ) then raise exception 'Invalid portfolio project' using errcode='22023'; end if;

  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',project->>'id','name',left(project->>'name',160),'industry',left(project->>'industry',80),
    'businessType',left(project->>'businessType',80),'tone',left(project->>'tone',40),
    'style',left(project->>'style',40),'palette',left(project->>'palette',40),
    'featured',case when jsonb_typeof(project->'featured')='boolean' then project->'featured' else 'false'::jsonb end,
    'enabled',case when jsonb_typeof(project->'enabled')='boolean' then project->'enabled' else 'true'::jsonb end,
    'domain',left(project->>'domain',2000),'desktopMedia',left(project->>'desktopMedia',1200),
    'phoneMedia',left(project->>'phoneMedia',1200),'overview',left(project->>'overview',5000),
    'design',left(project->>'design',5000),'features',left(project->>'features',6000),
    'technology',left(project->>'technology',3000)
  )) order by position),'[]'::jsonb) into portfolio
  from jsonb_array_elements(portfolio) with ordinality entries(project,position);

  next_revision := public.studio_save_v2(expected,content,publish_now);
  if coalesce(publish_now,false) then
    update public.studio_live set document=jsonb_set(document,'{site,portfolio}',portfolio,true)
      where id and revision=next_revision;
  end if;
  return next_revision;
end $$;
revoke all on function public.studio_save(bigint,jsonb,boolean) from public,anon;
grant execute on function public.studio_save(bigint,jsonb,boolean) to authenticated;

-- Keep the private media bucket private, but allow the existing signing endpoint to
-- sign images that an administrator has explicitly published in a portfolio entry.
alter policy studio_media_release_read on storage.objects using (
  bucket_id='studio-library' and exists (
    select 1 from public.studio_live l where
      exists (
        select 1 from jsonb_array_elements(coalesce(l.document->'pages','[]'::jsonb)) p,
          jsonb_array_elements(coalesce(p->'blocks','[]'::jsonb)) b
        where b->>'media'=storage.objects.name
      ) or exists (
        select 1 from jsonb_array_elements(coalesce(l.document#>'{site,portfolio}','[]'::jsonb)) project
        where project->>'enabled' is distinct from 'false'
          and storage.objects.name in (project->>'desktopMedia',project->>'phoneMedia')
      )
  )
);

notify pgrst, 'reload schema';
commit;
