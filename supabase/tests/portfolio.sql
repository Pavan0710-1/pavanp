-- Run after migrations 001-007 in a disposable fixture database.
begin;
insert into auth.users values
  ('00000000-0000-0000-0000-000000000071'),
  ('00000000-0000-0000-0000-000000000072');
insert into public.studio_admins values ('00000000-0000-0000-0000-000000000071');

set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000072';
do $$ begin
  begin
    perform public.studio_save(0,'{"pages":[],"media":[],"site":{"portfolio":[]}}',true);
    raise exception 'An ordinary user published a portfolio';
  exception when insufficient_privilege then null;
  end;
end $$;

set local request.jwt.claim.sub='00000000-0000-0000-0000-000000000071';
do $$ begin
  if public.studio_builder_version()<>3 then raise exception 'Portfolio publishing upgrade unavailable'; end if;
  begin
    perform public.studio_save(0,'{"pages":[],"media":[],"site":{"portfolio":[{"id":"same","name":"One"},{"id":"same","name":"Two"}]}}',true);
    raise exception 'Duplicate portfolio URL was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.studio_save(0,'{"pages":[],"media":[],"site":{"portfolio":[{"id":"unsafe","name":"Unsafe","domain":"javascript:alert(1)"}]}}',true);
    raise exception 'Unsafe portfolio domain was accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.studio_save(0,'{"pages":[],"media":[],"site":{"portfolio":[{"id":"missing-media","name":"Missing media","desktopMedia":"not-uploaded.webp"}]}}',true);
    raise exception 'Unknown portfolio media was accepted';
  exception when invalid_parameter_value then null;
  end;
end $$;

select public.studio_save(0,
'{
  "pages":[],
  "media":[{"path":"custom.webp","name":"Custom"}],
  "site":{"portfolio":[
    {"id":"aquaflow","name":"AquaFlow Plumbing","industry":"Plumbing","businessType":"Local business",
     "tone":"aqua","style":"Modern","palette":"Ocean blue","featured":true,"enabled":true,
     "domain":"https://plumbing.pavanp.me","desktopMedia":"/assets/studies/plumbing-desktop.webp",
     "phoneMedia":"custom.webp","overview":"Service concept","design":"Trust-led design",
     "features":"Quote journey","technology":"Semantic HTML","privateKey":"never release"}
  ]}
}',true);

do $$ declare live jsonb; draft jsonb;
begin
  select document into live from public.studio_live;
  select document into draft from public.studio_draft;
  if live #>> '{site,portfolio,0,name}' is distinct from 'AquaFlow Plumbing'
    or live #>> '{site,portfolio,0,phoneMedia}' is distinct from 'custom.webp'
    or live::text ~ 'privateKey'
    or draft #>> '{site,portfolio,0,name}' is distinct from 'AquaFlow Plumbing' then
    raise exception 'Portfolio release projection failed';
  end if;
  if (select domain from public.studio_websites where id='60e85e17-74b6-56d0-a353-44dce6798e67')
      is distinct from 'https://estate.pavanp.me/' then
    raise exception 'Demonstration registry was not upgraded';
  end if;
end $$;

reset role;
alter table storage.objects enable row level security;
grant usage on schema storage to anon;
grant select on storage.objects to anon;
insert into storage.objects(bucket_id,name) values
  ('studio-library','custom.webp'),
  ('studio-library','draft.webp');
set local role anon;
do $$ begin
  if (select count(*) from storage.objects where name='custom.webp')<>1
    or exists(select from storage.objects where name='draft.webp') then
    raise exception 'Published portfolio media visibility failed';
  end if;
  begin
    perform public.studio_save(1,'{"pages":[],"media":[]}',true);
    raise exception 'An anonymous visitor published';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
