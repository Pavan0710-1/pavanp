begin;
create schema connect_private;
revoke all on schema connect_private from public, anon, authenticated;

-- An installation belongs permanently to one website and (optionally) one client project.
create table public.connect_installations (
 id uuid primary key default gen_random_uuid(),
 site_id uuid not null references public.studio_websites,
 project_id uuid references public.client_projects,
 customer_id uuid references public.crm_customers,
 kind text not null check(kind in ('form','booking','calculator')),
 version integer not null default 1 check(version=1),
 revision integer not null default 1,
 enabled boolean not null default false,
 removed boolean not null default false,
 settings jsonb not null, access_level text not null check(access_level in ('none','read','operate','configure')),
 follow_up boolean not null default false, notify boolean not null default true,
 observed_at timestamptz, updated_at timestamptz not null default now()
);
create index connect_site on public.connect_installations(site_id);
create table public.connect_records (
 id uuid primary key default gen_random_uuid(), installation uuid not null references public.connect_installations,
 request_id uuid not null, payload jsonb not null, snapshot jsonb not null,
 created_at timestamptz not null default now(), amount_cents bigint,
 staff text, starts_at timestamptz, ends_at timestamptz,
 status text not null default 'Received' check(status in ('Received','Reviewed','Requested','Confirmed','Cancelled')),
 unique(installation,request_id)
);
create index connect_history on public.connect_records(installation,created_at desc);
create index connect_calendar on public.connect_records(staff,starts_at) where status in ('Requested','Confirmed');
create table public.connect_events (
 id bigint generated always as identity primary key, record_id uuid not null references public.connect_records,
 action text not null, state text not null default 'Pending', attempts integer not null default 0,
 created_at timestamptz not null default now(), unique(record_id,action)
);
create table public.connect_presets (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 100),
 kind text not null check(kind in ('form','booking','calculator')), settings jsonb not null check(jsonb_typeof(settings)='object' and octet_length(settings::text)<=32000)
);
create table public.connect_packages (
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 1 and 100),
 lines jsonb not null check(jsonb_typeof(lines)='array' and jsonb_array_length(lines) between 1 and 30 and octet_length(lines::text)<12000)
);
create function connect_private.bound(i public.connect_installations) returns boolean language sql stable set search_path='' as $$
 select i.project_id is null or exists(select from public.client_projects p where p.id=i.project_id and p.website_id=i.site_id and p.customer_id=i.customer_id and not exists(select from public.studio_website_customers w where w.site_id=p.website_id and w.customer_id<>p.customer_id))
$$;
create function public.connect_allowed(target uuid, capability text) returns boolean language sql stable security definer set search_path='' as $$
 select public.studio_is_admin() or exists(select from public.connect_installations i where i.id=target and not i.removed
 and connect_private.bound(i) and public.client_allowed(i.project_id)
 and case capability when 'read' then i.access_level in ('read','operate','configure') when 'operate' then i.access_level in ('operate','configure') when 'configure' then i.access_level='configure' else false end)
$$;
alter table public.connect_installations enable row level security;
alter table public.connect_records enable row level security;
alter table public.connect_events enable row level security;
alter table public.connect_presets enable row level security;
alter table public.connect_packages enable row level security;
revoke all on public.connect_installations,public.connect_records,public.connect_events,public.connect_presets,public.connect_packages from public,anon,authenticated;
grant select on public.connect_installations,public.connect_records,public.connect_events,public.connect_presets,public.connect_packages to authenticated;
grant insert,delete on public.connect_presets,public.connect_packages to authenticated;
create policy connect_install_read on public.connect_installations for select to authenticated using(public.connect_allowed(id,'read'));
create policy connect_record_read on public.connect_records for select to authenticated using(public.connect_allowed(installation,'read'));
create policy connect_event_read on public.connect_events for select to authenticated using(exists(select from public.connect_records r where r.id=record_id));
create policy connect_preset_staff on public.connect_presets for all to authenticated using(public.studio_is_admin()) with check(public.studio_is_admin());
create policy connect_package_staff on public.connect_packages for all to authenticated using(public.studio_is_admin()) with check(public.studio_is_admin());

create function connect_private.require(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception '%',message using errcode='22023'; end if; end$$;
create function connect_private.uint(v jsonb,lo integer,hi integer) returns boolean language sql immutable as $$
 select case when jsonb_typeof(v)='number' and v::text ~ '^[0-9]{1,9}$' then v::text::int between lo and hi else false end
$$;
create function connect_private.validate(kind text,c jsonb) returns void language plpgsql set search_path='' as $$
declare f jsonb; ids text[]:='{}'; t jsonb:=c->'theme'; k text; person jsonb; prevstep int:=1;
begin
 perform connect_private.require((c-array['theme','title','confirmation','fields','items','minimum','discount','zone','limit','closed','staff'])='{}' and jsonb_typeof(c)='object' and octet_length(c::text)<=32000 and jsonb_typeof(c->'title')='string' and jsonb_typeof(c->'confirmation')='string' and length(trim(c->>'title')) between 1 and 120 and length(c->>'confirmation') between 1 and 400,'Enter a title and confirmation');
 perform connect_private.require(jsonb_typeof(t)='object' and t->>'accent' ~ '^#[0-9A-Fa-f]{6}$' and t->>'mode' in ('light','dark') and t->>'font' in ('system','serif','mono','inherit') and t->>'button' in ('solid','outline') and t->>'spacing' in ('compact','comfortable') and t->>'layout' in ('stack','wide') and t->>'position' in ('left','center','right') and connect_private.uint(t->'radius',0,32) and connect_private.uint(t->'border',0,4),'Invalid widget appearance');
 if kind='form' then
  perform connect_private.require(jsonb_typeof(c->'fields')='array' and jsonb_array_length(c->'fields') between 1 and 32,'Add 1–32 questions');
  for f in select value from jsonb_array_elements(c->'fields') loop
   perform connect_private.require(f->>'id' ~ '^[a-z][a-z0-9_]{0,30}$' and f->>'id' not in ('constructor','prototype') and not (f->>'id'=any(ids)) and length(trim(f->>'label')) between 1 and 120 and f->>'type' in ('text','email','long','select','file') and jsonb_typeof(f->'required')='boolean' and connect_private.uint(f->'step',1,8),'Invalid or duplicate question');
   perform connect_private.require((f->>'step')::int between prevstep and prevstep+1 and (cardinality(ids)>0 or f->>'step'='1'),'Steps must be consecutive');
   prevstep:=(f->>'step')::int;
   if f->>'type'='select' then
    perform connect_private.require(jsonb_typeof(f->'options')='array' and jsonb_array_length(f->'options') between 1 and 30 and not exists(select from jsonb_array_elements(f->'options') x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}')) not between 1 and 100),'Invalid options');
   end if;
   if f ? 'when' then perform connect_private.require(f->'when'->>'field'=any(ids) and length(f->'when'->>'equals') between 1 and 150,'Conditions must refer to an earlier answer'); end if;
   ids:=array_append(ids,f->>'id');
  end loop;
 else
  perform connect_private.require(kind in ('booking','calculator') and jsonb_typeof(c->'items')='array' and jsonb_array_length(c->'items') between 1 and 30,'Add 1–30 services or pricing rules');
  for f in select value from jsonb_array_elements(c->'items') loop
   perform connect_private.require(f->>'id' ~ '^[a-z][a-z0-9_]{0,30}$' and f->>'id' not in ('constructor','prototype') and not (f->>'id'=any(ids)) and length(trim(f->>'label')) between 1 and 120,'Invalid service');
   ids:=array_append(ids,f->>'id');
   if kind='calculator' then perform connect_private.require(connect_private.uint(f->'cents',0,99999999),'Invalid price in cents');
   else perform connect_private.require(connect_private.uint(f->'minutes',5,480),'Invalid service duration');end if;
  end loop;
  if kind='calculator' then
   perform connect_private.require(connect_private.uint(c->'minimum',0,99999999) and connect_private.uint(c->'discount',0,100),'Invalid minimum or discount');
  else
   perform connect_private.require(exists(select from pg_catalog.pg_timezone_names where name=c->>'zone') and connect_private.uint(c->'limit',1,200) and jsonb_typeof(c->'closed')='array' and jsonb_array_length(c->'closed')<=200 and not exists(select from jsonb_array_elements_text(c->'closed') d where d !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),'Invalid calendar');
   perform connect_private.require(jsonb_typeof(c->'staff')='array' and jsonb_array_length(c->'staff') between 1 and 16,'Add staff availability');
   ids:='{}';
   for person in select value from jsonb_array_elements(c->'staff') loop
    perform connect_private.require(person->>'id' ~ '^[a-z][a-z0-9_]{0,30}$' and not(person->>'id'=any(ids)) and length(trim(person->>'label')) between 1 and 100 and jsonb_typeof(person->'days')='array' and jsonb_array_length(person->'days') between 1 and 7 and not exists(select from jsonb_array_elements(person->'days') d where not connect_private.uint(d,1,7)) and person->>'open' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and person->>'close' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and person->>'open'<person->>'close','Invalid staff hours');
    ids:=array_append(ids,person->>'id');
   end loop;
  end if;
 end if;
end$$;
create function connect_private.check_preset() returns trigger language plpgsql security definer set search_path='' as $$
begin perform connect_private.validate(new.kind,new.settings);return new;end$$;
create trigger validate_connect_preset before insert on public.connect_presets for each row execute function connect_private.check_preset();
create function public.connect_save(site uuid,project uuid,extension text,config jsonb,active boolean,permissions text,task boolean,notice boolean,target uuid default null,expected integer default 0)
returns uuid language plpgsql security definer set search_path='' as $$
declare i public.connect_installations; owner_id uuid;
begin
 if target is null then
  if not public.studio_is_admin() then raise insufficient_privilege; end if;
  if project is not null then select customer_id into strict owner_id from public.client_projects where id=project and website_id=site and not exists(select from public.studio_website_customers w where w.site_id=site and w.customer_id<>client_projects.customer_id);end if;
  perform connect_private.require(not task or project is not null,'Follow-up tasks require a client project');
  perform connect_private.validate(extension,config);
  insert into public.connect_installations(site_id,project_id,customer_id,kind,settings,enabled,access_level,follow_up,notify) values(site,project,owner_id,extension,config,active,permissions,task,notice) returning id into target;
 else
  select * into strict i from public.connect_installations where id=target and not removed for update;
  if not public.connect_allowed(target,'configure') then raise insufficient_privilege;end if;
  perform connect_private.require(i.revision=expected and connect_private.bound(i),'Configuration changed or project link is stale');
  if not public.studio_is_admin() and (permissions is distinct from i.access_level or active is distinct from i.enabled) then raise insufficient_privilege;end if;
  perform connect_private.require(not task or i.project_id is not null,'Follow-up tasks require a client project');
  perform connect_private.validate(i.kind,config);
  update public.connect_installations set settings=config,access_level=permissions,enabled=active,notify=notice,follow_up=task,revision=revision+1,updated_at=now() where id=target;
 end if;
 return target;
end$$;
create function public.connect_report(target uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('total',count(*),'month',count(*) filter(where created_at>=now()-interval '30 days'),
  'upcoming',count(*) filter(where starts_at>=now() and status in ('Requested','Confirmed')),
  'estimated_cents',coalesce(sum(amount_cents) filter(where created_at>=now()-interval '30 days'),0))
 from public.connect_records where installation=target
$$;
create function public.connect_notifications(project uuid)
returns table(title text,received timestamptz) language sql stable security invoker set search_path='' as $$
 select r.snapshot->>'title',e.created_at from public.connect_events e join public.connect_records r on r.id=e.record_id
 join public.connect_installations i on i.id=r.installation where i.project_id=project and e.action='Business notification'
 order by e.id desc limit 25
$$;
create function public.connect_remove(target uuid,expected integer) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 update public.connect_installations set removed=true,enabled=false,revision=revision+1 where id=target and revision=expected;
 if not found then raise exception 'Reload the installation';end if;
end$$;
create function connect_private.live(target uuid,v integer) returns public.connect_installations language plpgsql stable set search_path='' as $$
declare i public.connect_installations;
begin
 select * into i from public.connect_installations where id=target and enabled and not removed and version=v;
 if i.id is null or not connect_private.bound(i) then raise exception 'Widget unavailable or incompatible';end if;
 return i;
end$$;
create function public.connect_open(target uuid,v integer,embedding_origin text default '') returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.connect_installations:=connect_private.live(target,v);
begin
 if embedding_origin<>'' and exists(select from public.studio_websites s where s.id=i.site_id and substring(s.domain from '^https://[^/]+')=embedding_origin) then
  update public.connect_installations set observed_at=now() where id=target and (observed_at is null or observed_at<now()-interval '15 minutes');
 end if;
 return jsonb_build_object('kind',i.kind,'version',i.version,'revision',i.revision,'settings',i.settings);
end$$;
create function connect_private.slots(i public.connect_installations, service text, worker text, day date, except_id uuid default null)
returns table(slot timestamptz,finish timestamptz) language sql stable set search_path='' as $$
 with schedule as (
  select (f->>'minutes')::int as duration,s,i.settings->>'zone' as zone
  from jsonb_array_elements(i.settings->'items') f,jsonb_array_elements(i.settings->'staff') s
  where f->>'id'=service and s->>'id'=worker and s->'days' @> to_jsonb(extract(isodow from day)::int)
   and not (i.settings->'closed' ? day::text) and day between (now() at time zone (i.settings->>'zone'))::date and (now() at time zone (i.settings->>'zone'))::date+90
 ), candidates as (
  select start_time,start_time+make_interval(mins=>duration) as end_time,zone from schedule
  cross join lateral generate_series((day+(s->>'open')::time) at time zone zone,
   ((day+(s->>'close')::time) at time zone zone)-make_interval(mins=>duration),interval '15 minutes') as start_time
 ), occupied as (
  select r.starts_at,r.ends_at from public.connect_records r join public.connect_installations x on x.id=r.installation
  where x.site_id=i.site_id and r.staff=worker and r.status in ('Confirmed','Requested') and r.id is distinct from except_id
 )
 select start_time,end_time from candidates where start_time>now()
 and not exists(select from occupied where starts_at<end_time and ends_at>start_time)
 and (select count(*) from occupied where (starts_at at time zone zone)::date=day)<(i.settings->>'limit')::int order by start_time
$$;
create function public.connect_slots(target uuid,v integer,service text,worker text,day date)
returns table(slot timestamptz) language plpgsql stable security definer set search_path='' as $$
declare i public.connect_installations:=connect_private.live(target,v);
begin
 perform connect_private.require(i.kind='booking','Booking required');
 return query select s.slot from connect_private.slots(i,service,worker,day) s;
end$$;
create function connect_private.estimate(c jsonb,quantities jsonb) returns bigint language plpgsql immutable set search_path='' as $$
declare line jsonb; qty numeric; total bigint:=0; ids text[]:='{}'; used boolean:=false;
begin
 perform connect_private.require(jsonb_typeof(quantities)='object','Enter quantities');
 for line in select value from jsonb_array_elements(c->'items') loop
  ids:=array_append(ids,line->>'id');
  if quantities ? (line->>'id') then
   perform connect_private.require(quantities->>(line->>'id') ~ '^[0-9]{1,4}([.][0-9]{1,3})?$','Invalid quantity');
   qty:=(quantities->>(line->>'id'))::numeric;
   total:=total+round(qty*(line->>'cents')::bigint); used:=used or qty>0;
  end if;
 end loop;
 perform connect_private.require(used and quantities-ids='{}','Select at least one valid item');
 return greatest((c->>'minimum')::bigint,round(total::numeric*(100-(c->>'discount')::int)/100)::bigint);
end$$;
create function connect_private.answers(c jsonb,answers jsonb) returns void language plpgsql immutable set search_path='' as $$
declare f jsonb; val text; allowed text[]:='{}'; condition jsonb;
begin
 perform connect_private.require(jsonb_typeof(answers)='object','Answers required');
 for f in select value from jsonb_array_elements(c->'fields') loop
  condition:=f->'when';
  if condition is not null and (not ((condition->>'field')=any(allowed)) or answers->>(condition->>'field') is distinct from condition->>'equals') then continue;end if;
  allowed:=array_append(allowed,f->>'id'); val:=answers->>(f->>'id');
  perform connect_private.require(not (f->>'required')::boolean or coalesce(trim(val),'')<>'','Complete required questions');
  if f->>'type'='file' then
   if answers ? (f->>'id') then
    perform connect_private.require(jsonb_typeof(answers->(f->>'id'))='object' and ((answers->(f->>'id'))-array['name','text'])='{}'
     and ((answers->(f->>'id'))->>'name') ~ '^[A-Za-z0-9 _.-]{1,100}[.]txt$'
     and jsonb_typeof((answers->(f->>'id'))->'text')='string' and octet_length((answers->(f->>'id'))->>'text') between 1 and 8192,'Attach a plain text file up to 8 KiB');
   end if;
   continue;
  end if;
  if answers ? (f->>'id') then
   perform connect_private.require(jsonb_typeof(answers->(f->>'id'))='string' and length(val)<=case when f->>'type'='long' then 4000 else 300 end,'Answer is too long or invalid');
   if val<>'' and f->>'type'='email' then perform connect_private.require(val ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$','Invalid email');end if;
   if val<>'' and f->>'type'='select' then perform connect_private.require(f->'options' ? val,'Invalid choice');end if;
  end if;
 end loop;
 perform connect_private.require(answers-allowed='{}','Unexpected or hidden question');
end$$;
create function connect_private.deliver(event_id bigint) returns void language plpgsql set search_path='' as $$
declare e public.connect_events; r public.connect_records; i public.connect_installations;
begin
 select * into strict e from public.connect_events where id=event_id for update;
 if e.state='Done' then return;end if;
 select * into strict r from public.connect_records where id=e.record_id;
 select * into strict i from public.connect_installations where id=r.installation;
 begin
  if e.action='Follow-up task' then
   perform connect_private.require(i.project_id is not null and connect_private.bound(i),'Link a valid client project');
   insert into public.ops_tasks(project_id,title,source,source_key) values(i.project_id,'Follow up · '||(i.settings->>'title'),'Connect',r.id::text) on conflict do nothing;
  end if;
  update public.connect_events set state='Done',attempts=attempts+1 where id=e.id;
 exception when others then update public.connect_events set state='Failed',attempts=attempts+1 where id=e.id;
 end;
end$$;
create function public.connect_retry(event_id bigint) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.connect_records r join public.connect_events e on e.record_id=r.id where e.id=event_id and public.connect_allowed(r.installation,'operate')) then raise insufficient_privilege;end if;
 perform connect_private.deliver(event_id);
end$$;
create function public.connect_submit(target uuid,v integer,expected integer,request_id uuid,data jsonb,trap text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare i public.connect_installations; r public.connect_records; amount bigint; start_time timestamptz; end_time timestamptz; ev bigint;
begin
 perform connect_private.require(trap='' and request_id is not null and jsonb_typeof(data)='object' and octet_length(data::text)<=24000,'Invalid request');
 select * into strict i from public.connect_installations where id=target for update;
 i:=connect_private.live(target,v);
 select * into r from public.connect_records x where x.installation=target and x.request_id=connect_submit.request_id;
 if found then
  perform connect_private.require(r.payload=data,'Reference already used');
  return jsonb_build_object('receipt',r.id,'amount_cents',r.amount_cents);
 end if;
 perform connect_private.require(i.revision=expected,'Widget updated. Reload before submitting.');
 perform connect_private.require((select count(*) from public.connect_records where installation=target and created_at>now()-interval '5 minutes')<60,'Too many requests. Try again later.');
 if i.kind='form' then
  perform connect_private.require(data-'answers'='{}','Unexpected fields'); perform connect_private.answers(i.settings,data->'answers');
 else
  perform connect_private.require(jsonb_typeof(data->'name')='string' and jsonb_typeof(data->'email')='string' and length(trim(data->>'name')) between 1 and 150 and length(data->>'email')<=254 and data->>'email' ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$','Enter your name and email');
  if i.kind='calculator' then
   perform connect_private.require(data-array['name','email','quantities']='{}','Unexpected fields');
   amount:=connect_private.estimate(i.settings,data->'quantities');
  else
   perform connect_private.require(data-array['name','email','service','worker','slot']='{}' and length(data->>'slot')<=40,'Unexpected fields');
   perform id from public.studio_websites where id=i.site_id for update;
   start_time:=(data->>'slot')::timestamptz;
   select finish into end_time from connect_private.slots(i,data->>'service',data->>'worker',(start_time at time zone (i.settings->>'zone'))::date) where slot=start_time;
   perform connect_private.require(end_time is not null,'Appointment unavailable. Choose another time.');
  end if;
 end if;
 insert into public.connect_records(installation,request_id,payload,snapshot,amount_cents,staff,starts_at,ends_at,status)
 values(target,request_id,data,i.settings,amount,data->>'worker',start_time,end_time,case when i.kind='booking' then 'Requested' else 'Received' end) returning * into r;
 insert into public.connect_events(record_id,action,state,attempts) values(r.id,'Submission received','Done',1);
 if i.notify and i.project_id is not null and i.access_level<>'none' then insert into public.connect_events(record_id,action,state,attempts) values(r.id,'Business notification','Done',1);end if;
 if i.follow_up then
  insert into public.connect_events(record_id,action) values(r.id,'Follow-up task') returning id into ev;
  perform connect_private.deliver(ev);
 end if;
 return jsonb_build_object('receipt',r.id,'amount_cents',amount);
end$$;
create function public.connect_action(record uuid,decision text,new_slot timestamptz default null,new_worker text default null)
returns void language plpgsql security definer set search_path='' as $$
declare r public.connect_records; i public.connect_installations; stop_time timestamptz; worker text;
begin
 select * into strict r from public.connect_records where id=record for update;
 select * into strict i from public.connect_installations where id=r.installation for share;
 if not public.connect_allowed(r.installation,'operate') then raise insufficient_privilege;end if;
 if decision=r.status and decision in ('Confirmed','Reviewed','Cancelled') then return;end if;
 if decision='Reschedule' then
  perform connect_private.require(r.status in ('Confirmed','Requested'),'Booking closed');
  perform id from public.studio_websites where id=i.site_id for update;
  worker:=coalesce(new_worker,r.staff);
  select finish into stop_time from connect_private.slots(i,r.payload->>'service',worker,(new_slot at time zone (i.settings->>'zone'))::date,r.id) where slot=new_slot;
  perform connect_private.require(stop_time is not null,'Time unavailable');
  update public.connect_records set starts_at=new_slot,ends_at=stop_time,staff=worker where id=r.id;
 else
  perform connect_private.require((r.status in ('Requested','Confirmed') and decision in ('Confirmed','Cancelled')) or (r.status='Received' and decision='Reviewed'),'Invalid change');
  update public.connect_records set status=decision where id=r.id;
 end if;
 insert into public.connect_events(record_id,action,state,attempts) values(r.id,decision||' · '||clock_timestamp()::text,'Done',1);
end$$;

revoke all on all functions in schema connect_private from public,anon,authenticated;
do $$declare f regprocedure;
begin
 for f in select oid::regprocedure from pg_proc where pronamespace='public'::regnamespace and proname like 'connect\_%' escape '\' loop
  execute format('revoke all on function %s from public, anon, authenticated',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
end$$;
grant execute on function public.connect_open(uuid,integer,text),public.connect_slots(uuid,integer,text,text,date),public.connect_submit(uuid,integer,integer,uuid,jsonb,text) to anon;
commit;
