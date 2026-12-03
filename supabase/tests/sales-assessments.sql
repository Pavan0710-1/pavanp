-- Disposable fixture only. Exercise review, conversion and private sales fields.
begin;
\ir fixtures/connect.sql
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000001';
insert into crm_leads(customer_id,stage_id,title) select 'bbbbbbbb-0050-0000-0000-000000000001',id,'Assessment fixture' from crm_stages where intake;
do $$declare lead uuid; project uuid; f jsonb:='{"industry":"Landscaping","qualification":"Qualified","source":"Referral","outreach":"Replied","value_cents":89000,"lost_reason":"Private qualification","tags":"returning","observations":"Small enquiry button","solution":"Simpler contact path"}';begin
 select id into strict lead from crm_leads where title='Assessment fixture';
 perform agency_assess(lead,0,f);perform agency_assess(lead,0,f);
 if (select count(*) from crm_activity where title like 'Opportunity assessment saved%')<>1 then raise exception 'Duplicate assessment activity';end if;
 begin perform agency_assess(lead,0,f||'{"industry":"Updated"}');raise exception 'Accepted stale write';exception when serialization_failure then null;end;
 project:=ops_convert(lead);
 if ops_convert(lead)<>project or not exists(select from client_projects p join agency_assessments a on a.lead_id=p.source_lead where p.id=project and a.value_cents=89000) then raise exception 'Lost association';end if;
 perform set_config('qa.lead',lead::text,true);
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000002';
do $$begin
 if exists(select from agency_assessments) then raise exception 'Customer read private assessment';end if;
 begin perform agency_assess(current_setting('qa.lead')::uuid,1,'{}');raise exception 'Customer updated assessment';exception when insufficient_privilege then null;end;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000003';
do $$begin if exists(select from agency_assessments) then raise exception 'Other customer read assessment';end if;end$$;
rollback;
