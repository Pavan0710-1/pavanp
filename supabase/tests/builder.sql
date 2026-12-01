-- Run after both Studio migrations in a disposable fixture database.
begin;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.studio_admins values ('00000000-0000-0000-0000-000000000001');

set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$ begin
  begin
    perform public.studio_save_v1(0,'{}',true);
    raise exception 'Legacy implementation was callable';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.studio_save(0,'{"pages":[],"media":[]}',true);
    raise exception 'An ordinary user published';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$ begin
  if public.studio_builder_version()<>2 then raise exception 'Unexpected builder schema version'; end if;
  begin
    perform public.studio_save(0,'{"pages":[{"slug":"same"},{"slug":"same"}],"media":[]}',true);
    raise exception 'Duplicate slug was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.studio_save(0,'{"pages":[{"slug":"invalid/slug"}],"media":[]}',true);
    raise exception 'Invalid slug was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.studio_save(0,'{"pages":[{"blocks":[{"component":"unknown"}]}],"media":[]}',true);
    raise exception 'Missing component was accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

select public.studio_save(0,
'{
  "pages":[
    {"id":"page-one","slug":"example","title":"Example","sections":[{"target":"selected-work","enabled":false,"body":"private section"}],
     "blocks":[{"id":"linked","component":"shared","enabled":true},
               {"id":"hidden","component":"shared","enabled":false},
               {"kind":"Custom code","codeEnabled":false,"html":"inactive code"},
               {"kind":"Custom code","codeEnabled":true,"html":"<p>Enabled code</p>"}]},
    {"id":"draft","slug":"hidden-edition","enabled":false,"blocks":[]},
    {"id":"page-three","slug":"next","title":"Next","blocks":[]}
  ],
  "media":[],
  "components":[{"id":"shared","block":{"kind":"Project","title":"Shared story","media":"picture.webp"}},
                {"id":"unlinked","block":{"kind":"Story","title":"private template"}}],
  "site":{"headerLabel":"PAVANP Design","motion":false,"privateKey":"never released",
          "links":[{"label":"Example","pageId":"page-one","position":"both","url":"private fallback"}]}
}',false);

do $$ begin
  if exists(select from public.studio_live) then raise exception 'Draft was made live'; end if;
end $$;
select public.studio_save(1,document,true) from public.studio_draft;
reset role;
set role anon;
do $$ declare live jsonb;
begin
  select document into live from public.studio_live;
  if live is null or live #>> '{pages,0,slug}' is distinct from 'example'
    or live #>> '{pages,1,slug}' is distinct from 'next'
    or live #>> '{pages,0,sections,0,target}' is distinct from 'selected-work'
    or live #>> '{pages,0,blocks,0,title}' is distinct from 'Shared story'
    or live #>> '{pages,0,blocks,0,media}' is distinct from 'picture.webp'
    or live #>> '{pages,0,blocks,2,html}' is distinct from '<p>Enabled code</p>'
    or live #>> '{site,links,0,pageId}' is distinct from 'page-one'
    or live #>> '{site,motion}' is distinct from 'false'
    or live::text ~ 'private|inactive code|hidden-edition|components|component"' then
    raise exception 'Invalid release projection';
  end if;
  begin
    perform public.studio_save(2,'{"pages":[],"media":[]}',true);
    raise exception 'An anonymous visitor published';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.studio_save(2,'{"pages":[],"media":[]}',true);
select public.studio_save(3,document,true) from public.studio_versions where revision=2;
do $$ begin
  if (select document #>> '{pages,0,blocks,0,title}' from public.studio_live) is distinct from 'Shared story'
    or (select max(revision) from public.studio_versions)<>4 then
    raise exception 'Rollback did not create a restored publication';
  end if;
end $$;
rollback;
