begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('aaaaaaaa-0000-0000-0000-000000000001','admin@example.test',now()),('aaaaaaaa-0000-0000-0000-000000000002','one@example.test',now()),('aaaaaaaa-0000-0000-0000-000000000003','two@example.test',now());
insert into public.studio_admins values('aaaaaaaa-0000-0000-0000-000000000001');
insert into public.crm_customers(id,name,email,account_id) values('bbbbbbbb-0000-0000-0000-000000000001','One','one@example.test','aaaaaaaa-0000-0000-0000-000000000002'),('bbbbbbbb-0000-0000-0000-000000000002','Two','two@example.test','aaaaaaaa-0000-0000-0000-000000000003');
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000001';
insert into public.studio_websites(id,name,category,domain) values('cccccccc-0000-0000-0000-000000000001','Site One','Customer','https://example.test');
insert into public.studio_website_customers values('cccccccc-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000001');
insert into public.client_projects(id,customer_id,title,website_id) values('dddddddd-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000001','Launch','cccccccc-0000-0000-0000-000000000001');
insert into public.care_plans(id,name) values('eeeeeeee-0000-0000-0000-000000000001','Care');
select public.care_config('cccccccc-0000-0000-0000-000000000001',1,'eeeeeeee-0000-0000-0000-000000000001',null,'');
select set_config('test.care_secret',public.care_rotate(),true);
insert into public.studio_website_tasks(site_id,title,repeat_days,checklist,resolution,client_summary)
 values('cccccccc-0000-0000-0000-000000000001','Private task',7,'{"Verify":false}','Private resolution','Shared work');
do $$begin
 begin update public.studio_website_tasks set done=true where title='Private task';raise exception 'Unchecked task completed';exception when raise_exception then if sqlerrm<>'Complete all checklist items first' then raise;end if;end;
 update public.studio_website_tasks set done=true,checklist='{"Verify":true}' where title='Private task';
 if (select count(*) from public.studio_website_tasks where previous_task is not null and not done and due_on=current_date+7)<>1 then raise exception 'Recurrence';end if;
end$$;
set local role anon;
do $$declare record record;begin
 begin perform public.care_claim('invalid');raise exception 'Missing authentication';exception when insufficient_privilege then null;end;
 select * into strict record from public.care_claim(current_setting('test.care_secret'));
 if exists(select from public.care_claim(current_setting('test.care_secret'))) then raise exception 'Duplicate lease';end if;
 perform public.care_finish(current_setting('test.care_secret'),record.site,record.ticket,'{"outcome":"failed","detail":"HTTP failure","http":503}');
 perform public.care_finish(current_setting('test.care_secret'),record.site,record.ticket,'{"outcome":"failed","detail":"Duplicate"}');
end$$;
reset role;
do $$declare job record;code text;begin
 foreach code in array array['failed','failed','up','up'] loop
 update public.care_sites set next_check=now();
 select * into strict job from public.care_claim(current_setting('test.care_secret'));
 perform public.care_finish(current_setting('test.care_secret'),job.site,job.ticket,jsonb_build_object('outcome',code,'detail','test observation'));
 end loop;
 if (select count(*) from public.care_checks)<>5 or (select count(*) from public.care_checks where alert='Downtime')<>1 or (select count(*) from public.care_checks where alert='Recovery')<>1 then raise exception 'Transition deduplication';end if;
end$$;
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000002';
do $$declare report jsonb;begin
 select public.care_client_report('dddddddd-0000-0000-0000-000000000001') into report;
 if jsonb_array_length(report->'history')<>5 or report#>>'{work,0,summary}' is distinct from 'Shared work' or report#>>'{plan,name}' is distinct from 'Care' or report::text like '%Private%' then raise exception 'Customer projection';end if;
 if exists(select from public.care_checks) or exists(select from public.care_overview()) then raise exception 'Internal access';end if;
 begin perform public.care_rotate();raise exception 'Unauthorized runner configuration';exception when insufficient_privilege then null;end;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000003';
do $$begin begin perform public.care_client_report('dddddddd-0000-0000-0000-000000000001');raise exception 'Foreign customer';exception when insufficient_privilege then null;end;end$$;
rollback;
