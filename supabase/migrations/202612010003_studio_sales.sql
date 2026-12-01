begin;

alter table public.studio_enquiries
  drop constraint studio_enquiries_status_check,
  add column project jsonb not null default '{}'::jsonb,
  add column follow_up_on date,
  add column internal_note text not null default '' check (length(internal_note) <= 4000),
  add column last_contacted_at timestamptz,
  add column confirmed_call text check (length(confirmed_call) <= 180),
  add column updated_at timestamptz not null default now(),
  add constraint studio_enquiries_status_check
    check (status in ('New','In progress','Contacted','Call proposed','Call booked','Quoted','Closed')),
  add constraint studio_enquiries_booked_time_check
    check (status <> 'Call booked' or length(trim(coalesce(confirmed_call,''))) > 0);

grant update(follow_up_on,internal_note,last_contacted_at,confirmed_call) on public.studio_enquiries to authenticated;

create function public.studio_enquiry_timestamp() returns trigger
language plpgsql set search_path='' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke all on function public.studio_enquiry_timestamp() from public,anon,authenticated;
create trigger studio_enquiry_updated
  before update on public.studio_enquiries
  for each row execute function public.studio_enquiry_timestamp();

create function public.studio_submit_project(request_id uuid, contact_text text, brief_text text, project jsonb)
returns uuid
language plpgsql security definer set search_path='' as $$
declare
  email text := lower(trim(contact_text));
  booking jsonb;
  preferred_date date;
  zone text;
  headers jsonb := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  network_hint text := coalesce(nullif(headers->>'cf-connecting-ip',''),nullif(trim(split_part(headers->>'x-forwarded-for',',',1)),''));
begin
  if request_id is null or email is null or length(email) not between 3 and 320
     or email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or brief_text is null or length(trim(brief_text)) not between 1 and 10000
     or jsonb_typeof(project) is distinct from 'object' or octet_length(project::text)>12000
     or coalesce(project->>'kind','') not in ('quote','call')
     or jsonb_typeof(project->'name') is distinct from 'string' or length(trim(project->>'name')) not between 1 and 120
     or jsonb_typeof(project->'message') is distinct from 'string' or length(trim(project->>'message')) not between 1 and 3500 then
    raise exception 'Invalid project request' using errcode='22023';
  end if;

  -- Retries recover the original receipt before applying rate limits or time-sensitive date checks.
  perform pg_advisory_xact_lock(hashtextextended(request_id::text,0));
  if exists (select from public.studio_enquiries where id=request_id) then
    if exists (select from public.studio_enquiries e where e.id=request_id and e.contact=email
        and e.brief=brief_text and e.project=studio_submit_project.project) then
      return request_id;
    end if;
    raise exception 'Invalid project request' using errcode='22023';
  end if;

  if project->>'kind'='call' then
    booking := project->'booking';
    zone := booking->>'timezone';
    if jsonb_typeof(booking) is distinct from 'object'
       or coalesce(zone,'') not in ('Australia/Sydney','Australia/Brisbane','Australia/Adelaide','Australia/Perth','Pacific/Auckland','UTC')
       or coalesce(booking->>'window','') not in ('Morning','Afternoon','Evening')
       or coalesce(booking->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Invalid preferred call time' using errcode='22023';
    end if;
    preferred_date := (booking->>'date')::date;
    if preferred_date < (now() at time zone zone)::date then
      raise exception 'Choose a current or future call date' using errcode='22023';
    end if;
  end if;

  insert into public.studio_intake_limits values(md5('sales-email:'||email),now())
  on conflict(key_hash) do update set received=excluded.received where studio_intake_limits.received < now()-interval '1 minute';
  if not found then raise exception 'Please wait a minute before sending another enquiry' using errcode='PT429'; end if;

  if network_hint is not null then
    insert into public.studio_intake_limits values(md5('sales-network:'||network_hint),now())
    on conflict(key_hash) do update set received=excluded.received where studio_intake_limits.received < now()-interval '10 seconds';
    if not found then raise exception 'Please wait before sending another enquiry' using errcode='PT429'; end if;
  end if;
  delete from public.studio_intake_limits where received < now()-interval '1 day';
  insert into public.studio_enquiries(id,contact,brief,project) values(request_id,email,brief_text,project);
  return request_id;
end $$;
revoke all on function public.studio_submit_project(uuid,text,text,jsonb) from public;
grant execute on function public.studio_submit_project(uuid,text,text,jsonb) to anon,authenticated;

notify pgrst, 'reload schema';
commit;
