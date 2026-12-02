begin;

create table if not exists public.portal_invitations (
 customer_id uuid primary key references public.crm_customers,token_hash text not null unique,
 address text not null,expires timestamptz not null
);

alter table public.portal_invitations enable row level security;
revoke all on public.portal_invitations from public,anon,authenticated;
create or replace function public.portal_invite(customer uuid) returns text language plpgsql security definer set search_path='' as $$
declare token text:=gen_random_uuid()::text||gen_random_uuid()::text;address text;
begin
 if not public.studio_is_admin() then raise exception 'Administrator required' using errcode='42501';end if;
 select c.email into strict address from public.crm_customers c where c.id=customer and not archived and email is not null;
 insert into public.portal_invitations values(customer,encode(sha256(convert_to(token,'UTF8')),'hex'),address,now()+interval '7 days')
 on conflict(customer_id) do update set token_hash=excluded.token_hash,address=excluded.address,expires=excluded.expires;
 return token;
end$$;
create or replace function public.portal_accept(invitation text) returns void language plpgsql security definer set search_path='' as $$
declare customer uuid;
begin
 select i.customer_id into customer from public.portal_invitations i join public.crm_customers c on c.id=i.customer_id
 join auth.users u on lower(trim(u.email))=c.email and u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
 where i.token_hash=encode(sha256(convert_to(invitation,'UTF8')),'hex') and i.expires>now() and i.address=c.email and not c.archived
 and (c.account_id is null or c.account_id=u.id) for update of c,i;
 if customer is null then raise exception 'Invitation unavailable for this verified account' using errcode='42501';end if;
 update public.crm_customers set account_id=auth.uid() where id=customer;
 delete from public.portal_invitations where customer_id=customer;
end$$;
create or replace function public.client_cancel_invite(customer uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 delete from public.portal_invitations where customer_id=customer;
end$$;
create or replace function public.client_clear_invite() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from public.portal_invitations where customer_id=new.id;
 return new;
end$$;
drop trigger if exists client_clear_invite on public.crm_customers;
create trigger client_clear_invite after update on public.crm_customers for each row
 when (old.account_id is distinct from new.account_id or old.email is distinct from new.email or old.archived is distinct from new.archived)
 execute function public.client_clear_invite();

-- Only provider aggregates are retained. No visitor IDs, request logs or credentials.
create table if not exists public.client_site_daily (
 site_id uuid not null references public.studio_websites, customer_id uuid not null references public.crm_customers, day date not null,
 source text not null check(length(trim(source)) between 1 and 120),
 visitors integer check(visitors>=0), page_views integer check(page_views>=0),
 enquiries integer check(enquiries>=0), conversions integer check(conversions>=0),
 availability numeric check(availability between 0 and 100),
 popular_pages jsonb, traffic_sources jsonb, devices jsonb,
 primary key(site_id,customer_id,day)
);
alter table public.client_site_daily enable row level security;
revoke all on public.client_site_daily from public,anon,authenticated;
create or replace function public.client_import_daily(project uuid,source_name text,records jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare target uuid; customer uuid; daily jsonb; breakdown jsonb; n integer:=0;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 select p.website_id,p.customer_id into strict target,customer from public.client_projects p join public.studio_website_customers a on
 a.site_id=p.website_id and a.customer_id=p.customer_id join public.studio_websites w on w.id=a.site_id and w.category='Customer'
 where p.id=project for share of p,a,w;
 if jsonb_typeof(records) is distinct from 'array' or jsonb_array_length(records) not between 1 and 366 or octet_length(records::text)>1000000 then raise exception 'Import 1 to 366 daily records';end if;
 if exists(select 1 from jsonb_array_elements(records) r group by (r->>'day')::date having count(*)>1) then raise exception 'A date occurs twice';end if;
 for daily in select value from jsonb_array_elements(records) loop
  if jsonb_typeof(daily)<>'object' or (daily-'day'-'visitors'-'page_views'-'enquiries'-'conversions'-'availability'-'popular_pages'-'traffic_sources'-'devices')<>'{}'::jsonb
   or not(daily ? 'day') or (jsonb_strip_nulls(daily)-'day')='{}'::jsonb or (daily->>'day')::date>current_date then raise exception 'Invalid daily aggregate';end if;
  foreach breakdown in array array[daily->'popular_pages',daily->'traffic_sources',daily->'devices'] loop
   if breakdown is not null then
    if jsonb_typeof(breakdown)<>'object' then raise exception 'Use named totals for breakdowns';end if;
    if exists(select from jsonb_each(breakdown) b where length(b.key) not between 1 and 160 or b.key ~ '[?@#]' or jsonb_typeof(b.value)<>'number' or b.value::text !~ '^[0-9]{1,9}$')
     or (select count(*) from jsonb_object_keys(breakdown))>100 then raise exception 'Use at most 100 aggregate labels without personal data or query strings';end if;
   end if;
  end loop;
  insert into public.client_site_daily values(target,customer,(daily->>'day')::date,trim(source_name),(daily->>'visitors')::integer,
   (daily->>'page_views')::integer,(daily->>'enquiries')::integer,(daily->>'conversions')::integer,(daily->>'availability')::numeric,
   daily->'popular_pages',daily->'traffic_sources',daily->'devices')
  on conflict(site_id,customer_id,day) do update set source=excluded.source,visitors=excluded.visitors,page_views=excluded.page_views,enquiries=excluded.enquiries,
   conversions=excluded.conversions,availability=excluded.availability,popular_pages=excluded.popular_pages,traffic_sources=excluded.traffic_sources,devices=excluded.devices;
  n:=n+1;
 end loop;
 return n;
end$$;
create or replace function public.client_daily(project uuid,days integer default 30) returns setof public.client_site_daily
language sql stable security definer set search_path='' as $$
 select d.* from public.client_site_daily d join public.client_projects p on p.website_id=d.site_id and p.customer_id=d.customer_id
 join public.studio_website_customers a on a.site_id=d.site_id and a.customer_id=p.customer_id
 join public.studio_websites w on w.id=a.site_id and w.category='Customer'
 where p.id=project and public.client_allowed(project) and d.day between current_date-(least(366,greatest(1,days))-1) and current_date
 order by d.day
$$;
revoke all on function public.portal_invite(uuid),public.portal_accept(text),public.client_cancel_invite(uuid),public.client_clear_invite(),public.client_daily(uuid,integer),public.client_import_daily(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.portal_invite(uuid),public.portal_accept(text),public.client_cancel_invite(uuid),public.client_daily(uuid,integer),public.client_import_daily(uuid,text,jsonb) to authenticated;
alter table public.client_projects add column if not exists launched_on date;
grant update(launched_on) on public.client_projects to authenticated;
create or replace function public.client_progress_update() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (old.stage,old.progress,old.due_on) is distinct from (new.stage,new.progress,new.due_on) then
 perform public.client_post(new.id,'Update','Project progress',concat_ws(' · ',new.stage,new.progress||'% complete','Target '||new.due_on));end if;
 if old.launched_on is distinct from new.launched_on then
 perform public.client_post(new.id,'Update','Website launch',coalesce(new.launched_on::text,'Launch date to be confirmed'));end if;
 if old.maintenance is distinct from new.maintenance then
 perform public.client_post(new.id,'Update','Maintenance arrangement',coalesce(nullif(new.maintenance,''),'No arrangement recorded'));end if;
 return new;
end$$;
alter table public.client_entries add column if not exists pin_x smallint check(pin_x between 0 and 100);
alter table public.client_entries add column if not exists pin_y smallint check(pin_y between 0 and 100);
alter table public.client_entries add column if not exists viewport text check(viewport in ('Desktop','Tablet','Phone'));
create or replace function public.client_pin(project uuid,preview uuid,comment text,screen text,x integer,y integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare receipt uuid;
begin
 if x is null or y is null or screen is null or nullif(trim(comment),'') is null then raise exception 'Choose a position and enter feedback';end if;
 receipt:=public.client_post(project,'Feedback','Pinned feedback',comment,preview);
 update public.client_entries e set pin_x=x,pin_y=y,viewport=screen where e.id=receipt;
 return receipt;
end$$;
revoke all on function public.client_pin(uuid,uuid,text,text,integer,integer) from public,anon;
grant execute on function public.client_pin(uuid,uuid,text,text,integer,integer) to authenticated;

notify pgrst,'reload schema';
commit;
