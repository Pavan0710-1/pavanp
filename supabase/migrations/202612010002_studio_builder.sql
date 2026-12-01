begin;

-- Keep the existing revision lock, version history and row permissions.
-- The wrapper adds validation and finishes the same transactional release.
alter function public.studio_save(bigint, jsonb, boolean) rename to studio_save_v1;
revoke all on function public.studio_save_v1(bigint,jsonb,boolean) from public,anon,authenticated;

create function public.studio_builder_version() returns integer
language sql immutable set search_path='' as $$ select 2 $$;
revoke all on function public.studio_builder_version() from public,anon;
grant execute on function public.studio_builder_version() to authenticated;

create function public.studio_save(expected bigint, content jsonb, publish_now boolean) returns bigint
language plpgsql security definer set search_path='' as $$
declare
  next_revision bigint;
  release_pages jsonb;
  settings jsonb;
  navigation jsonb;
  components jsonb;
  component_map jsonb;
begin
  if not public.studio_is_admin() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if content is null or jsonb_typeof(content->'pages') is distinct from 'array'
       or jsonb_typeof(content->'media') is distinct from 'array'
       or octet_length(content::text)>2000000 then
    raise exception 'Invalid document' using errcode='22023';
  end if;
  components := coalesce(content->'components','[]'::jsonb);
  settings := coalesce(content->'site','{}'::jsonb);
  navigation := coalesce(settings->'links','[]'::jsonb);
  if jsonb_typeof(components)<>'array' or jsonb_typeof(settings)<>'object' or jsonb_typeof(navigation)<>'array' then
    raise exception 'Invalid builder settings' using errcode='22023';
  end if;
  if exists (
    select from jsonb_array_elements(content->'pages') p
    where jsonb_typeof(p)<>'object'
       or (p ? 'blocks' and jsonb_typeof(p->'blocks')<>'array')
       or (p ? 'sections' and jsonb_typeof(p->'sections')<>'array')
       or (p ? 'catalogue' and jsonb_typeof(p->'catalogue')<>'object')
  ) then
    raise exception 'Invalid page structure' using errcode='22023';
  end if;
  if exists (
    select from jsonb_array_elements(content->'pages') p
    where coalesce(p->>'slug','')<>''
      and (coalesce(p->>'route','')<>'' or length(p->>'slug')>80
        or p->>'slug' !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
        or p->>'slug' ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$')
  ) or exists (
    select p->>'slug' from jsonb_array_elements(content->'pages') p
    where coalesce(p->>'slug','')<>''
    group by p->>'slug' having count(*)>1
  ) then
    raise exception 'Edition URL slugs must be valid and unique' using errcode='22023';
  end if;
  if exists (
    select from jsonb_array_elements(components) c
    where coalesce(c->>'id','')='' or jsonb_typeof(c->'block') is distinct from 'object'
  ) or exists (
    select c->>'id' from jsonb_array_elements(components) c
    group by c->>'id' having count(*)>1
  ) then
    raise exception 'A reusable section is invalid' using errcode='22023';
  end if;
  select coalesce(jsonb_object_agg(c->>'id',c->'block'),'{}') into component_map
  from jsonb_array_elements(components) c;
  if exists (
    select from jsonb_array_elements(content->'pages') p cross join jsonb_array_elements(p->'blocks') b
    where coalesce(b->>'component','')<>'' and not (component_map ? (b->>'component'))
  ) then
    raise exception 'A reusable section is missing' using errcode='22023';
  end if;
  if exists (
    select from (
      select b from jsonb_array_elements(content->'pages') p cross join jsonb_array_elements(p->'blocks') b
      union all select c->'block' from jsonb_array_elements(components) c
    ) blocks(b)
    where b->>'kind'='Custom code'
      and greatest(length(b->>'html'),length(b->>'css'),length(b->>'js'))>50000
  ) then
    raise exception 'Limit each code field to 50,000 characters' using errcode='22023';
  end if;

  next_revision := public.studio_save_v1(expected,content,publish_now);
  if not coalesce(publish_now,false) then return next_revision; end if;

  -- Draft-only library, disabled content, and inactive code stay out of the public payload.
  select coalesce(jsonb_agg(
    (published.page - 'blocks' - 'sections') || jsonb_build_object(
      'sections', (
        select coalesce(jsonb_agg(
          case when item->>'enabled'='false' then
            jsonb_strip_nulls(jsonb_build_object('index',item->'index','target',item->'target','enabled',false))
          else item end order by position
        ),'[]') from jsonb_array_elements(draft.page->'sections') with ordinality s(item,position)
      ),
      'blocks', (
        select coalesce(jsonb_agg(
          case when merged.item->>'kind'='Custom code' and merged.item->'codeEnabled'='true'::jsonb
            then merged.item
            else merged.item-'html'-'css'-'js' end order by position
        ),'[]')
        from jsonb_array_elements(draft.page->'blocks') with ordinality b(item,position)
        cross join lateral (select (coalesce(component_map->(b.item->>'component'),'{}'::jsonb)||b.item)-'component' as item) merged
        where merged.item->>'enabled' is distinct from 'false'
      )
    ) order by published.position
  ),'[]') into release_pages
  from public.studio_live l
  cross join lateral jsonb_array_elements(l.document->'pages') with ordinality published(page,position)
  join (
    select page, row_number() over(order by position) as release_position
    from jsonb_array_elements(content->'pages') with ordinality items(page,position)
    where page->>'enabled' is distinct from 'false'
  ) draft on draft.release_position=published.position
  where l.id and l.revision=next_revision;

  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'label',left(link->>'label',120),
    'url',case when coalesce(link->>'pageId','')='' then left(link->>'url',2000) end,
    'pageId',link->>'pageId',
    'position',link->>'position'
  )) order by position),'[]') into navigation
  from jsonb_array_elements(navigation) with ordinality links(link,position);

  settings := jsonb_strip_nulls(jsonb_build_object(
    'headerLabel',left(settings->>'headerLabel',80),
    'footerText',left(settings->>'footerText',1400),
    'theme',case when settings->>'theme' in ('ink','plum','forest') then settings->>'theme' end,
    'accent',case when settings->>'accent' ~ '^#[a-fA-F0-9]{6}$' then settings->>'accent' end,
    'welcome',case when jsonb_typeof(settings->'welcome')='boolean' then settings->'welcome' end,
    'motion',case when jsonb_typeof(settings->'motion')='boolean' then settings->'motion' end,
    'webgl',case when jsonb_typeof(settings->'webgl')='boolean' then settings->'webgl' end,
    'replaceNav',case when jsonb_typeof(settings->'replaceNav')='boolean' then settings->'replaceNav' end,
    'replaceFooter',case when jsonb_typeof(settings->'replaceFooter')='boolean' then settings->'replaceFooter' end,
    'transition',case when settings->>'transition' in ('focus','dissolve') then settings->>'transition' end,
    'transitionMs',case when settings->>'transitionMs' ~ '^[0-9]{1,4}$' then least(900,greatest(180,(settings->>'transitionMs')::integer)) end,
    'links',navigation
  ));

  update public.studio_live
  set document=jsonb_set(jsonb_set(document,'{pages}',release_pages),'{site}',settings)
  where id and revision=next_revision;
  return next_revision;
end $$;
revoke all on function public.studio_save(bigint,jsonb,boolean) from public,anon;
grant execute on function public.studio_save(bigint,jsonb,boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
