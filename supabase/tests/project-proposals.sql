begin;
\ir fixtures/connect.sql
insert into public.studio_website_customers values('cccccccc-0050-0000-0000-000000000001','bbbbbbbb-0050-0000-0000-000000000001');
insert into public.intelligence_reports(id,site_id,customer_id,document,shared) values
 ('99999999-0000-4000-8000-000000000001','cccccccc-0050-0000-0000-000000000001','bbbbbbbb-0050-0000-0000-000000000001',
 '{"url":"https://one.example","device":"mobile","page":{"checks":[{"title":"Missing title","evidence":"No title","state":"Review"},{"title":"Pass","state":"Pass"}]}}',true);
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000001';
do $$declare p uuid:='dddddddd-0050-0000-0000-000000000001';q uuid;lines jsonb:='[{"name":"Website","qty":1,"cents":15000,"cycle":"Once"}]'; audit uuid:='99999999-0000-4000-8000-000000000001';begin
 begin perform agency_proposal_draft('dddddddd-0050-0000-0000-000000000002',0,'Scope','Terms',lines,0,current_date+7,'{}',audit);raise exception 'Imported unrelated audit';exception when no_data_found then null;end;
 q:=agency_proposal_draft(p,0,'Milestones','Terms',lines,0,current_date+7,'{"Objectives":"Improve navigation"}',audit);
 if (select jsonb_array_length(audit_snapshot->'findings') from ops_quotes where id=q)<>1 then raise exception 'Audit snapshot incorrect';end if;
 perform set_config('test_proposal.q',q::text,true);perform ops_quote_action(q,'Shared');
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000003';
do $$begin begin perform agency_request_revision(current_setting('test_proposal.q')::uuid,'Change scope');raise exception 'Other customer revised';exception when no_data_found then null;end;end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000002';
select agency_request_revision(current_setting('test_proposal.q')::uuid,'Change scope');
select agency_request_revision(current_setting('test_proposal.q')::uuid,'Change scope');
do $$begin begin perform ops_quote_action(current_setting('test_proposal.q')::uuid,'Accepted');raise exception 'Accepted stale request';exception when others then if sqlerrm not like 'Review the revised%' then raise;end if;end;end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000001';
do $$begin if (select count(*) from ops_tasks where source='Proposal revision')<>1 then raise exception 'Duplicate revision task';end if;end$$;
rollback;
