"""Browser journey with isolated auth, database and storage fixtures."""
import json, sys, uuid
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
base=sys.argv[1].rstrip('/')
customer,admin,user,project=[str(uuid.uuid4()) for _ in range(4)]
projects=[]; entries=[]; intake=[]; files={}; messages=[]; linked=False
approvals=[]; site={}
def backend(route):
    global linked
    req=route.request
    path=urlparse(req.url).path
    name=path.split('/')[-1]
    data=req.post_data_json if req.method in ('POST','PATCH') and '/storage/' not in path else {}
    result=[]
    if name=='studio_is_admin': result=req.headers.get('authorization')=='Bearer admin-fixture'
    elif name=='crm_customers':result=[dict(id=customer,business='Fixture business',email='client@example.test',account_id=user if linked else None)]
    elif name=='crm_link_account':linked=data['link'];result=user
    elif name=='client_projects':
        if req.method=='POST':projects.append(dict(data,id=project,contact_id=admin))
        result=projects
    elif name=='build_briefs':result=approvals
    elif name=='build_approve':
        assert data==dict(project=project,expected=intake[0]['revision'])
        approvals.append(dict(revision=data['expected'],approved_at='2026-12-02',package=dict(requirements=intake[0]['answers'],business='Fixture business')))
        result=data['expected']
    elif name=='build_register':
        assert data['project']==project and data['approved_revision']==approvals[0]['revision']
        site.update(id=str(uuid.uuid4()),name=data['site_name'],domain=data['homepage'],industry=data['sector'],design=dict(sections=data['sections'],accent=data['accent'],typeface=data['typeface']),adapter='registered',category='Customer')
        result=site['id']
        projects[0]['website_id']=result
    elif name=='studio_website_customers':result=[dict(customer_id=customer,site_id=site['id'])] if site else []
    elif name=='studio_websites':result=[site] if site else []
    elif name=='client_entries':result=list(reversed(entries))
    elif name=='client_intake':result=intake
    elif name=='client_save_intake':intake[:]=[dict(revision=len(intake)+1,answers=data['content'])];result=intake[0]['revision']
    elif name=='client_post':
        assert data['project']==project
        result=str(uuid.uuid4())
        entries.append(dict(id=result,kind=data['category'],title=data['heading'],body=data['detail'],parent_id=data.get('parent'),url=data.get('preview_url'),file_path=data.get('asset'),created_at='2026-12-02T10:00:00Z',project_id=project))
    elif name=='client_pin':
        result=str(uuid.uuid4())
        entries.append(dict(id=result,project_id=project,kind='Feedback',title='Pinned feedback',body=data['comment'],parent_id=data['preview'],viewport=data['screen'],pin_x=data['x'],pin_y=data['y'],created_at='2026-12-02T10:00:00Z'))
    elif name=='client_messages':
        if 'message' in data: messages.append(dict(text=data['message'],sender_id=user,created_at='2026-12-02T10:00:00Z'))
        result=messages
    elif name=='client_website':result=dict(name='Delivered fixture',domain='https://example.test',hosting='Fixture hosting',version=1)
    elif name=='client_site_fields':result=None
    elif '/storage/v1/object/client-files/' in path:files[name]=req.post_data_buffer
    elif '/storage/v1/object/authenticated/client-files/' in path:
        route.fulfill(body=files[name],content_type='application/pdf');return
    route.fulfill(json=result)
def page(browser,role,width):
    c=browser.new_context(viewport=dict(width=width,height=840),ignore_https_errors=True,reduced_motion='reduce')
    c.route('**/*.supabase.co/**',backend)
    c.route('https://example.test/**',lambda r:r.fulfill(body='Shared design',content_type='text/plain'))
    ident=admin if role=='admin' else user
    c.add_init_script("if (window===top) sessionStorage.setItem('pp-session',JSON.stringify("+json.dumps(dict(id=ident,access=role+'-fixture',exp=9999999999999))+"))")
    a=c.new_page();a.set_default_timeout(8000);a.on('dialog',lambda d:d.accept());return a
def tab(a,name):a.get_by_role('navigation').get_by_role('button',name=name,exact=True).click()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium')
    errors=[]
    owner=page(b,'admin',1360);owner.on('pageerror',lambda e:errors.append(str(e)))
    owner.goto(base+'/studio-admin/client-space.html?customer='+customer)
    assert owner.get_by_role('link',name='Open invitation email draft').get_attribute('href').startswith('mailto:')
    owner.get_by_role('button',name='Link verified account').click()
    owner.get_by_label('Title',exact=True).fill('Fixture website')
    owner.get_by_role('button',name='Create project',exact=True).click()
    owner.get_by_role('heading',name='Fixture website').wait_for()
    tab(owner,'Design review');owner.get_by_label('Title',exact=True).fill('Homepage version one');owner.get_by_label('Preview URL').fill('https://example.test/version-one');owner.get_by_role('button',name='Request review').click()
    owner.get_by_label('Design version').wait_for()
    tab(owner,'Documents');owner.get_by_label('Name',exact=True).fill('Brand guide');owner.get_by_label('File',exact=True).set_input_files(dict(name='guide.pdf',mimeType='application/pdf',buffer=b'%PDF fixture'));owner.get_by_role('button',name='Upload document').click()
    owner.get_by_text('Brand guide',exact=True).wait_for()
    a=page(b,'customer',390);a.on('pageerror',lambda e:errors.append(str(e)));a.goto(base+'/client-space/')
    a.get_by_role('heading',name='Fixture website').wait_for()
    for width in [390,844,1360]:
        a.set_viewport_size(dict(width=width,height=844));assert a.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if width!=844:a.screenshot(path='/workspace/client-space-'+str(width)+'.png')
    a.set_viewport_size(dict(width=390,height=844));tab(a,'Brief');a.get_by_label('Website requirements').fill('Readable type');a.get_by_role('button',name='Save onboarding progress').click();a.get_by_text('2 of 7 sections completed.').wait_for()
    tab(a,'Design review');a.get_by_role('button',name='Phone',exact=True).click()
    a.frame_locator('iframe').get_by_text('Shared design').wait_for()
    a.get_by_role('button',name='Pin feedback').click();a.get_by_role('button',name='Select a point on the preview').click();a.get_by_label('Comment',exact=True).fill('Check this heading');a.get_by_role('button',name='Save pinned feedback').click();a.get_by_text('Check this heading',exact=False).wait_for()
    a.get_by_label('Review notes').fill('Readable on mobile');a.get_by_role('button',name='Submit review').click();a.get_by_text('Readable on mobile',exact=True).wait_for()
    a.get_by_label('Decision').select_option('Approval');a.get_by_role('button',name='Submit review').click();a.wait_for_function("!Array.from(document.querySelectorAll('option')).some(o=>o.value==='Approval')")
    tab(a,'Documents')
    with a.expect_download() as download:a.get_by_role('button',name='Download',exact=True).click()
    assert Path(download.value.path()).read_bytes()==b'%PDF fixture'
    tab(a,'Website');a.get_by_role('heading',name='Delivered fixture').wait_for()
    tab(a,'Support');a.get_by_label('Request',exact=True).fill('Update opening hours');a.get_by_role('button',name='Send request').click();a.get_by_text('Update opening hours').wait_for()
    tab(owner,'Support');owner.get_by_label('Resolution',exact=True).fill('Hours updated');owner.get_by_role('button',name='Resolve request').click();owner.get_by_role('heading',name='Resolved').wait_for()
    tab(a,'Messages');a.get_by_label('Message',exact=True).fill('Thanks for the update');a.get_by_role('button',name='Send message').click();a.get_by_text('Thanks for the update').wait_for()
    assert not a.get_by_role('button',name='Build website',exact=True).count()
    tab(owner,'Build website')
    owner.get_by_role('button',name='Approve this brief for development').click()
    owner.get_by_label('Industry',exact=True).select_option('Landscaping')
    assert 'Landscape projects' in owner.get_by_label('Sections (one per line)').input_value()
    owner.get_by_role('button',name='Register website for this project').click()
    owner.get_by_text('Generate a website starter',exact=True).click()
    owner.get_by_label('Introduction').fill('Public introduction')
    owner.get_by_role('button',name='Preview draft').click()
    owner.frame_locator('iframe').get_by_text('Public introduction').wait_for()
    for width in (390,1360):
        owner.set_viewport_size(dict(width=width,height=840))
        assert owner.evaluate('document.documentElement.scrollWidth<=innerWidth')
    with owner.expect_download() as download:owner.get_by_role('button',name='Download index.html').click()
    html=Path(download.value.path()).read_text()
    assert 'Public introduction' in html and 'Readable type' not in html
    with owner.expect_download() as download:owner.get_by_role('button',name='Export project and website configuration').click()
    config=json.loads(Path(download.value.path()).read_text())
    assert config['website']['id']==site['id'] and config['brief']['requirements']['Website requirements']=='Readable type'
    print('PASS approved brief, linked registration, starter preview and private configuration export')
    assert not errors,errors
    print('PASS owner invitation draft, CRM association, project setup, version review, file access, brief, approval, support and project messages')
