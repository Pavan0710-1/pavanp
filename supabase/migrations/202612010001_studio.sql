begin;
create table public.studio_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.studio_draft (
  id boolean primary key check(id), revision bigint not null default 0,
  document jsonb not null default '{"pages":[],"media":[]}'::jsonb
);
insert into public.studio_draft(id) values(true);
create table public.studio_versions (
  revision bigint primary key, published_at timestamptz not null default now(),
  author uuid not null, document jsonb not null
);
create table public.studio_live (
  id boolean primary key check(id), revision bigint not null, document jsonb not null
);
create table public.studio_enquiries (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  contact text not null check(length(contact) between 1 and 320),
  brief text not null check(length(brief) between 1 and 10000),
  status text not null default 'New' check(status in ('New','In progress','Closed'))
);
alter table public.studio_admins enable row level security;
alter table public.studio_draft enable row level security;
alter table public.studio_versions enable row level security;
alter table public.studio_live enable row level security;
alter table public.studio_enquiries enable row level security;
revoke all on public.studio_admins, public.studio_draft, public.studio_versions, public.studio_live, public.studio_enquiries from public,anon,authenticated;
create function public.studio_is_admin() returns boolean language sql stable security definer
set search_path='' as $$ select exists(select 1 from public.studio_admins where user_id=auth.uid()) $$;
revoke all on function public.studio_is_admin() from public,anon;
grant execute on function public.studio_is_admin() to authenticated;
grant select on public.studio_live to anon,authenticated;
create policy studio_live_read on public.studio_live for select using(true);
grant select on public.studio_draft, public.studio_versions to authenticated;
create policy studio_edit_read on public.studio_draft for select to authenticated using ((select public.studio_is_admin()));
create policy studio_history_read on public.studio_versions for select to authenticated using ((select public.studio_is_admin()));
grant select,insert,update(status) on public.studio_enquiries to authenticated;
create policy studio_inbox_read on public.studio_enquiries for select to authenticated using ((select public.studio_is_admin()));
create policy studio_inbox_add on public.studio_enquiries for insert to authenticated with check ((select public.studio_is_admin()));
create policy studio_inbox_update on public.studio_enquiries for update to authenticated using ((select public.studio_is_admin()));
-- Visitors can submit a bounded brief. Only the server supplies status and timestamps.
create table public.studio_intake_limits (key_hash text primary key, received timestamptz not null);
alter table public.studio_intake_limits enable row level security;
revoke all on public.studio_intake_limits from anon,authenticated,public;
create function public.studio_submit(contact_text text, brief_text text) returns void
language plpgsql security definer set search_path='' as $$
declare headers jsonb := current_setting('request.headers',true)::jsonb;
begin
 if contact_text is null or brief_text is null or length(contact_text) not between 3 and 320 or
 position('@' in contact_text)=0 or length(trim(brief_text)) not between 1 and 10000 then raise exception 'Invalid enquiry'; end if;
 insert into public.studio_intake_limits values(md5(coalesce(nullif(headers->>'cf-connecting-ip',''),split_part(headers->>'x-forwarded-for',',',1),'shared')),now())
 on conflict(key_hash) do update set received=now() where studio_intake_limits.received<now()-interval '1 minute';
 if not found then raise exception 'Please wait a minute before sending another enquiry'; end if;
 delete from public.studio_intake_limits where received<now()-interval '1 day';
 insert into public.studio_enquiries(contact,brief) values(contact_text,brief_text);
end $$;
revoke all on function public.studio_submit(text,text) from public;
grant execute on function public.studio_submit(text,text) to anon,authenticated;
create function public.studio_save(expected bigint, content jsonb, publish_now boolean) returns bigint
language plpgsql security definer set search_path='' as $$
declare next_revision bigint; live_pages jsonb;
begin
 if not public.studio_is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
 if content is null or jsonb_typeof(content->'pages') is distinct from 'array' or
 jsonb_typeof(content->'media') is distinct from 'array' or octet_length(content::text)>2000000 then raise exception 'Invalid document'; end if;
 update public.studio_draft set revision=revision+1,document=content where id and revision=expected returning revision into next_revision;
 if not found then raise exception 'Draft changed in another session. Reload before saving.' using errcode='40001'; end if;
 if publish_now then
   insert into public.studio_versions(revision,author,document) values(next_revision,auth.uid(),content);
   -- Retain visibility/order for built-in content without releasing hidden copy.
   select coalesce(jsonb_agg((p-'blocks'-'catalogue'-'sections')||jsonb_build_object(
      'sections',(select coalesce(jsonb_agg(case when entry->>'enabled'='false'
         then jsonb_build_object('index',entry->'index','enabled',false) else entry end order by n),'[]')
         from jsonb_array_elements(p->'sections') with ordinality items(entry,n)),
      'catalogue',(select coalesce(jsonb_object_agg(group_name,(
         select jsonb_agg(case when entry->>'enabled'='false' then jsonb_build_object('index',entry->'index','enabled',false) else entry end order by n)
         from jsonb_array_elements(entries) with ordinality items(entry,n)
      )),'{}') from jsonb_each(p->'catalogue') groups(group_name,entries)),
      'blocks',(
      select coalesce(jsonb_agg(b order by j),'[]') from jsonb_array_elements(p->'blocks') with ordinality blocks(b,j)
      where b->>'enabled' is distinct from 'false'
   )) order by i),'[]') into live_pages from jsonb_array_elements(content->'pages') with ordinality pages(p,i)
   where p->>'enabled' is distinct from 'false';
   insert into public.studio_live values(true,next_revision,jsonb_build_object('pages',live_pages,'notice',case when content->'notice'->>'enabled'='true' then content->'notice' else 'null'::jsonb end))
   on conflict(id) do update set revision=excluded.revision,document=excluded.document;
 end if;
 return next_revision;
end $$;
revoke all on function public.studio_save(bigint,jsonb,boolean) from public,anon;
grant execute on function public.studio_save(bigint,jsonb,boolean) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('studio-library','studio-library',false,20971520,array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','application/pdf']);
create policy studio_media_add on storage.objects for insert to authenticated
 with check(bucket_id='studio-library' and (select public.studio_is_admin()));
create policy studio_media_admin_read on storage.objects for select to authenticated
 using(bucket_id='studio-library' and (select public.studio_is_admin()));
create policy studio_media_release_read on storage.objects for select to anon,authenticated using (
 bucket_id='studio-library' and exists (select 1 from public.studio_live l,
 jsonb_array_elements(l.document->'pages') p,jsonb_array_elements(p->'blocks') b
 where b->>'media'=storage.objects.name)
);
commit;
