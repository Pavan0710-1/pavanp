begin;

create table public.finance_profile (
 singleton boolean primary key default true check(singleton),
 issuer text not null default '' check(length(issuer)<=200),
 abn text not null default '' check(abn='' or abn ~ '^[0-9]{11}$'),
 gst text not null default 'Unconfigured' check(gst in ('Unconfigured','Registered','Unregistered')),
 payment_url text not null default '' check(payment_url='' or (length(payment_url)<=1000 and payment_url ~ '^https://[a-zA-Z0-9.-]+(/[^[:space:]]*)?$')),
 instructions text not null default '' check(length(instructions)<=2000),
 revision integer not null default 0
);
insert into public.finance_profile(singleton) values(true);
create table public.finance_invoices (
 id uuid primary key, quote_id uuid not null references public.ops_quotes,
 project_id uuid not null references public.client_projects, customer_id uuid not null references public.crm_customers,
 title text not null check(length(trim(title)) between 1 and 200),
 cycle text not null check(cycle in ('Milestone','Monthly')), service_month date,
 total_cents bigint not null check(total_cents between 1 and 99999999999999),
 gst_cents bigint not null check(gst_cents between 0 and total_cents),
 paid_cents bigint not null default 0 check(paid_cents between 0 and total_cents),
 due_on date not null, state text not null default 'Draft' check(state in ('Draft','Issued','Withdrawn')),
 revision integer not null default 1, number bigint unique, issued_on date,
 issuer jsonb, bill_to text, created_at timestamptz not null default now(),
 check((cycle='Monthly')=(service_month is not null)),
 check(service_month is null or extract(day from service_month)=1)
);
create sequence public.finance_invoice_number;
create index finance_project on public.finance_invoices(project_id,created_at desc);
create index finance_quote on public.finance_invoices(quote_id);
create unique index finance_month on public.finance_invoices(quote_id,service_month) where state='Issued' and cycle='Monthly';
create table public.finance_movements (
 id uuid primary key, invoice_id uuid not null references public.finance_invoices,
 kind text not null check(kind in ('Payment','Refund')),
 amount_cents bigint not null check(amount_cents between 1 and 99999999999999),
 occurred_on date not null, evidence text not null check(length(trim(evidence)) between 1 and 400),
 recorded_by uuid not null references auth.users, recorded_at timestamptz not null default now(),
 reconciled_at timestamptz, reconciled_by uuid references auth.users
);
create index finance_invoice_movements on public.finance_movements(invoice_id,occurred_on);
alter table public.finance_profile enable row level security;
alter table public.finance_invoices enable row level security;
alter table public.finance_movements enable row level security;
revoke all on public.finance_profile,public.finance_invoices,public.finance_movements from public,anon,authenticated;
revoke all on sequence public.finance_invoice_number from public,anon,authenticated;
grant select on public.finance_profile,public.finance_invoices,public.finance_movements to authenticated;
create policy finance_profile_staff on public.finance_profile for select to authenticated using((select public.studio_is_admin()));
create policy finance_ledger_staff on public.finance_movements for select to authenticated using((select public.studio_is_admin()));
create policy finance_invoice_reader on public.finance_invoices for select to authenticated using(
 (select public.studio_is_admin()) or (state='Issued' and public.client_allowed(project_id)
 and exists(select from public.client_projects p where p.id=finance_invoices.project_id and p.customer_id=finance_invoices.customer_id))
);
create function public.finance_settings(expected integer,business text,identifier text,registration text,payment_note text,provider_link text) returns integer
language plpgsql security definer set search_path='' as $$
declare next_revision integer;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 if nullif(trim(business),'') is null then raise exception 'Enter the invoice issuer name';end if;
 update public.finance_profile set issuer=trim(business),abn=trim(identifier),gst=registration,instructions=trim(payment_note),payment_url=trim(provider_link),revision=revision+1
 where singleton and revision=expected returning revision into next_revision;
 if not found then raise exception 'Issuer settings changed. Reload before saving.';end if;
 return next_revision;
end$$;

create function public.finance_draft(receipt uuid,quotation uuid,expected integer,description text,billing text,period date,amount bigint,tax bigint,due_date date) returns uuid
language plpgsql security definer set search_path='' as $$
declare q public.ops_quotes; prior public.finance_invoices; customer uuid;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended(receipt::text,0));
 select * into strict q from public.ops_quotes where id=quotation and state='Accepted' for update;
 select customer_id into strict customer from public.client_projects where id=q.project_id;
 select * into prior from public.finance_invoices where id=receipt for update;
 if found and (prior.quote_id<>q.id or prior.customer_id<>customer or prior.state<>'Draft') then raise exception 'This invoice cannot be edited';end if;
 if amount>(case billing when 'Monthly' then q.monthly_cents else q.once_cents end) then raise exception 'Amount exceeds the accepted quotation';end if;
 if prior.revision=expected+1 and row(prior.title,prior.cycle,prior.service_month,prior.total_cents,prior.gst_cents,prior.due_on)
 is not distinct from row(trim(description),billing,period,amount,tax,due_date) then return receipt;end if;
 if coalesce(prior.revision,0) is distinct from expected then raise exception 'Invoice changed. Reload its current revision.';end if;
 insert into public.finance_invoices(id,quote_id,project_id,customer_id,title,cycle,service_month,total_cents,gst_cents,due_on)
 values(receipt,q.id,q.project_id,customer,trim(description),billing,period,amount,tax,due_date)
 on conflict(id) do update set title=excluded.title,cycle=excluded.cycle,service_month=excluded.service_month,total_cents=excluded.total_cents,
 gst_cents=excluded.gst_cents,due_on=excluded.due_on,revision=finance_invoices.revision+1;
 return receipt;
end$$;
create function public.finance_decide(receipt uuid,expected integer,decision text) returns void
language plpgsql security definer set search_path='' as $$
declare q public.ops_quotes; inv public.finance_invoices; profile public.finance_profile; recipient text; local_day date:=(now() at time zone 'Australia/Sydney')::date;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 select a.* into strict q from public.ops_quotes a join public.finance_invoices i on i.quote_id=a.id where i.id=receipt for update of a;
 select * into strict inv from public.finance_invoices where id=receipt for update;
 if inv.state=decision and inv.revision=expected+1 then return;end if;
 if inv.state<>'Draft' or inv.revision is distinct from expected then raise exception 'Review the latest draft before continuing';end if;
 if decision='Withdrawn' then update public.finance_invoices set state=decision,revision=revision+1 where id=receipt;return;end if;
 if decision is distinct from 'Issued' then raise exception 'Unsupported invoice decision';end if;
 select * into strict profile from public.finance_profile where singleton for share;
 if profile.issuer='' or profile.gst='Unconfigured' or (profile.gst='Unregistered' and inv.gst_cents<>0) or (profile.gst='Registered' and profile.abn='') then raise exception 'Review issuer, ABN and GST settings before issuing';end if;
 if inv.due_on<local_day then raise exception 'Choose a current or future due date before issuing';end if;
 select coalesce(nullif(c.business,''),c.name) into strict recipient from public.client_projects p join public.crm_customers c on c.id=p.customer_id
 where p.id=inv.project_id and c.id=inv.customer_id and not c.archived for share of p,c;
 if inv.cycle='Milestone' and inv.total_cents+(select coalesce(sum(total_cents),0) from public.finance_invoices where quote_id=q.id and state='Issued' and cycle='Milestone')>q.once_cents then raise exception 'Milestones exceed the accepted discounted one-off amount';end if;
 if inv.cycle='Monthly' and exists(select from public.finance_invoices where quote_id=q.id and service_month=inv.service_month and state='Issued') then
 raise exception 'An invoice has already been issued for this quotation and service month' using errcode='23505';end if;
 update public.finance_invoices set state=decision,revision=revision+1,number=nextval('public.finance_invoice_number'),issued_on=local_day,
 issuer=jsonb_build_object('business',profile.issuer,'abn',profile.abn,'gst',profile.gst,'instructions',profile.instructions,'payment_url',profile.payment_url),bill_to=recipient where id=receipt;
 perform public.client_post(inv.project_id,'Update','Invoice available',inv.title||' · Review under Invoices.');
end$$;

create function public.finance_record(entry uuid,receipt uuid,action text,cents bigint,event_date date,reference text) returns uuid
language plpgsql security definer set search_path='' as $$
declare inv public.finance_invoices; prior public.finance_movements; net bigint;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 select * into strict inv from public.finance_invoices where id=receipt and state='Issued' for update;
 select * into prior from public.finance_movements where id=entry;
 if found then
 if row(prior.invoice_id,prior.kind,prior.amount_cents,prior.occurred_on,prior.evidence) is distinct from row(receipt,action,cents,event_date,trim(reference))
 then raise exception 'This transaction reference has already been used';end if;
 return entry;
 end if;
 if event_date<inv.issued_on or event_date>(now() at time zone 'Australia/Sydney')::date then raise exception 'Use a date between issue and today';end if;
 net:=inv.paid_cents+case action when 'Refund' then -cents else cents end;
 if net<0 or net>inv.total_cents then raise exception 'Amount exceeds the remaining balance or recorded payments';end if;
 insert into public.finance_movements(id,invoice_id,kind,amount_cents,occurred_on,evidence,recorded_by)
 values(entry,receipt,action,cents,event_date,trim(reference),auth.uid());
 update public.finance_invoices set paid_cents=net where id=receipt;
 return entry;
end$$;
create function public.finance_reconcile(entry uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 update public.finance_movements set reconciled_at=coalesce(reconciled_at,now()),reconciled_by=coalesce(reconciled_by,auth.uid()) where id=entry;
 if not found then raise exception 'Unknown payment record';end if;
end$$;
revoke all on function public.finance_settings(integer,text,text,text,text,text),public.finance_draft(uuid,uuid,integer,text,text,date,bigint,bigint,date),public.finance_decide(uuid,integer,text),public.finance_record(uuid,uuid,text,bigint,date,text),public.finance_reconcile(uuid) from public,anon,authenticated;
grant execute on function public.finance_settings(integer,text,text,text,text,text),public.finance_draft(uuid,uuid,integer,text,text,date,bigint,bigint,date),public.finance_decide(uuid,integer,text),public.finance_record(uuid,uuid,text,bigint,date,text),public.finance_reconcile(uuid) to authenticated;
commit;
