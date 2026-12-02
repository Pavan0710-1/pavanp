begin;

alter table public.studio_website_tasks add column if not exists kind text not null default 'task' check(kind in ('task','note'));
alter table public.studio_website_tasks add column if not exists recorded_at timestamptz;
alter table public.studio_website_tasks alter column recorded_at set default now();
alter table public.studio_websites add column if not exists planned_capabilities text[] not null default '{}'
 check(planned_capabilities <@ array['Copy and links','Images and video','Design settings','Navigation','SEO','Industry content']);

-- Immutable content snapshots. Files stay in their existing private buckets.
create table if not exists public.studio_website_backups (
 site_id uuid not null references public.studio_websites(id),
 revision bigint not null, document jsonb not null,
 created_at timestamptz not null default now(), primary key(site_id,revision)
);
alter table public.studio_website_backups enable row level security;
revoke all on public.studio_website_backups from public,anon,authenticated;
grant select on public.studio_website_backups to authenticated;
drop policy if exists admin_read on public.studio_website_backups;
create policy admin_read on public.studio_website_backups for select to authenticated using(public.studio_is_admin());

create or replace function public.studio_backup_website(site uuid,expected bigint)
returns bigint language plpgsql security definer set search_path='' as $$
declare rev bigint; doc jsonb; target public.studio_websites;
begin
 if not public.studio_is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
 select * into strict target from public.studio_websites where id=site for share;
 if target.adapter='native' then
  select revision,document into rev,doc from public.studio_draft where id for share;
 elsif target.adapter='fields-v1' then
  select revision,document into rev,doc from public.studio_website_drafts where site_id=site for share;
 end if;
 if doc is null or rev=0 then raise exception 'Save a website draft first';end if;
 if expected is distinct from rev then raise exception 'Draft changed. Reload the workspace.' using errcode='40001';end if;
 insert into public.studio_website_backups(site_id,revision,document) values(site,rev,doc) on conflict do nothing;
 return rev;
end$$;
create or replace function public.studio_restore_website_backup(site uuid,source_revision bigint,expected bigint)
returns bigint language plpgsql security definer set search_path='' as $$
declare doc jsonb; target public.studio_websites;
begin
 if not public.studio_is_admin() then raise exception 'Administrator access required' using errcode='42501';end if;
 select * into strict target from public.studio_websites where id=site for update;
 if target.category='Archived' then raise exception 'Archived website';end if;
 select document into strict doc from public.studio_website_backups where site_id=site and revision=source_revision;
 if target.adapter='native' then return public.studio_save(expected,doc,false);end if;
 return public.studio_site_save(site,expected,doc,false);
end$$;

-- Register the site and its optional CRM association together.
create or replace function public.studio_register_website(site uuid,metadata jsonb,customer uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
begin
 if not public.studio_is_admin() then raise exception 'Administrator access required' using errcode='42501';end if;
 insert into public.studio_websites(id,name,domain,category,industry,repository,hosting,logo,design,planned_capabilities)
 values(site,metadata->>'name',coalesce(metadata->>'domain',''),metadata->>'category',metadata->>'industry',
 coalesce(metadata->>'repository',''),coalesce(metadata->>'hosting',''),coalesce(metadata->>'logo',''),coalesce(metadata->'design','{}'::jsonb),
 array(select jsonb_array_elements_text(coalesce(metadata->'planned_capabilities','[]'::jsonb))));
 if customer is not null then insert into public.studio_website_customers values(site,customer);end if;
 return site;
end$$;
revoke all on function public.studio_backup_website(uuid,bigint),public.studio_restore_website_backup(uuid,bigint,bigint),public.studio_register_website(uuid,jsonb,uuid) from public,anon;
grant execute on function public.studio_backup_website(uuid,bigint),public.studio_restore_website_backup(uuid,bigint,bigint),public.studio_register_website(uuid,jsonb,uuid) to authenticated;

insert into public.studio_websites(id,name,category,industry,domain,repository,hosting)
select '4aa531e6-944f-40dd-9ca9-e9b6d73a23db','FORGE','Demonstration','Fitness','https://fitness.pavanp.me/','https://github.com/Pavan0710-1/forge','GitHub Pages'
where not exists (select from public.studio_websites where lower(rtrim(domain,'/'))='https://fitness.pavanp.me' or lower(rtrim(repository,'/'))='https://github.com/pavan0710-1/forge')
on conflict do nothing;
commit;
