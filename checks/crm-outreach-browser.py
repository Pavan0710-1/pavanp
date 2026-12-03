"""Exercise Today to CRM and private draft review with isolated REST fixtures."""
import sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

base=sys.argv[1].rstrip('/')
customer='aaaaaaaa-0000-4000-8000-000000000001'
notes=[]
reads=[]
def backend(route):
    req=route.request
    table=urlsplit(req.url).path.split('/')[-1]
    reads.append(table)
    if table=='studio_is_admin': result=req.headers.get('authorization')=='Bearer owner'
    elif table=='crm_customers': result=[dict(id=customer,name='Fixture owner',business='Fixture business')]
    elif table=='crm_reminders': result=[dict(id=customer,title='Review website',due_on='2020-01-01',customer_id=customer)]
    elif table=='crm_activity' and req.method=='POST':
        data=req.post_data_json
        assert data['customer_id']==customer and data['kind']=='Note'
        notes.append(dict(data,id=customer,created_at='2026-01-01T00:00:00Z'))
        result=[notes[-1]]
    elif table=='crm_activity':result=list(reversed(notes))
    else:result=[]
    route.fulfill(json=result)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in [1360,390]:
        notes.clear()
        p=b.new_page(viewport={'width':width,'height':844},ignore_https_errors=True)
        p.route('**/*.supabase.co/**',backend)
        p.add_init_script('sessionStorage.setItem("pp-session",JSON.stringify({access:"owner",exp:9999999999999}))')
        p.goto(base+'/studio-admin/?today')
        p.get_by_label('Due dates').select_option('Due or overdue')
        p.get_by_role('link',name='Review website',exact=True).click()
        p.get_by_text('Prepare outreach draft',exact=True).click()
        p.get_by_label('Observed website improvement').fill('Make the enquiry form easier to find.')
        p.get_by_label('Portfolio example').select_option('verdant')
        p.get_by_role('button',name='Prepare message').click()
        draft=p.get_by_label('Editable outreach message')
        assert 'Fixture business' in draft.input_value() and '#/work/verdant' in draft.input_value()
        draft.fill('Reviewed fixture message.')
        p.get_by_role('button',name='Save private draft').click()
        expect(p.get_by_text('Draft saved to customer activity.')).to_be_visible()
        p.reload();p.get_by_text('Prepare outreach draft',exact=True).click()
        expect(p.get_by_label('Editable outreach message')).to_have_value('Reviewed fixture message.')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.close()
    assert 'studio_draft' not in reads and 'studio_versions' not in reads
    print('PASS desktop and phone reminder → CRM → draft → save and reopen without CMS reads')
