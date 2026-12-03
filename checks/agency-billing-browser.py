"""UI acceptance with in-memory authentication and REST fixtures. No real invoicing."""
import json
import sys
from datetime import date,timedelta
from urllib.parse import urlsplit
from uuid import uuid4
from playwright.sync_api import sync_playwright,expect

base=sys.argv[1].rstrip('/')
project,customer,accepted,owner,client=[str(uuid4()) for _ in range(5)]
due=(date.today()+timedelta(days=15)).isoformat()
rows=[];moves=[];quotes=[];events=[]
profile=dict(singleton=True,issuer='',abn='',gst='Unconfigured',instructions='',payment_url='',revision=0)
lead=str(uuid4());assessment={}
project_row=dict(source_lead=lead,id=project,customer_id=customer,title='Fixture design project',business='Fixture business',stage='Design',progress=0)

def service(route):
    req=route.request
    name=urlsplit(req.url).path.split('/')[-1]
    data=req.post_data_json if req.method=='POST' else {}
    staff=req.headers.get('authorization')=='Bearer fixture-owner'
    result=[]
    if name=='studio_is_admin':result=staff
    elif name=='crm_customers':result=[dict(id=customer,business='Fixture business',name='Fixture recipient',account_id=client)]
    elif name=='crm_leads':result=[dict(id=lead,customer_id=customer,title='Fixture referral',stage_id=lead,created_at='2026-12-03T00:00:00Z',crm_customers=dict(name='Fixture customer',business='Fixture business'))]
    elif name=='crm_stages':result=[dict(id=lead,name='New',intake=True)]
    elif name=='agency_assessments':result=[assessment] if staff and assessment else []
    elif name=='agency_assess':
        assert staff and data['lead']==lead
        assessment.update(data['fields'],revision=1);result=1
    elif name=='infrastructure_records' and 'kind=eq.Article' in req.url:
        result=[dict(title='Standard maintenance',notes='Maintenance agreed separately.')]
    elif name=='client_projects':result=[project_row]
    elif name=='finance_profile':result=[profile]
    elif name=='finance_invoices':result=[r for r in rows if staff or r['state']=='Issued']
    elif name=='ops_quotes':result=[q for q in quotes if staff or q['state']!='Draft']
    elif name=='finance_movements':result=moves if staff else []
    elif name=='studio_live':result=[dict(revision=3,sales=dict(pricing=dict(enabled=True,base={'Fixture design':125.50})))]
    elif name=='finance_settings':
        assert staff
        profile.update(issuer=data['business'],abn=data['identifier'],gst=data['registration'],instructions=data['payment_note'],payment_url=data['provider_link'],revision=1)
        result=1
    elif name=='agency_proposal_draft':
        assert staff and data['sections']['Objectives']=='Simpler enquiries'
        assert data['lines'][0]['cents']==12550
        assert data['sections']['Manual observations']=='Small enquiry button'
        assert data['sections']['Maintenance options']=='Maintenance agreed separately.'
        assert 'Private sales reason' not in str(data)
        quotes.append(dict(id=accepted,version=1,project_id=project,state='Draft',proposal=data['sections'],scope=data['scope_text'],terms=data['terms_text'],valid_until=due,items=data['lines'],once_cents=12550,monthly_cents=0,discount_cents=0))
        result=accepted
    elif name=='ops_quote_action':
        assert (staff and data['decision']=='Shared') or (not staff and data['decision']=='Accepted')
        quotes[0]['state']=data['decision'];result=data['decision']
    elif name=='finance_draft':
        assert staff and data['quotation']==accepted
        rows.append(dict(id=data['receipt'],quote_id=accepted,project_id=project,customer_id=customer,title=data['description'],state='Draft',total_cents=data['amount'],gst_cents=data['tax'],paid_cents=0,cycle=data['billing'],revision=1,due_on=data['due_date']))
        result=data['receipt']
    elif name=='finance_decide':
        assert staff
        rows[0].update(state=data['decision'],number=1,revision=2,issued_on=date.today().isoformat(),issuer=dict(business=profile['issuer'],abn='',instructions=profile['instructions']),bill_to='Fixture business')
    elif name=='finance_record':
        assert staff
        moves.append(dict(id=data['entry'],invoice_id=data['receipt'],kind=data['action'],amount_cents=data['cents'],occurred_on=data['event_date'],evidence=data['reference']))
        rows[0]['paid_cents']+=data['cents']*(1 if data['action']=='Payment' else -1);result=data['entry']
    elif name=='finance_reconcile':
        assert staff
        moves[0]['reconciled_at']='2026-12-03'
    elif name=='care_heartbeat':result=None
    route.fulfill(json=result)

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    def session(w,staff):
        c=b.new_context(ignore_https_errors=True,viewport=dict(width=w,height=860),reduced_motion='reduce')
        c.route('**/*.supabase.co/**',service)
        payload=dict(id=owner if staff else client,exp=9999999999999,access='fixture-owner' if staff else 'fixture-client')
        c.add_init_script('sessionStorage.setItem("pp-session",'+json.dumps(json.dumps(payload))+');')
        page=c.new_page();page.on('dialog',lambda d:d.accept());page.on('pageerror',lambda e:events.append(str(e)));page.set_default_timeout(8500)
        return page
    p=session(1360,True);phone=session(390,False)
    p.goto(base+'/studio-admin/?setup');expect(p.get_by_text('Issuer setup incomplete')).to_be_visible()
    p.get_by_role('link',name='Invoices',exact=True).click()
    p.get_by_label('Business or trading name').fill('Fixture issuer')
    p.get_by_label('GST registration').select_option('Unregistered')
    p.get_by_label('Customer payment instructions').fill('Use invoice number as reference')
    p.get_by_role('button',name='Save issuer settings').click()
    expect(p.get_by_role('status')).to_contain_text('Issuer settings saved')
    workspace=base+'/studio-admin/client-space.html?customer='+customer+'&project='+project
    p.goto(base+'/studio-admin/?crm&section=pipeline')
    p.get_by_text('Fixture referral',exact=True).click()
    p.get_by_text('Website opportunity assessment',exact=True).click()
    p.get_by_label('Customer-facing website observations').fill('Small enquiry button')
    p.get_by_label('Recommended improvements').fill('Simpler contact path')
    p.get_by_label('Private reason for closing').fill('Private sales reason')
    p.get_by_role('button',name='Save assessment').click()
    with p.expect_download() as report:p.get_by_role('button',name='Download printable assessment').click()
    with open(report.value.path()) as f:document=f.read()
    assert 'Simpler contact path' in document and 'Private sales reason' not in document
    p.goto(workspace+'&section=quotations')
    p.get_by_role('button',name='Use saved opportunity assessment').click()
    expect(p.get_by_label('Recommended solution')).to_have_value('Simpler contact path')
    p.get_by_text('Reuse a proposal section',exact=True).click()
    p.get_by_label('Add to proposal section').select_option('Maintenance options')
    p.get_by_role('button',name='Append to draft section').click()
    p.get_by_label('Objectives',exact=True).fill('Simpler enquiries')
    p.get_by_label('Scope, milestones, revisions and schedule').fill('Design milestone')
    p.get_by_label('Valid until').fill(due)
    p.get_by_text('Use published planner pricing',exact=True).click()
    p.get_by_role('button',name='Add published rate').click()
    p.get_by_role('button',name='Save new draft revision').click()
    p.get_by_role('button',name='Share with customer').click()
    expect(p.get_by_role('heading',name='Quotation v1 · Shared')).to_be_visible()
    phone.goto(base+'/client-space/?section=quotations')
    expect(phone.get_by_text('Simpler enquiries',exact=True)).to_be_visible()
    phone.get_by_role('button',name='Accept quotation').click()
    expect(phone.get_by_role('link',name='Continue project onboarding')).to_be_visible()
    p.goto(workspace+'&section=invoices')
    p.get_by_text('New invoice from accepted quotation v1').click()
    p.get_by_label('Description',exact=True).fill('Design deposit')
    p.get_by_label('Total including any GST (AUD)').fill('75.50')
    p.get_by_label('Due date',exact=True).fill(due)
    p.get_by_role('button',name='Save invoice draft').click()
    p.get_by_role('button',name='Issue to customer').click()
    for kind,amount in [('Payment','50.00'),('Refund','5.00')]:
        p.get_by_text('Private payment records · Invoice 00001').click()
        p.get_by_label('Entry type').select_option(kind);p.get_by_label('Amount (AUD)',exact=True).fill(amount)
        p.get_by_label('Private evidence reference').fill('Internal reference');p.get_by_role('button',name='Record manual entry').click()
        expect(p.get_by_text('Balance '+('$25.50' if kind=='Payment' else '$30.50'))).to_be_visible()
    p.get_by_text('Private payment records · Invoice 00001').click()
    p.get_by_role('button',name='Mark reconciled').first.click()
    phone.goto(base+'/client-space/?section=invoices')
    expect(phone.get_by_role('heading',name='Invoice 00001')).to_be_visible()
    expect(phone.get_by_text('Balance $30.50')).to_be_visible()
    expect(phone.get_by_text('Internal reference')).to_have_count(0)
    phone.evaluate('() => {window.print=()=>window.fixturePrint=document.querySelector(".printing h2").textContent}')
    phone.get_by_role('button',name='Print invoice / save PDF').click()
    assert phone.evaluate('window.fixturePrint')=='Invoice 00001'
    assert phone.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.set_viewport_size(dict(width=390,height=844));p.goto(base+'/studio-admin/?finance')
    expect(p.get_by_text('Net recorded receipts',exact=True)).to_be_visible()
    with p.expect_download() as dl:p.get_by_role('button',name='Export monthly records').click()
    with open(dl.value.path()) as f:export=json.load(f)
    assert len(export['manualEntries'])==2 and len(export['issued'])==1
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not events,events
    print('PASS setup → CRM assessment → template and published price → shared proposal → acceptance → invoice → payment and refund → customer print → monthly export (desktop and phone service fixtures)')
