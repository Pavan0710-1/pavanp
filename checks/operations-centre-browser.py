"""Playwright journey on real Studio pages with intercepted Supabase and GitHub service fixtures."""
import json
import re
import sys
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

base=sys.argv[1].rstrip('/')
site='cccccccc-0050-0000-0000-000000000001'
project='dddddddd-0050-0000-0000-000000000001'
records=[]
versions=[]
errors=[]
today=date.today().isoformat()
sources=dict(
    studio_websites=[dict(id=site,name='Fixture studio',domain='https://example.test',hosting='Fixture host',repository='https://github.com/fixture/studio',adapter='registered')],
    infrastructure_records=records,infrastructure_versions=versions,
    client_projects=[dict(id=project,customer_id=project,website_id=site,title='Fixture project')],
    client_entries=[dict(id=project,project_id=project,title='Customer request',kind='Support')],
    studio_website_tasks=[dict(id=project,site_id=site,title='Recovered homepage',done=True,resolution='Verified response after restore')],
    care_overview=[dict(site_id=site,name='Fixture studio',outage=False)]
)
fail_next=False
def service(route):
    global fail_next
    name=urlsplit(route.request.url).path.split('/')[-1]
    if name=='studio_is_admin':
        result=route.request.headers.get('authorization')=='Bearer admin-fixture'
    elif name=='infrastructure_save':
        if fail_next:
            fail_next=False
            route.fulfill(status=503,json={'message':'Retry after connection returns'})
            return
        payload=route.request.post_data_json
        row=dict(payload['document'],id=payload['record_id'],revision=payload['expected']+1,updated_at=today+'T12:00:00Z')
        records[:]=[r for r in records if r['id']!=row['id']]+[row]
        versions.append(dict(revision=row['revision'],snapshot=row,changed_at=today))
        result=row['revision']
    else:
        result=sources.get(name,[])
    route.fulfill(json=result)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    def visit(role,width):
        ctx=browser.new_context(ignore_https_errors=True,viewport=dict(width=width,height=844),reduced_motion='reduce')
        ctx.route('**/*.supabase.co/**',service)
        ctx.route('https://api.github.com/repos/fixture/studio/deployments**',lambda r:r.fulfill(json=
            [dict(state='success',created_at=today)] if 'statuses' in r.request.url else [dict(environment='production',id=42,sha='123456789')]))
        ctx.add_init_script('sessionStorage.setItem("pp-session",'+json.dumps(json.dumps(dict(id=project,access=role+'-fixture',exp=9999999999999)))+');')
        p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.set_default_timeout(10000)
        p.goto(base+'/studio-admin/?operations&site='+site);return p
    p=visit('admin',1340)
    def nav(label):
        p.get_by_role('navigation',name='Operations sections').get_by_role('button',name=label,exact=True).click()
    def start(kind,title):
        p.get_by_role('button',name='New '+kind,exact=True).click()
        d=p.get_by_role('dialog');d.get_by_label('Name',exact=True).fill(title);return d
    def save(d):
        d.get_by_role('button',name='Save record').click();expect(d).to_have_count(0)
    nav('Domains & hosting')
    d=start('domain','Domain renewal');d.get_by_label('Registrar',exact=True).fill('Example registrar')
    d.get_by_label('Renewal, review or due date').fill(today);save(d)
    d=start('hosting','Shared hosting');d.get_by_label('Hosting plan').fill('Basic');save(d)
    nav('Integrations');p.get_by_role('button',name='Check GitHub deployments').click()
    expect(p.locator('output')).to_contain_text('12345678')
    d=start('integration','Repository connection');d.get_by_label('Recorded status').select_option('Manually checked');save(d)
    nav('Resources & expenses');d=start('expense','Monthly infrastructure');d.get_by_label('Amount (AUD)').fill('12.35');d.get_by_label('Frequency').select_option('Monthly')
    fail_next=True
    d.get_by_role('button',name='Save record').click();expect(d.get_by_role('alert')).to_have_text('Retry after connection returns')
    expect(d.get_by_label('Amount (AUD)')).to_have_value('12.35');save(d)
    expect(p.get_by_role('meter',name='Domain share of recorded spending')).to_have_attribute('value','1235')
    expect(p.get_by_text('$148.20',exact=True)).to_be_visible()
    d=start('budget','Infra budget');d.get_by_label('Monthly budget (AUD)').fill('10');save(d)
    expect(p.get_by_text('Over budget',exact=False)).to_be_visible()
    d=start('resource','Build minutes');d.get_by_label('Usage',exact=True).fill('92');d.get_by_label('Allowance').fill('100');d.get_by_label('Unit',exact=True).fill('minutes');save(d)
    nav('Releases & changes');d=start('change','Homepage update');d.get_by_label('Version or commit').fill('fixture revision');save(d)
    nav('Support & incidents');expect(p.get_by_role('link',name='Customer request')).to_have_attribute('href',re.compile('section=support'))
    p.get_by_role('button',name='Draft troubleshooting article').click()
    d=p.get_by_role('dialog');expect(d.get_by_label('Article (Markdown)')).to_have_value('Verified response after restore')
    d.get_by_label('Tags (comma separated)').fill('hosting');d.get_by_label('Favourite',exact=True).select_option('Yes');save(d)
    nav('Knowledge');p.get_by_text('Recovered homepage',exact=True).click();p.get_by_role('button',name='Version history').click()
    with p.expect_download() as dl:p.get_by_role('button',name='Download Markdown').click()
    assert 'Verified response' in Path(dl.value.path()).read_text()
    p.get_by_role('button',name='Edit record').click();d=p.get_by_role('dialog');d.get_by_label('Article (Markdown)').fill('## Recovery\n- Check response');d.get_by_text('Preview Markdown').click();expect(d.get_by_role('heading',name='Recovery',exact=True)).to_be_visible();save(d)
    nav('Overview');expect(p.get_by_text('Recorded usage at warning threshold')).to_be_visible()
    p.get_by_label('Schedule view').select_option('Today');expect(p.get_by_text('Domain renewal',exact=True)).to_be_visible()
    p.get_by_label('Schedule view').select_option('Calendar')
    p.get_by_role('button',name=today+' · 1 scheduled').click()
    assert p.evaluate("document.activeElement.tagName==='H3'")
    for width in (390,844,1360):
        p.set_viewport_size(dict(width=width,height=390 if width==844 else 844))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    phone=visit('admin',390);phone.get_by_role('button',name='Knowledge',exact=True).click()
    phone.get_by_role('button',name='New article').click();d=phone.get_by_role('dialog')
    assert d.evaluate('(el)=>el.scrollWidth<=el.clientWidth')
    d.get_by_role('button',name='Cancel').click();expect(d).to_have_count(0)
    customer=visit('customer',390);expect(customer.get_by_role('status')).to_contain_text('Administrator access required')
    expect(customer.get_by_role('button',name='Knowledge',exact=True)).to_have_count(0)
    assert not errors,errors
    print('PASS Operations admin workflows, retry, scoped records, expenses, calendar, Markdown, mobile and restricted customer entry (service fixtures)')
