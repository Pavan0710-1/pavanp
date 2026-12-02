\set ON_ERROR_STOP on
begin;
\ir fixtures/connect.sql
create function pg_temp.connect_delivery_outage() returns trigger language plpgsql as $$
begin if new.source='Connect' then raise exception 'Disposable workflow outage';end if;return new;end$$;
create trigger connect_delivery_outage before insert on public.ops_tasks for each row execute function pg_temp.connect_delivery_outage();
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000001';
do $$
declare s uuid:='cccccccc-0050-0000-0000-000000000001'; p uuid:='dddddddd-0050-0000-0000-000000000001';
 c jsonb:='{"title":"Form","confirmation":"Received","theme":{"accent":"#345678","mode":"light","font":"system","button":"solid","spacing":"compact","layout":"wide","position":"center","radius":4,"border":1}}';
 f jsonb; id uuid;
begin
 f:=c||'{"fields":[{"id":"email","type":"email","label":"Email","required":true,"step":1},{"id":"extra","type":"text","label":"Extra","required":false,"step":2,"when":{"field":"email","equals":"extra@example.test"}}]}';
 id:=connect_save(s,p,'form',f,true,'configure',true,true);perform set_config('cx.form',id::text,true);
 perform set_config('cx.other',connect_save('cccccccc-0050-0000-0000-000000000002','dddddddd-0050-0000-0000-000000000002','form',f,true,'read',false,false)::text,true);
 begin perform connect_save(s,p,'form',jsonb_set(f,'{theme,accent}','"url(malformed)"'),true,'read',false,false);raise exception 'Invalid theme accepted';exception when invalid_parameter_value then null;end;
 begin perform connect_save(s,'dddddddd-0050-0000-0000-000000000002','form',f,true,'read',false,false);raise exception 'Cross-site binding';exception when no_data_found then null;end;
 id:=connect_save(s,p,'calculator',c||'{"items":[{"id":"area","label":"m²","cents":1999}],"minimum":100,"discount":10}',true,'read',false,true);
 perform set_config('cx.calc',id::text,true);
 id:=connect_save(s,p,'booking',c||'{"items":[{"id":"visit","label":"Visit","minutes":30}],"zone":"Australia/Sydney","limit":3,"closed":[],"staff":[{"id":"team","label":"Team","days":[1,2,3,4,5,6,7],"open":"09:00","close":"17:00"}]}',true,'operate',false,true);
 perform set_config('cx.booking',id::text,true);
end$$;
set local role anon;
do $$declare f uuid:=current_setting('cx.form')::uuid; b uuid:=current_setting('cx.booking')::uuid; q uuid:=current_setting('cx.calc')::uuid;
 data jsonb:='{"answers":{"email":"visitor@example.test"}}'; key uuid:=gen_random_uuid(); rec jsonb; when_at timestamptz;
begin
 begin perform count(*) from connect_records;raise exception 'Anon can read records';exception when insufficient_privilege then null;end;
 begin perform connect_open(f,2);raise exception 'Unsupported major';exception when raise_exception then if sqlerrm<>'Widget unavailable or incompatible' then raise;end if;end;
 if connect_open(f,1,'https://one.example')->>'kind'<>'form' then raise exception 'Load failed';end if;
 begin perform connect_submit(f,1,1,key,data,'bot');raise exception 'Honeypot failed';exception when invalid_parameter_value then null;end;
 begin perform connect_submit(f,1,1,key,'{"answers":{"email":"invalid"}}');raise exception 'Invalid email';exception when invalid_parameter_value then null;end;
 begin perform connect_submit(f,1,1,key,'{"answers":{"email":"visitor@example.test","extra":"hidden"}}');raise exception 'Hidden answer accepted';exception when invalid_parameter_value then null;end;
 rec:=connect_submit(f,1,1,key,data);
 if rec<>connect_submit(f,1,1,key,data) then raise exception 'Duplicate receipt';end if;
 perform connect_submit(current_setting('cx.other')::uuid,1,1,gen_random_uuid(),data);
 perform set_config('cx.record',rec->>'receipt',true);
 rec:=connect_submit(q,1,1,gen_random_uuid(),'{"name":"Visitor","email":"v@example.test","quantities":{"area":"2.345"}}');
 if (rec->>'amount_cents')::int<>4219 then raise exception 'Rounding %',rec;end if;
 begin perform connect_submit(q,1,1,gen_random_uuid(),'{"name":"Visitor","email":"v@example.test","quantities":{"area":-1}}');raise exception 'Negative quantity';exception when invalid_parameter_value then null;end;
 select slot into strict when_at from connect_slots(b,1,'visit','team',current_date+2) limit 1;
 data:=jsonb_build_object('name','Visitor','email','v@example.test','service','visit','worker','team','slot',when_at);
 rec:=connect_submit(b,1,1,key,data);perform set_config('cx.appointment',rec->>'receipt',true);
 begin perform connect_submit(b,1,1,gen_random_uuid(),data);raise exception 'Double booking';exception when invalid_parameter_value then null;end;
 if exists(select from connect_slots(b,1,'visit','team',current_date+2) where slot<when_at+interval '30 minutes') then raise exception 'Overlapping slot';end if;
end$$;
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000003';
do $$begin
 if (select count(*) from connect_records)<>1 or exists(select from connect_records where id=current_setting('cx.record')::uuid) then raise exception 'Cross-customer records';end if;
 begin perform connect_action(current_setting('cx.appointment')::uuid,'Cancelled');raise exception 'Cross-customer write';exception when insufficient_privilege then null;end;
 if exists(select from connect_notifications('dddddddd-0050-0000-0000-000000000001')) then raise exception 'Notification leak';end if;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000002';
do $$declare f uuid:=current_setting('cx.form')::uuid;b uuid:=current_setting('cx.booking')::uuid;cfg jsonb:=connect_open(f,1)->'settings';appt uuid:=current_setting('cx.appointment')::uuid;s timestamptz;
begin
 perform connect_action(appt,'Confirmed');
 select slot into s from connect_slots(b,1,'visit','team',current_date+3) limit 1;perform connect_action(appt,'Reschedule',s,'team');
 perform connect_action(appt,'Cancelled');
 if not exists(select from connect_slots(b,1,'visit','team',current_date+3) where slot=s) then raise exception 'Cancellation did not release slot';end if;
 perform connect_save(null,null,'form',cfg,true,'configure',true,true,f,1);
 begin perform connect_save(null,null,'form',cfg,true,'configure',true,true,f,1);raise exception 'Stale update';exception when invalid_parameter_value then null;end;
 begin perform connect_save(null,null,'form',cfg,false,'configure',true,true,f,2);raise exception 'Escalated publication rights';exception when insufficient_privilege then null;end;
 if (select count(*) from connect_notifications('dddddddd-0050-0000-0000-000000000001'))<>3 then raise exception 'Missing notifications';end if;
end$$;
reset role;
drop trigger connect_delivery_outage on public.ops_tasks;
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0050-0000-0000-000000000001';
do $$declare f uuid:=current_setting('cx.form')::uuid;ev bigint;begin
 select id into strict ev from connect_events where action='Follow-up task' and state='Failed';perform connect_retry(ev);perform connect_retry(ev);
 if (select count(*) from ops_tasks where source='Connect')<>1 then raise exception 'Duplicate or missing workflow';end if;
 if (connect_report(f)->>'total')::int<>1 then raise exception 'Incorrect report count';end if;
 for n in 2..60 loop perform connect_submit(f,1,2,gen_random_uuid(),'{"answers":{"email":"v@example.test"}}');end loop;
 begin perform connect_submit(f,1,2,gen_random_uuid(),'{"answers":{"email":"v@example.test"}}');raise exception 'Rate limit';exception when invalid_parameter_value then null;end;
 perform connect_remove(f,2);
 begin perform connect_open(f,1);raise exception 'Removed installation served';exception when raise_exception then if sqlerrm<>'Widget unavailable or incompatible' then raise;end if;end;
 if exists(select from crm_leads) then raise exception 'Business data entered sales CRM';end if;
end$$;
rollback;
