begin;
create table public.client_projects (
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.crm_customers,
 title text not null check(length(trim(title)) between 1 and 180), business text not null default '', logo text not null default '' check(logo='' or logo ~ '^https://'),
 stage text not null default 'Discovery', progress smallint check(progress between 0 and 100), due_on date,
 editable_keys text[] not null default '{}', maintenance text not null default '', website_id uuid references public.studio_websites,
 contact_id uuid not null default auth.uid() references auth.users, created_at timestamptz not null default now()
);
create index client_projects_owner on public.client_projects(customer_id);
-- Account notices and portal records honour the same archived-customer boundary.
create or replace function public.crm_owns_notice(customer uuid, recipient uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select recipient=auth.uid() and exists(select from public.crm_customers c join auth.users u on u.id=c.account_id
 where c.id=customer and c.account_id=recipient and not c.archived and lower(trim(u.email))=c.email
 and u.email_confirmed_at is not null and u.deleted_at is null)
$$;
create function public.client_allowed(project uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.studio_is_admin() or exists(select from public.client_projects p join public.crm_customers c on c.id=p.customer_id
 join auth.users u on u.id=c.account_id where p.id=project and u.id=auth.uid() and not c.archived and u.email_confirmed_at is not null and u.deleted_at is null and lower(trim(u.email))=c.email)
$$;
alter table public.client_projects enable row level security;
create policy project_read on public.client_projects for select to authenticated using(public.client_allowed(id));
create policy project_manage on public.client_projects for all to authenticated using(public.studio_is_admin()) with check(public.studio_is_admin());
revoke all on public.client_projects from public,anon,authenticated;
grant select,insert on public.client_projects to authenticated;
grant update(editable_keys,title,business,logo,stage,progress,due_on,maintenance,website_id) on public.client_projects to authenticated;

create table public.client_entries (
 id uuid primary key default gen_random_uuid(),project_id uuid not null references public.client_projects,
 kind text not null check(kind in ('Update','Milestone','Meeting','Preview','Document','Feedback','Approval','Change request','Support','Reply','Resolution','Completed')),
 title text not null check(length(trim(title)) between 1 and 200), body text not null default '' check(length(body)<=8000),
 parent_id uuid, url text not null default '' check(url='' or url ~ '^https://'), file_path text,
 due_on date, author uuid not null default auth.uid() references auth.users, created_at timestamptz not null default now(),
 unique(project_id,id),foreign key(project_id,parent_id) references public.client_entries(project_id,id)
);
create index client_entries_time on public.client_entries(project_id,created_at desc);
create unique index client_approval_once on public.client_entries(parent_id) where kind='Approval';
create unique index client_completion_once on public.client_entries(parent_id) where kind in ('Completed','Resolution');
alter table public.client_entries enable row level security;
create policy entry_read on public.client_entries for select to authenticated using(public.client_allowed(project_id));
revoke all on public.client_entries from public,anon,authenticated;
grant select on public.client_entries to authenticated;

create table public.client_intake(project_id uuid primary key references public.client_projects, answers jsonb not null check(jsonb_typeof(answers)='object' and octet_length(answers::text)<64000),revision integer not null);
alter table public.client_intake enable row level security;
create policy intake_read on public.client_intake for select to authenticated using(public.client_allowed(project_id));
revoke all on public.client_intake from public,anon,authenticated;
grant select on public.client_intake to authenticated;
create function public.client_save_intake(project uuid,content jsonb,expected integer) returns integer language plpgsql security definer set search_path='' as $$
declare rev integer;
begin
 if not public.client_allowed(project) then raise insufficient_privilege;end if;
 insert into public.client_intake values(project,content,1) on conflict(project_id) do update set answers=excluded.answers,revision=client_intake.revision+1 where client_intake.revision=expected returning revision into rev;
 if rev is null or (rev=1 and expected<>0) then raise exception 'Brief changed. Reload before saving.' using errcode='40001';end if;
 return rev;
end$$;

create table public.client_preferences(project_id uuid references public.client_projects,user_id uuid default auth.uid(),notify boolean not null default true,seen_until timestamptz,primary key(project_id,user_id));
alter table public.client_preferences enable row level security;
create policy pref_own on public.client_preferences for all to authenticated using(user_id=auth.uid() and public.client_allowed(project_id)) with check(user_id=auth.uid() and public.client_allowed(project_id));
revoke all on public.client_preferences from public,anon,authenticated;
grant select,insert,update on public.client_preferences to authenticated;

create function public.client_file_allowed(path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.client_projects p where p.id::text=split_part(path,'/',1) and public.client_allowed(p.id))
$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('client-files','client-files',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp']);
create policy client_upload on storage.objects for insert to authenticated with check(bucket_id='client-files' and public.client_file_allowed(name) and split_part(name,'/',2)=auth.uid()::text and name ~ '^[a-f0-9-]+/[a-f0-9-]+/[a-f0-9-]+\.(pdf|png|jpg|webp)$');
create policy client_download on storage.objects for select to authenticated using(bucket_id='client-files' and public.client_file_allowed(name));

create function public.client_post(project uuid,category text,heading text,detail text default '',parent uuid default null,preview_url text default '',asset text default null,due date default null) returns uuid language plpgsql security definer set search_path='' as $$
declare original text; receipt uuid; staff boolean:=public.studio_is_admin(); customer uuid; recipient uuid;
begin
 if not public.client_allowed(project) then raise insufficient_privilege;end if;
 if not staff and category='Document' and detail in ('Quotation','Invoice','Agreement','Payment record') then raise insufficient_privilege;end if;
 if staff and category='Approval' then raise exception 'Only the verified customer can approve a design';end if;
 if not staff and category not in ('Document','Feedback','Approval','Change request','Support','Reply') then raise insufficient_privilege;end if;
 if parent is not null then select kind into strict original from public.client_entries where project_id=project and id=parent;end if;
 if category in ('Feedback','Approval','Change request') and original is distinct from 'Preview' or
 category in ('Reply','Resolution') and original is distinct from 'Support' or category='Completed' and original is distinct from 'Milestone' then raise exception 'Choose a matching project record';end if;
 if category='Preview' and preview_url='' or category<>'Preview' and preview_url<>'' then raise exception 'Invalid preview address';end if;
 if category='Document' and (asset is null or split_part(asset,'/',1)<>project::text or split_part(asset,'/',2)<>auth.uid()::text or not exists(select from storage.objects where bucket_id='client-files' and name=asset)) or category<>'Document' and asset is not null then raise exception 'Invalid document';end if;
 insert into public.client_entries(project_id,kind,title,body,parent_id,url,file_path,due_on) values(project,category,heading,detail,parent,preview_url,asset,due) returning id into receipt;
 select c.id,c.account_id into customer,recipient from public.client_projects p join public.crm_customers c on c.id=p.customer_id where p.id=project and not c.archived;
 if staff and recipient is not null and not exists(select from public.client_preferences where project_id=project and user_id=recipient and not notify) then
 insert into public.crm_notifications(customer_id,recipient_id,title,body) values(customer,recipient,left(category||' · '||heading,120),left(coalesce(nullif(detail,''),heading),1600));end if;
 return receipt;
end$$;

-- Project chat uses the account messaging table. Some installations have not activated it yet.
create function public.client_messages(project uuid,message text default null,attachment uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare agent uuid; client uuid; peer uuid; result jsonb;
begin
 if not public.client_allowed(project) then raise insufficient_privilege;end if;
 select p.contact_id,c.account_id into agent,client from public.client_projects p join public.crm_customers c on c.id=p.customer_id where p.id=project and not c.archived;
 if to_regclass('public.pp_messages') is null or client is null then return null;end if;
 if message is not null then
 if auth.uid()=client then peer:=agent;elsif auth.uid()=agent then peer:=client;else raise insufficient_privilege;end if;
 if attachment is not null and not exists(select from public.client_entries where project_id=project and id=attachment and kind='Document') then raise exception 'Choose a document shared with this project';end if;
 if length(trim(message)) not between 1 and 4000 then raise exception 'Enter 1–4000 characters';end if;
 execute 'insert into public.pp_messages(sender_id,recipient_id,kind,body) values($1,$2,''text'',jsonb_build_object(''text'',$3,''project'',$4,''projectFile'',$5))' using auth.uid(),peer,message,project,attachment;
 if auth.uid()=agent and not exists(select from public.client_preferences where project_id=project and user_id=client and not notify) then
 insert into public.crm_notifications(customer_id,recipient_id,title,body) select customer_id,client,'New project message',left(message,1600) from public.client_projects where id=project;end if;
 end if;
 execute 'select coalesce(jsonb_agg(to_jsonb(m) order by created_at),''[]''::jsonb) from (select id,sender_id,body->>''text'' as text,body->>''projectFile'' as attachment,created_at from public.pp_messages where body->>''project''=$1 and kind=''text'' and ((sender_id=$2 and recipient_id=$3) or (sender_id=$3 and recipient_id=$2)) order by created_at desc limit 200)m' into result using project::text,client,agent;
 return result;
end$$;

create function public.client_website(project uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('name',w.name,'domain',w.domain,'hosting',w.hosting,'version',(select max(revision) from public.studio_website_releases where site_id=w.id))
 from public.client_projects p join public.studio_website_customers c on p.customer_id=c.customer_id and p.website_id=c.site_id join public.studio_websites w on w.id=c.site_id
 where p.id=project and public.client_allowed(p.id) and w.category='Customer'
$$;
revoke all on function public.client_allowed(uuid),public.client_file_allowed(text),public.client_post(uuid,text,text,text,uuid,text,text,date),public.client_save_intake(uuid,jsonb,integer),public.client_messages(uuid,text,uuid),public.client_website(uuid) from public,anon;
grant execute on function public.client_allowed(uuid),public.client_file_allowed(text),public.client_post(uuid,text,text,text,uuid,text,text,date),public.client_save_intake(uuid,jsonb,integer),public.client_messages(uuid,text,uuid),public.client_website(uuid) to authenticated;
-- Allow only explicitly released fields, with the same per-site lock used by Studio.
create function public.client_site_fields(project uuid,field_key text default null,new_value text default null,expected bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.client_projects; w public.studio_websites; r public.studio_website_releases; current_rev bigint; fields jsonb;
begin
 if not public.client_allowed(project) then raise insufficient_privilege;end if;
 select * into strict p from public.client_projects where id=project for share;
 select s.* into w from public.studio_websites s join public.studio_website_customers c on c.site_id=s.id and c.customer_id=p.customer_id
 where s.id=p.website_id and s.category='Customer' and s.adapter='fields-v1' for update of s,c;
 if w.id is null then return null;end if;
 select * into r from public.studio_website_releases where site_id=w.id order by revision desc limit 1;
 if r.revision is null then return null;end if;
 if field_key is not null then
 if not(field_key=any(p.editable_keys)) or not (r.document->'fields' ? field_key) or left(r.document->'fields'->>field_key,6)='asset:' or new_value is null or length(new_value)>4000 or left(new_value,6)='asset:' then raise insufficient_privilege;end if;
 select revision into current_rev from public.studio_website_drafts where site_id=w.id;
 if r.revision is distinct from expected or current_rev is distinct from r.revision then raise exception 'A Studio draft or newer release needs review before publishing';end if;
 r.document:=jsonb_set(r.document,array['fields',field_key],to_jsonb(new_value));
 if octet_length(r.document::text)>1500000 then raise exception 'Website content limit reached';end if;
 r.revision:=r.revision+1;
 update public.studio_website_drafts set revision=r.revision,document=r.document,updated_at=now() where site_id=w.id;
 insert into public.studio_website_releases(site_id,revision,document) values(w.id,r.revision,r.document);
 end if;
 select jsonb_object_agg(e.key,e.value) into fields from jsonb_each_text(r.document->'fields') e where e.key=any(p.editable_keys) and left(e.value,6)<>'asset:';
 return jsonb_build_object('revision',r.revision,'fields',coalesce(fields,'{}'));
end$$;
revoke all on function public.client_site_fields(uuid,text,text,bigint) from public,anon;
grant execute on function public.client_site_fields(uuid,text,text,bigint) to authenticated;
create function public.client_unread(project uuid,seen timestamptz default null) returns integer language plpgsql security definer set search_path='' as $$
declare peer uuid; total integer;
begin
 if not public.client_allowed(project) then raise insufficient_privilege;end if;
 select case when auth.uid()=p.contact_id then c.account_id when auth.uid()=c.account_id then p.contact_id end into peer from public.client_projects p join public.crm_customers c on c.id=p.customer_id where p.id=project;
 if peer is null or to_regclass('public.pp_messages') is null then return 0;end if;
 if seen is not null then insert into public.client_preferences(project_id,user_id,seen_until) values(project,auth.uid(),least(seen,now())) on conflict(project_id,user_id) do update set seen_until=greatest(client_preferences.seen_until,excluded.seen_until);end if;
 execute 'select count(*) from public.pp_messages where sender_id=$1 and recipient_id=$2 and kind=''text'' and body->>''project''=$3 and created_at>coalesce((select seen_until from public.client_preferences where project_id=$4 and user_id=$2),''-infinity'')' into total using peer,auth.uid(),project::text,project;
 return total;
end$$;
revoke all on function public.client_unread(uuid,timestamptz) from public,anon;
grant execute on function public.client_unread(uuid,timestamptz) to authenticated;
create function public.client_progress_update() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (old.stage,old.progress,old.due_on) is distinct from (new.stage,new.progress,new.due_on) then
 perform public.client_post(new.id,'Update','Project progress',concat_ws(' · ',new.stage,new.progress||'% complete','Target '||new.due_on));end if;
 return new;
end$$;
create trigger client_progress_updated after update on public.client_projects for each row execute function public.client_progress_update();
revoke all on function public.client_progress_update() from public,anon,authenticated;
commit;
