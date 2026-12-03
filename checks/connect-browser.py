"""Connect browser and concurrency checks against a disposable loopback PostgREST instance."""
import base64
import concurrent.futures
import datetime
import hashlib
import hmac
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

base, api, signing_file = sys.argv[1:]
assert all(urlsplit(url).hostname in ('localhost', '127.0.0.1') for url in (base, api))
site = 'cccccccc-0050-0000-0000-000000000001'
project = 'dddddddd-0050-0000-0000-000000000001'
run = uuid.uuid4().hex[:8]
def encoded(value):
    return base64.urlsafe_b64encode(value).rstrip(b'=').decode()

def session(number):
    account = 'aaaaaaaa-0050-0000-0000-00000000000' + str(number)
    head = encoded(b'{"alg":"HS256","typ":"JWT"}')
    body = encoded(json.dumps(dict(role='authenticated', sub=account, exp=int(time.time())+3600)).encode())
    key = Path(signing_file).read_bytes().strip()
    sig = encoded(hmac.new(key, (head+'.'+body).encode(), hashlib.sha256).digest())
    return dict(id=account, access=head+'.'+body+'.'+sig, exp=int(time.time()*1000)+3600000)

def query(path, payload=None, user=None):
    headers={'Content-Type':'application/json'}
    if user: headers['Authorization']='Bearer '+session(user)['access']
    req=urllib.request.Request(api+'/'+path, data=None if payload is None else json.dumps(payload).encode(), headers=headers)
    with urllib.request.urlopen(req, timeout=10) as res: return json.load(res)

def public_race(install,slot):
    try:
        return query('rpc/connect_submit',dict(target=install,v=1,expected=1,request_id=str(uuid.uuid4()),
            data=dict(name='Customer',email='sample@example.test',service='consult',worker='team',slot=slot)))
    except urllib.error.HTTPError as e:
        assert e.code==400 and 'unavailable' in e.read().decode()
        return None

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
    errors=[]
    def page(user=None,width=1280):
        ctx=browser.new_context(viewport=dict(width=width,height=860), reduced_motion='reduce')
        def forward(route):
            # Route only the project's Supabase REST path to the real local database.
            req=route.request
            route.fulfill(response=route.fetch(url=api+'/'+req.url.split('/rest/v1/')[1]))
        ctx.route('**.supabase.co/rest/v1/**',forward)
        if user:
            ctx.add_init_script('if(top===self)sessionStorage.setItem("pp-session",'+json.dumps(json.dumps(session(user)))+');')
        tab=ctx.new_page();tab.set_default_timeout(10000);tab.on('pageerror',lambda e: errors.append(str(e)))
        return tab

    admin=page(1)
    admin.goto(base+'/studio-admin/?extensions&site='+site)
    expect(admin.get_by_role('heading',name='Extension library')).to_be_visible()
    kinds=[('form','Forms & enquiries'),('booking','Appointment bookings'),('calculator','Quotation calculators')]
    ids={}
    for kind,title in kinds:
        admin.get_by_label('Project for new installations and proposals').select_option(project)
        admin.get_by_role('button',name='Configure '+title,exact=True).click()
        admin.get_by_label('Business or widget title').fill(run+' '+kind)
        admin.get_by_label('Brand colour').fill('#5a2480')
        admin.get_by_label('Preview size').select_option('Mobile')
        assert admin.locator('.cx-preview').bounding_box()['width']<=361
        admin.get_by_label('Enabled for public embeds').check()
        admin.get_by_label('Client access').select_option('configure')
        if kind=='form':
            admin.get_by_label('Create a project follow-up task').check()
            admin.get_by_role('button',name='Add question').click()
            field=admin.get_by_role('group',name='Question 4',exact=True)
            field.get_by_label('Label',exact=True).fill('Attach notes')
            field.get_by_label('Answer type').select_option('file')
            field.get_by_label('Step',exact=True).fill('2')
        if kind=='calculator':
            admin.get_by_label('AUD cents per unit').first.fill('1999')
        admin.get_by_role('button',name='Save configuration',exact=True).click()
        expect(admin.get_by_text(run+' '+kind+' · Enabled · v1',exact=True)).to_be_visible()
        ids[kind]=next(row['id'] for row in query('connect_installations?select=id,settings',user=1) if row['settings']['title']==run+' '+kind)

    # Save a brand preset and use the existing quotation lifecycle for a package.
    admin.get_by_role('button',name='Configure Forms & enquiries',exact=True).click()
    admin.get_by_label('Reusable preset name').fill('Preset '+run)
    admin.get_by_role('button',name='Save preset',exact=True).click()
    expect(admin.get_by_role('button',name='Save preset',exact=True)).to_have_count(0)
    admin.get_by_role('button',name='Configure Forms & enquiries',exact=True).click()
    admin.get_by_label('Template or saved preset').select_option(label='Preset '+run)
    admin.get_by_label('Project for new installations and proposals').select_option(project)
    admin.get_by_text('Service packages and proposals',exact=True).click()
    admin.get_by_label('Package name').fill('Package '+run)
    admin.get_by_role('checkbox',name='Appointment bookings').check()
    admin.get_by_label('Installation (AUD cents)').nth(1).fill('10000')
    admin.get_by_label('Monthly (AUD cents)').nth(1).fill('2500')
    admin.get_by_role('button',name='Save service package').click()
    admin.get_by_text('Service packages and proposals',exact=True).click()
    admin.get_by_text('Package '+run,exact=True).click()
    admin.get_by_label('Project for new installations and proposals').select_option(project)
    pack=admin.locator('details').filter(has=admin.get_by_text('Package '+run,exact=True)).last
    pack.get_by_label('Proposal valid until').fill((datetime.date.today()+datetime.timedelta(days=10)).isoformat())
    pack.get_by_role('button',name='Create project quotation draft').click()
    expect(admin.get_by_text('Draft created.',exact=False)).to_be_visible()
    quote=query('ops_quotes?project_id=eq.'+project+'&order=version.desc&limit=1',user=1)[0]
    assert (quote['once_cents'],quote['monthly_cents'],quote['state'])==(10000,2500,'Draft')

    guest=page(width=375);guest.goto(base+'/connect/')
    guest.get_by_text('Test a configured installation').click()
    guest.get_by_label('Installation ID').fill(ids['form'])
    guest.get_by_role('button',name='Load live widget').click()
    frame=guest.frame_locator('#example iframe')
    expect(frame.get_by_role('heading',name=run+' form')).to_be_visible()
    frame.get_by_label('Your name').fill('Customer One')
    frame.get_by_label('Email').fill('customer@example.test')
    frame.get_by_label('How can we help?').fill('<b>Literal visitor text</b>')
    frame.get_by_role('button',name='Continue').click()
    frame.get_by_label('Attach notes').set_input_files(dict(name='notes.txt',mimeType='text/plain',buffer=b'Customer instructions'))
    frame.get_by_role('button',name='Submit').click()
    expect(frame.get_by_text('Thank you. Your request has been received.')).to_be_visible()

    guest.goto(base+'/connect/widget.html?v=1&id='+ids['calculator'])
    guest.get_by_label('Call-out').fill('2.345')
    expect(guest.locator('output')).to_contain_text('46.88')
    guest.get_by_label('Name',exact=True).fill('Customer One');guest.get_by_label('Email').fill('client@example.test')
    guest.get_by_role('button',name='Send estimate enquiry').click()
    expect(guest.get_by_text(re.compile(r'Reference .*46.88'))).to_be_visible()
    assert guest.evaluate('document.documentElement.scrollWidth<=innerWidth')

    day=datetime.date.today()+datetime.timedelta(days=6)
    while day.weekday()>=5:day+=datetime.timedelta(days=1)
    guest.goto(base+'/connect/widget.html?v=1&id='+ids['booking'])
    guest.get_by_label('Date ·').fill(day.isoformat())
    expect(guest.get_by_label('Available time').locator('option').first).to_be_attached()
    guest.get_by_label('Name',exact=True).fill('Appointment guest');guest.get_by_label('Email').fill('client@example.test')
    guest.get_by_role('button',name='Request appointment').click();expect(guest.get_by_text(re.compile('Reference '))).to_be_visible()
    slots=query('rpc/connect_slots',dict(target=ids['booking'],v=1,service='consult',worker='team',day=day.isoformat()))
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        outcomes=list(pool.map(lambda _:public_race(ids['booking'],slots[0]['slot']),range(2)))
    assert sum(bool(x) for x in outcomes)==1

    client=page(2,390);client.goto(base+'/client-space/?project='+project)
    client.get_by_role('navigation').get_by_role('button',name='Extensions',exact=True).click()
    client.get_by_text(run+' form · Enabled · v1',exact=True).click()
    client.get_by_text(re.compile(re.escape(run)+r' form · Received')).first.click()
    expect(client.get_by_text('<b>Literal visitor text</b>',exact=True)).to_be_visible()
    with client.expect_download() as download:client.get_by_role('button',name='Download notes.txt').click()
    assert download.value.suggested_filename=='notes.txt'
    client.get_by_role('button',name='Reviewed',exact=True).click()
    expect(client.get_by_text(re.compile(re.escape(run)+r' form · Reviewed'))).to_be_visible()
    assert query('connect_records?installation=eq.'+ids['form'],user=2)[0]['status']=='Reviewed'
    assert query('connect_records?installation=eq.'+ids['form'],user=3)==[]
    assert len(query('ops_tasks?source=eq.Connect',user=1))>=1
    # An actual publication change must promptly disable the customer-facing link.
    config=query('connect_installations?id=eq.'+ids['form'],user=1)[0]
    query('rpc/connect_save',dict(target=config['id'],expected=config['revision'],site=site,project=project,
        extension='form',config=config['settings'],active=False,permissions='read',task=True,notice=True),user=1)
    guest.goto(base+'/connect/widget.html?v=1&id='+ids['form'])
    expect(guest.get_by_text(re.compile('Widget unavailable'))).to_be_visible()
    expect(guest.get_by_role('button',name='Submit',exact=True)).to_have_count(0)
    assert not errors,errors
    print('PASS Studio configuration, mobile preview, iframe form and download, persisted estimate, booking, parallel conflict, Client Space and isolation')
