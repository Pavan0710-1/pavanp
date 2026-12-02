begin;
\ir fixtures/connect.sql
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000001';
do $$
declare
 id uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
 site uuid:='cccccccc-0050-0000-0000-000000000001';
 doc jsonb:=jsonb_build_object('title','Fixture change','site_id',site,'kind','Change','attributes',
  jsonb_build_object('state','Failed','autoTask','Yes'),'notes','Internal observations');
begin
 perform infrastructure_save(id,0,doc);
 perform infrastructure_save(id,1,doc||'{"notes":"Rechecked"}');
 if (select count(*) from infrastructure_versions v where v.record_id=id)<>2 then raise exception 'History missing';end if;
 if (select count(*) from studio_website_tasks where title='Failed release · Fixture change')<>1 then raise exception 'Duplicate or missing incident';end if;
 begin perform infrastructure_save(id,1,doc);raise exception 'Stale update accepted';exception when serialization_failure then null;end;
 begin perform infrastructure_save(other,0,doc||'{"project_id":"dddddddd-0050-0000-0000-000000000002"}');raise exception 'Mismatched project accepted';exception when others then if sqlerrm not like 'Choose a project%' then raise;end if;end;
 begin perform infrastructure_save(other,0,doc||'{"attributes":{"state":"Verified live"}}');raise exception 'Unverified success';exception when others then if sqlerrm not like 'A live verification%' then raise;end if;end;
 begin perform infrastructure_save(other,0,doc||'{"attributes":{"state":"Planned","evidence":"javascript:alert(1)"}}');raise exception 'Unsafe URL';exception when others then if sqlerrm not like 'Use a public HTTPS%' then raise;end if;end;
 begin update infrastructure_records set revision=99;raise exception 'Direct writes enabled';exception when insufficient_privilege then null;end;
 perform infrastructure_save(other,0,jsonb_build_object('kind','Article','title','Runbook','related_id',id,'site_id',site,'notes','Private procedure','attributes','{}'::jsonb));
end$$;
select infrastructure_watch('cccccccc-0050-0000-0000-000000000001',true);
reset role;
insert into care_checks(site_id,target,outcome,alert,detail,links) values
 ('cccccccc-0050-0000-0000-000000000001','https://one.example','failed','Downtime','Offline fixture',0),
 ('cccccccc-0050-0000-0000-000000000001','https://other.example','failed','Downtime','Stale target fixture',0);
set local role authenticated;
select infrastructure_retry(check_id) from infrastructure_monitor_runs;
do $$begin
 if (select count(*) from infrastructure_monitor_runs where task_id is not null and attempts=1)<>1 then raise exception 'Downtime rule failed or duplicated';end if;
 if (select count(*) from infrastructure_monitor_runs where task_id is null and attempts=2 and error_code='55000')<>1 then raise exception 'Unsafe retry';end if;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000002';
do $$begin
 if exists(select from infrastructure_records) or exists(select from infrastructure_versions) or exists(select from infrastructure_actions) or exists(select from infrastructure_monitor_runs) then raise exception 'Customer read private records';end if;
 begin perform infrastructure_save(gen_random_uuid(),0,'{}');raise exception 'Customer write';exception when insufficient_privilege then null;end;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000003';
do $$begin if exists(select from infrastructure_versions) then raise exception 'Unrelated customer read history';end if;end$$;
set local role anon;
do $$begin begin perform infrastructure_save(gen_random_uuid(),0,'{}');raise exception 'Anonymous write';exception when insufficient_privilege then null;end;end$$;
rollback;
