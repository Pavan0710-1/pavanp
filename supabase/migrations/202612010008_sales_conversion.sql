begin;

-- Preserve the existing Studio publish transaction and its portfolio/media checks.
do $$ begin
  if to_regprocedure('public.studio_save_portfolio(bigint,jsonb,boolean)') is null then
    alter function public.studio_save(bigint,jsonb,boolean) rename to studio_save_portfolio;
  end if;
end $$;
revoke all on function public.studio_save_portfolio(bigint,jsonb,boolean) from public,anon,authenticated;

create or replace function public.studio_save(expected bigint,content jsonb,publish_now boolean)
returns bigint language plpgsql security definer set search_path='' as $$
declare
  next_revision bigint;
  sales jsonb := content#>'{site,sales}';
begin
  if not public.studio_is_admin() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if sales is not null and (jsonb_typeof(sales)<>'object' or octet_length(sales::text)>16000) then
    raise exception 'Invalid sales settings' using errcode='22023';
  end if;
  next_revision := public.studio_save_portfolio(expected,content,publish_now);
  if sales is not null and coalesce(publish_now,false) then
    update public.studio_live set document=jsonb_set(document,'{site,sales}',sales,true)
      where id and revision=next_revision;
  end if;
  return next_revision;
end $$;
revoke all on function public.studio_save(bigint,jsonb,boolean) from public,anon;
grant execute on function public.studio_save(bigint,jsonb,boolean) to authenticated;

-- This version gates publishing controls that depend on the sales release projection.
create or replace function public.studio_builder_version() returns integer
language sql immutable set search_path='' as $$ select 4 $$;

create table if not exists public.studio_sales_counts (
  day date not null,
  event text not null,
  option text not null,
  total bigint not null default 0,
  primary key(day,event,option)
);
alter table public.studio_sales_counts enable row level security;
revoke all on public.studio_sales_counts from public,anon,authenticated;

create or replace function public.studio_sales_event(event_name text, option_name text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not (
    (event_name in ('demo_selected','configurator_started','configurator_completed','enquiry_started') and option_name='')
    or (event_name='feature_selected' and option_name in (
      'Contact forms','Online bookings','Product catalogues','E-commerce','Customer accounts',
      'Interactive galleries','Maps and service areas','Website animations','Content management',
      'Custom calculators','Customer dashboards','Search and filtering','Advanced custom functionality'))
  ) or event_name is null or option_name is null then
    raise exception 'Invalid analytics event' using errcode='22023';
  end if;
  insert into public.studio_sales_counts(day,event,option,total)
    values ((now() at time zone 'Australia/Sydney')::date,event_name,option_name,1)
    on conflict(day,event,option) do update set total=studio_sales_counts.total+1;
end $$;

create or replace function public.studio_sales_summary()
returns table(event text,option text,total bigint)
language plpgsql security definer set search_path='' as $$
begin
  if not public.studio_is_admin() then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  return query
    select c.event,c.option,sum(c.total)::bigint
    from public.studio_sales_counts c
    where c.day >= (now() at time zone 'Australia/Sydney')::date-29
    group by c.event,c.option
    union all
    select 'enquiry_succeeded'::text,''::text,count(*)
    from public.studio_enquiries e
    where e.created_at >= (((now() at time zone 'Australia/Sydney')::date-29)::timestamp at time zone 'Australia/Sydney')
    having count(*)>0;
end $$;

revoke all on function public.studio_sales_event(text,text),public.studio_sales_summary() from public,anon,authenticated;
grant execute on function public.studio_sales_event(text,text) to anon,authenticated;
grant execute on function public.studio_sales_summary() to authenticated;
notify pgrst,'reload schema';
commit;
