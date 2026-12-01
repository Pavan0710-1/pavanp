begin;
create table if not exists public.studio_websites (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 160),
 category text not null check(category in ('Own','Demonstration','Customer','Development','Archived')),
 industry text not null default 'General', domain text not null default '' check(domain='' or domain ~ '^https://'),
 repository text not null default '', hosting text not null default '', logo text not null default '' check(logo='' or logo ~ '^https://'),
 adapter text not null default 'registered' check(adapter in ('native','registered','fields-v1')),
 updated_at timestamptz not null default now(),
 check((adapter='native')=(id='00000000-0000-0000-0000-000000000001'::uuid))
);
alter table public.studio_websites add column if not exists design jsonb not null default '{}'::jsonb
 check(jsonb_typeof(design)='object' and (design-'accent'-'typeface'-'sections')='{}'::jsonb and octet_length(design::text)<4000 and jsonb_typeof(coalesce(design->'sections','[]'))='array');
create or replace function public.studio_website_touch() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now();return new;end$$;
drop trigger if exists studio_website_touch on public.studio_websites;
create trigger studio_website_touch before update on public.studio_websites for each row execute function public.studio_website_touch();
create table if not exists public.studio_website_customers (
 site_id uuid primary key references public.studio_websites on delete cascade,
 customer_id uuid not null references public.crm_customers on delete cascade
);
create table if not exists public.studio_website_members (
 site_id uuid references public.studio_websites on delete cascade,user_id uuid references auth.users on delete cascade,
 role text not null check(role in ('editor','reader')),primary key(site_id,user_id)
);
create table if not exists public.studio_website_tasks (
 id uuid primary key default gen_random_uuid(),site_id uuid not null references public.studio_websites on delete cascade,
 title text not null check(length(trim(title)) between 1 and 240), done boolean not null default false
);
create table if not exists public.studio_website_drafts (
 site_id uuid primary key references public.studio_websites on delete cascade,revision bigint not null,document jsonb not null,
 updated_at timestamptz not null default now()
);
create table if not exists public.studio_website_releases (
 site_id uuid references public.studio_websites on delete cascade,revision bigint not null,document jsonb not null,
 published_at timestamptz not null default now(),primary key(site_id,revision)
);
create or replace function public.studio_site_access(site uuid, writing boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select public.studio_is_admin() or exists(select from public.studio_website_members m
 where m.site_id=site and m.user_id=auth.uid() and (not writing or m.role='editor'))
$$;
revoke all on function public.studio_site_access(uuid,boolean) from public,anon;
grant execute on function public.studio_site_access(uuid,boolean) to authenticated;
do $$declare t text;begin
 foreach t in array array['studio_websites','studio_website_customers','studio_website_members','studio_website_tasks','studio_website_drafts','studio_website_releases'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 end loop;
 foreach t in array array['studio_websites','studio_website_customers','studio_website_members','studio_website_tasks'] loop
 execute format('grant insert,update on public.%I to authenticated',t);
 execute format('drop policy if exists admin_manage on public.%I',t);
 execute format('create policy admin_manage on public.%I for all to authenticated using (public.studio_is_admin()) with check (public.studio_is_admin())',t);
 end loop;
 foreach t in array array['studio_website_drafts','studio_website_releases'] loop
 execute format('drop policy if exists member_read on public.%I',t);
 execute format('create policy member_read on public.%I for select to authenticated using (public.studio_site_access(site_id))',t);
 end loop;
end$$;
grant delete on public.studio_website_members,public.studio_website_customers to authenticated;
drop policy if exists member_read on public.studio_websites;
create policy member_read on public.studio_websites for select to authenticated using(public.studio_site_access(id));
drop policy if exists own_role on public.studio_website_members;
create policy own_role on public.studio_website_members for select to authenticated using(user_id=auth.uid());

create or replace function public.studio_site_save(site uuid,expected bigint,content jsonb,publish_now boolean)
returns bigint language plpgsql security definer set search_path='' as $$
declare target public.studio_websites; saved bigint;
begin
 if auth.uid() is null or not public.studio_site_access(site,true) then raise exception 'Site editor access required' using errcode='42501'; end if;
 select * into strict target from public.studio_websites where id=site for update;
 if target.adapter<>'fields-v1' or target.category='Archived' then raise exception 'This website has no active field integration';end if;
 if jsonb_typeof(content) is distinct from 'object' or jsonb_typeof(content->'fields') is distinct from 'object'
 or (content-'fields'-'assets')<>'{}'::jsonb or octet_length(content::text)>1500000
 or exists(select from jsonb_each(content->'fields') e where jsonb_typeof(e.value)<>'string' or length(e.key)>140)
 or jsonb_typeof(coalesce(content->'assets','[]'))<>'array' then raise exception 'Invalid site content';end if;
 if exists(select from jsonb_array_elements_text(content->'assets') a(path) where a.path not like site::text||'/%'
   or not exists(select from jsonb_each_text(content->'fields') f where f.value='asset:'||a.path))
   or exists(select from jsonb_each_text(content->'fields') f where f.value like 'asset:%'
      and (f.value not like 'asset:'||site::text||'/%' or not (coalesce(content->'assets','[]') ? substr(f.value,7)))) then raise exception 'Invalid site asset';end if;
 select revision into saved from public.studio_website_drafts where site_id=site;
 if expected is distinct from coalesce(saved,0) then raise exception 'Draft changed. Reopen the website before saving.' using errcode='40001';end if;
 saved:=expected+1;
 insert into public.studio_website_drafts values(site,saved,content,now()) on conflict(site_id) do update set revision=excluded.revision,document=excluded.document,updated_at=excluded.updated_at;
 if publish_now then insert into public.studio_website_releases values(site,saved,content,now());end if;
 return saved;
end$$;
create or replace function public.studio_site_live(site uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select r.document from public.studio_website_releases r join public.studio_websites w on w.id=r.site_id
 where w.id=site and w.adapter='fields-v1' and w.category<>'Archived' order by r.revision desc limit 1
$$;
revoke all on function public.studio_site_save(uuid,bigint,jsonb,boolean),public.studio_site_live(uuid) from public;
grant execute on function public.studio_site_save(uuid,bigint,jsonb,boolean) to authenticated;
grant execute on function public.studio_site_live(uuid) to anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('website-media','website-media',false,20971520,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']) on conflict do nothing;
drop policy if exists website_upload on storage.objects;
create policy website_upload on storage.objects for insert to authenticated with check(bucket_id='website-media' and exists(select from public.studio_websites w where w.id::text=split_part(storage.objects.name,'/',1) and w.adapter='fields-v1' and public.studio_site_access(w.id,true)));
drop policy if exists website_member_read on storage.objects;
create policy website_member_read on storage.objects for select to authenticated using(bucket_id='website-media' and exists(select from public.studio_websites w where w.id::text=split_part(storage.objects.name,'/',1) and public.studio_site_access(w.id)));
create or replace function public.studio_asset_released(path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.studio_websites w where w.id::text=split_part(path,'/',1) and (public.studio_site_live(w.id)->'assets') ? path)
$$;
revoke all on function public.studio_asset_released(text) from public;
grant execute on function public.studio_asset_released(text) to anon,authenticated;
drop policy if exists website_released_media on storage.objects;
create policy website_released_media on storage.objects for select to anon,authenticated using(bucket_id='website-media' and public.studio_asset_released(name));
insert into public.studio_websites(id,name,category,industry,domain,repository,hosting,adapter) values
('00000000-0000-0000-0000-000000000001','PAVANP','Own','Design studio','https://pavanp.me','https://github.com/Pavan0710-1/pavanp','Cloudflare edge','native'),
('739a37db-60d8-57e4-bdf1-1297293722d2','AquaFlow Plumbing','Demonstration','Plumbing','https://plumbing.pavanp.me/','https://github.com/Pavan0710-1/plumbing','GitHub Pages','registered'),
('d01d31b0-b517-5f00-8181-64157b3638cb','VERDANT Landscaping','Demonstration','Landscaping','https://landscaping.pavanp.me/','https://github.com/Pavan0710-1/landscaping','GitHub Pages','registered'),
('10163d7c-dfe4-5ca7-8d09-403c3c223462','EMBER Restaurant','Demonstration','Restaurant','https://ember.pavanp.me/','https://github.com/Pavan0710-1/ember','GitHub Pages','registered'),
('88cc2818-1508-5a6f-962e-5bcb331f4ab8','APEX Auto','Demonstration','Automotive','https://apex.pavanp.me/','https://github.com/Pavan0710-1/apex','GitHub Pages','registered'),
('60e85e17-74b6-56d0-a353-44dce6798e67','ESTATE Real Estate','Demonstration','Real estate','https://estate.pavanp.me/','https://github.com/Pavan0710-1/estate','GitHub Pages','registered'),
('cfa5eda7-59fa-51b7-83a0-f3f93dd05043','Verdant Landscape Studio','Demonstration','Landscaping','https://pavan0710-1.github.io/outdoorlandscape/','https://github.com/Pavan0710-1/outdoorlandscape','GitHub Pages','registered'),
('99f95cbf-127b-5b3b-a949-384cc9c88f19','VYRA','Demonstration','Product','https://pavan0710-1.github.io/VYRA/','https://github.com/Pavan0710-1/VYRA','GitHub Pages','registered') on conflict(id) do nothing;
commit;
