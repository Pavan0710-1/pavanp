-- Run only on the disposable database after migrations 001–018.
begin;
\ir fixtures/connect.sql
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000001';
select set_config('test_fin.project','dddddddd-0050-0000-0000-000000000001',true);
select set_config('test_fin.quote',ops_quote_draft(current_setting('test_fin.project')::uuid,0,'Website scope','Recorded terms','[{"name":"Website","qty":2,"cents":12500,"cycle":"Once"},{"name":"Care","qty":1,"cents":1000,"cycle":"Monthly"}]',2500,current_date+7)::text,true);
select ops_quote_action(current_setting('test_fin.quote')::uuid,'Shared');
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000002';
select ops_quote_action(current_setting('test_fin.quote')::uuid,'Accepted');
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000001';
select set_config('test_fin.inv',gen_random_uuid()::text,true);
select finance_draft(current_setting('test_fin.inv')::uuid,current_setting('test_fin.quote')::uuid,0,'Design deposit','Milestone',null,10000,0,current_date+7);
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000002';
do $$begin
 if exists(select from finance_invoices) or exists(select from finance_profile) then raise exception 'Draft or settings leaked';end if;
 begin perform finance_decide(current_setting('test_fin.inv')::uuid,1,'Issued');raise exception 'Customer issued invoice';exception when insufficient_privilege then null;end;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000001';
do $$declare i uuid:=current_setting('test_fin.inv')::uuid;q uuid:=current_setting('test_fin.quote')::uuid; second uuid:=gen_random_uuid(); entry uuid:=gen_random_uuid(); d date:=(now() at time zone 'Australia/Sydney')::date;
begin
 begin perform finance_decide(i,1,'Issued');raise exception 'Missing issuer allowed';exception when others then if sqlerrm not like 'Review issuer%' then raise;end if;end;
 perform finance_settings(0,'Fixture studio','','Unregistered','Use the supplied reference','');
 perform finance_decide(i,1,'Issued');perform finance_decide(i,1,'Issued');
 perform finance_settings(1,'Updated issuer','','Unregistered','','');
 if not exists(select from finance_invoices where id=i and issuer->>'business'='Fixture studio' and number is not null) then raise exception 'Issuer snapshot';end if;
 begin perform finance_draft(i,q,2,'Overwrite','Milestone',null,300,0,d);raise exception 'Issued overwrite';exception when others then if sqlerrm not like 'This invoice cannot%' then raise;end if;end;
 perform finance_draft(second,q,0,'Final','Milestone',null,13000,0,d);
 begin perform finance_decide(second,1,'Issued');raise exception 'Overbilled accepted scope';exception when others then if sqlerrm not like 'Milestones exceed%' then raise;end if;end;
 perform finance_draft(second,q,1,'Final','Milestone',null,12500,0,d);perform finance_decide(second,2,'Issued');
 perform finance_record(entry,i,'Payment',6000,d,'Private test reference');perform finance_record(entry,i,'Payment',6000,d,'Private test reference');
 perform finance_reconcile(entry);perform finance_record(gen_random_uuid(),i,'Refund',1250,d,'Refund reference');
 if (select paid_cents from finance_invoices where id=i)<>4750 then raise exception 'Partial payment or refund error';end if;
 begin perform finance_record(gen_random_uuid(),i,'Payment',6000,d,'Overpayment');raise exception 'Overpayment accepted';exception when others then if sqlerrm not like 'Amount exceeds%' then raise;end if;end;
 perform finance_record(gen_random_uuid(),i,'Payment',5250,d,'Settlement');
 perform finance_draft(gen_random_uuid(),q,0,'Monthly care','Monthly',date_trunc('month',d)::date,1000,0,d);
 select id into second from finance_invoices where title='Monthly care';perform finance_decide(second,1,'Issued');
 second:=gen_random_uuid();perform finance_draft(second,q,0,'Duplicate care','Monthly',date_trunc('month',d)::date,1000,0,d);
 begin perform finance_decide(second,1,'Issued');raise exception 'Duplicate monthly charge';exception when unique_violation then null;end;
 perform finance_decide(second,1,'Withdrawn');
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000002';
do $$begin
 if (select count(*) from finance_invoices)<>3 or exists(select from finance_movements) then raise exception 'Customer visibility';end if;
 begin update finance_invoices set paid_cents=0;raise exception 'Direct mutation';exception when insufficient_privilege then null;end;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000003';
do $$begin if exists(select from finance_invoices) or exists(select from finance_movements) then raise exception 'Cross-customer access';end if;end$$;
set local role anon;
do $$begin begin perform finance_reconcile(gen_random_uuid());raise exception 'Anonymous finance operation';exception when insufficient_privilege then null;end;end$$;
rollback;
