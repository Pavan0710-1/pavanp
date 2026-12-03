"""Run against a disposable local PostgREST database with tests/fixtures/connect.sql."""
import base64
import hashlib
import hmac
import json
import os
import subprocess
from tempfile import TemporaryDirectory
import sys
import time
import uuid
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

web, rest, key_file = sys.argv[1:]
assert all(urlsplit(url).hostname in ('127.0.0.1', 'localhost') for url in (web, rest))
suffix = uuid.uuid4().hex[:8]
customer = 'bbbbbbbb-0050-0000-0000-000000000001'
errors = []


def encoded(value):
    return base64.urlsafe_b64encode(value).rstrip(b'=').decode()


def workspace(browser, number, width):
    identity = 'aaaaaaaa-0050-0000-0000-00000000000' + str(number)
    expiry = int(time.time()) + 600
    claims = json.dumps(dict(sub=identity, role='authenticated', exp=expiry)).encode()
    body = encoded(b'{"alg":"HS256","typ":"JWT"}') + '.' + encoded(claims)
    signature = hmac.new(Path(key_file).read_bytes().strip(), body.encode(), hashlib.sha256)
    session = dict(id=identity, access=body + '.' + encoded(signature.digest()), exp=expiry * 1000)
    ctx = browser.new_context(viewport=dict(width=width, height=880), reduced_motion='reduce')
    ctx.add_init_script("if(top===self)sessionStorage.setItem('pp-session'," + json.dumps(json.dumps(session)) + ");")
    def service(route):
        path = route.request.url.split('/rest/v1/')[1]
        route.fulfill(response=route.fetch(url=rest + '/' + path))
    ctx.route('**.supabase.co/rest/v1/**', service)
    page = ctx.new_page()
    page.set_default_timeout(8000)
    page.on('dialog', lambda dialog: dialog.accept())
    page.on('pageerror', lambda error: errors.append(str(error)))
    return page


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    admin = workspace(browser, 1, 1440)
    admin.goto(web + '/studio-admin/?today')
    palette = admin.get_by_role('dialog')
    admin.get_by_role('button', name='Search Studio').click()
    palette.get_by_role('searchbox').fill('Connect fixture One')
    expect(palette.get_by_role('link', name='Connect fixture One')).to_be_visible()
    admin.keyboard.press('Escape')
    admin.get_by_role('button', name='Notifications', exact=True).click()
    expect(palette.get_by_role('heading', name='Due follow-ups')).to_be_visible()
    admin.keyboard.press('Escape')
    admin.set_viewport_size(dict(width=390, height=844))
    admin.get_by_role('button', name='Toggle workspace navigation').click()
    expect(admin.get_by_role('navigation', name='Studio workspaces')).to_be_visible()
    admin.keyboard.press('Escape')
    admin.get_by_role('button', name='Create record').click()
    palette.get_by_role('link', name='Add customer').click()
    admin.get_by_label('Name', exact=True).fill('Management QA ' + suffix)
    admin.get_by_role('button', name='Create customer', exact=True).click()
    expect(admin.get_by_role('heading', name='Management QA ' + suffix)).to_be_visible()
    admin.get_by_role('button', name='Contact & access').click()
    expect(admin.get_by_role('button', name='Save contact')).to_be_visible()

    title = 'Website refresh ' + suffix
    admin.goto(web + '/studio-admin/client-space.html?customer=' + customer + '&create=project')
    admin.get_by_label('Title', exact=True).fill(title)
    admin.get_by_role('button', name='Create project', exact=True).click()
    expect(admin.get_by_role('heading', name=title)).to_be_visible()
    project_query = urlsplit(admin.url).query
    admin.get_by_role('button', name='Invite customer', exact=True).click()
    admin.get_by_role('button', name='Create secure invitation').click()
    invitation = admin.get_by_label('Private invitation link')
    expect(invitation).to_be_visible()
    invitation_url = invitation.input_value()
    assert invitation_url.startswith(web + '/client-space/#invite=')
    expect(admin.get_by_role('button', name='Copy invitation')).to_be_visible()
    admin.get_by_label('Jump to project section').select_option('Quotations')
    admin.get_by_label('Scope, milestones, revisions and schedule').fill('Isolated layout review')
    admin.get_by_label('Description', exact=True).fill('Design review')
    admin.get_by_label('Unit price (AUD)', exact=True).fill('25.50')
    admin.get_by_role('button', name='Add line item').click()
    second = admin.get_by_role('group', name='Line item 2')
    second.get_by_label('Description').fill('Support')
    second.get_by_label('Unit price (AUD)').fill('12')
    second.get_by_label('Billing').select_option('Monthly')
    admin.get_by_label('Valid until').fill((date.today() + timedelta(days=20)).isoformat())
    admin.get_by_role('button', name='Save new draft revision').click()
    share = admin.get_by_role('button', name='Share with customer')
    expect(share).to_be_visible()
    share.click()
    expect(admin.get_by_role('heading', name='Quotation v1 · Shared')).to_be_visible()

    client = workspace(browser, 2, 390)
    client.goto(invitation_url)
    expect(client.get_by_role('heading', name=title)).to_be_visible()
    assert 'invite=' not in client.url
    client.get_by_label('Jump to project section').select_option('Quotations')
    client.get_by_role('button', name='Accept quotation').click()
    expect(client.get_by_role('heading', name='Quotation v1 · Accepted')).to_be_visible()
    client.reload()
    expect(client.get_by_role('heading', name='Quotation v1 · Accepted')).to_be_visible()
    for page in (admin, client):
        for width in (320, 390, 768, 1024, 1440):
            page.set_viewport_size(dict(width=width, height=850))
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (page.url, width)
    other = workspace(browser, 3, 390)
    other.goto(web + '/client-space/?' + project_query + '&section=quotations')
    expect(other.get_by_role('heading', name='Quotations', exact=True)).to_be_visible()
    expect(other.get_by_text('Isolated layout review')).to_have_count(0)
    admin.goto(web + '/studio-admin/?finance')
    settings=admin.get_by_text('Invoice issuer settings',exact=True)
    expect(settings).to_be_visible()
    if not admin.get_by_label('Business or trading name').is_visible():settings.click()
    admin.get_by_label('Business or trading name').fill('PAVANP QA issuer')
    admin.get_by_label('GST registration').select_option('Unregistered')
    admin.get_by_role('button',name='Save issuer settings').click()
    expect(admin.get_by_role('status')).to_contain_text('Issuer settings saved')
    admin.set_viewport_size(dict(width=390,height=844))
    client.set_viewport_size(dict(width=390,height=844))
    admin.goto(web+'/studio-admin/client-space.html?'+project_query)
    admin.get_by_label('Jump to project section').select_option('Invoices')
    admin.get_by_text('New invoice from accepted quotation v1').click()
    admin.get_by_label('Description',exact=True).fill('Fixture delivery milestone')
    admin.get_by_label('Due date',exact=True).fill((date.today()+timedelta(days=5)).isoformat())
    admin.get_by_role('button',name='Save invoice draft').click()
    admin.get_by_role('button',name='Issue to customer').click()
    admin.locator('summary',has_text='Private payment records').click()
    admin.get_by_label('Amount (AUD)',exact=True).fill('10.00')
    admin.get_by_label('Private evidence reference').fill('Fixture receipt evidence')
    admin.get_by_role('button',name='Record manual entry').click()
    expect(admin.get_by_text('Balance $15.50')).to_be_visible()
    client.get_by_label('Jump to project section').select_option('Invoices')
    client.reload()
    expect(client.get_by_text('Balance $15.50')).to_be_visible()
    expect(client.get_by_text('Fixture receipt evidence')).to_have_count(0)
    with TemporaryDirectory() as tmp:
        path=Path(tmp)/'invoice.pdf'
        client.locator('.quote').evaluate("el=>el.classList.add('printing')")
        client.pdf(path=path,format='A4')
        client.locator('.quote').evaluate("el=>el.classList.remove('printing')")
        printed=subprocess.check_output(['pdftotext',str(path),'-'],text=True)
        assert 'Fixture delivery milestone' in printed and 'Balance $15.50' in printed and 'Jump to project section' not in printed
        assert len([page for page in printed.split('\f') if page.strip()])==1
    other.get_by_label('Jump to project section').select_option('Invoices')
    expect(other.get_by_text('Fixture delivery milestone',exact=False)).to_have_count(0)
    if os.environ.get('AGENCY_SCREENSHOTS'):
        directory=Path(os.environ['AGENCY_SCREENSHOTS'])
        client.set_viewport_size(dict(width=390,height=844))
        client.screenshot(path=directory/'agency-invoice-phone.png')
        admin.set_viewport_size(dict(width=1360,height=875))
        admin.goto(web+'/studio-admin/?finance')
        expect(admin.get_by_text('Net recorded receipts',exact=True)).to_be_visible()
        admin.screenshot(path=directory/'agency-finance-desktop.png')
    other.goto(web + '/studio-admin/?today')
    expect(other.get_by_role('status')).to_contain_text('Administrator access required')
    expect(other.get_by_role('button', name='Search Studio')).to_have_count(0)
    assert not errors, errors
    print('PASS workspace search, notifications, mobile navigation, customer and project creation, invitation redemption, quote editing and acceptance, persisted billing, partial payment and cross-account isolation')
