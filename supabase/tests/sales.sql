-- Run after all migrations in a disposable fixture database.
begin;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.studio_admins values ('00000000-0000-0000-0000-000000000001');
set role anon;
do $$
declare
  ref uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  payload jsonb := '{"kind":"quote","name":"Alex","message":"A new site","plan":{"pageCount":4,"pages":["Home","Contact"],"budget":"Prefer to discuss"}}';
begin
  if public.studio_submit_project(ref,' ALEX@example.test ','Brief',payload)<>ref then raise exception 'Receipt did not match'; end if;
  if public.studio_submit_project(ref,'alex@example.test','Brief',payload)<>ref then raise exception 'Retry did not match'; end if;
  begin
    perform public.studio_submit_project(ref,'other@example.test','Brief',payload);
    raise exception 'An unrelated request reused the reference';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.studio_submit_project('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','alex@example.test','Again',payload);
    raise exception 'Repeat submission not limited';
  exception when sqlstate 'PT429' then null;
  end;
  begin
    perform public.studio_submit_project('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','guest@example.test','No date',
      '{"kind":"call","name":"Guest","message":"New website"}');
    raise exception 'Call without a valid date was accepted';
  exception when invalid_parameter_value then null;
  end;
  perform public.studio_submit_project('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','guest@example.test','Call request',
    jsonb_build_object('kind','call','name','Guest','message','New website',
      'booking',jsonb_build_object('timezone','Australia/Sydney','window','Morning','date',((now() at time zone 'Australia/Sydney')::date+1)::text)));
  begin
    perform project from public.studio_enquiries;
    raise exception 'Anonymous traffic read customer details';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$ begin
  if exists(select from public.studio_enquiries) then raise exception 'Non-admin read enquiries'; end if;
  update public.studio_enquiries set internal_note='unexpected';
  if found then raise exception 'Non-admin edited enquiries'; end if;
end $$;

set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$
declare previous_timestamp timestamptz;
begin
  if (select count(*) from public.studio_enquiries)<>2 then raise exception 'Retry created a duplicate'; end if;
  if (select project #>> '{plan,pageCount}' from public.studio_enquiries where contact='alex@example.test') is distinct from '4' then
    raise exception 'Structured brief was lost';
  end if;
  select updated_at into previous_timestamp from public.studio_enquiries where contact='guest@example.test';
  begin
    update public.studio_enquiries set status='Call booked' where contact='guest@example.test';
    raise exception 'Call booked without a confirmed time';
  exception when check_violation then null;
  end;
  update public.studio_enquiries
    set status='Call booked', confirmed_call='12 Jan 2027, 2 pm Sydney time',
        follow_up_on='2027-01-12',internal_note='Owner-only note',last_contacted_at=now()
    where contact='guest@example.test';
  if not exists(select from public.studio_enquiries where contact='guest@example.test' and status='Call booked'
    and updated_at>previous_timestamp and follow_up_on='2027-01-12' and internal_note='Owner-only note' and last_contacted_at is not null) then
    raise exception 'Enquiry update did not persist';
  end if;
end $$;
rollback;
