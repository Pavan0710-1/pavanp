from playwright.sync_api import sync_playwright
import sys
base=sys.argv[1]
assert base.startswith(('http://','https://'))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium')
 for w,h in [(1366,900),(390,844)]:
  a=b.new_page(viewport={'width':w,'height':h},ignore_https_errors=True,reduced_motion='reduce')
  a.set_default_timeout(12000)
  errors=[];sent=[]
  a.on('pageerror',lambda e:errors.append(str(e)))
  def rpc(r):
   sent.append(r.request.post_data_json)
   r.fulfill(status=503 if len(sent)==1 else 200,json={'message':'fixture unavailable'} if len(sent)==1 else sent[-1]['request_id'])
  a.route('**/rpc/studio_submit_project',rpc)
  a.route('**/rpc/studio_sales_event',lambda r:r.fulfill(status=204))
  a.route('**/studio_live?*',lambda r:r.fulfill(json=[{'revision':1,'document':{'pages':[],'site':{'sales':{}}}}]))
  a.goto(base+'/#/contact');a.locator('#cform [name=message]').fill('Existing enquiry draft')
  a.goto(base+'/#/plan');root=a.locator('#website-configurator');root.wait_for()
  a.get_by_label('Business industry').select_option('Landscaping')
  root.get_by_role('button',name='Use as inspiration').click()
  assert root.get_by_role('link',name='Explore VERDANT Landscaping ↗').get_attribute('href')=='#/work/verdant'
  a.screenshot(path='/workspace/sales-after-'+str(w)+'.png')
  root.get_by_role('button',name='Use suggested website type').click()
  assert root.get_by_label('Website type',exact=True).input_value()=='Small business website'
  root.get_by_role('button',name='Continue →').click();root.get_by_label('Design direction').select_option('Clean and approachable')
  root.get_by_role('button',name='Continue →').click();root.get_by_text('Gallery',exact=True).click();root.get_by_label('Custom pages (comma separated)').fill('Our materials')
  root.get_by_role('button',name='Continue →').click();root.get_by_label('Interactive galleries').check()
  root.get_by_role('button',name='Continue →').click();root.get_by_label('Business name').fill('Fixture Gardens')
  root.get_by_role('button',name='Phone',exact=True).click()
  assert root.locator('.configure-canvas').get_attribute('data-viewport')=='phone'
  root.get_by_role('button',name='Gallery',exact=True).click()
  assert root.locator('.concept-hero strong').inner_text()=='Gallery'
  root.get_by_role('button',name='Continue →').click();root.get_by_label('Business goals',exact=True).fill('More landscape enquiries')
  root.get_by_role('button',name='Continue →').click()
  assert root.get_by_text('Request a quote',exact=True).first.is_visible()
  assert 'Fixture Gardens' in root.locator('pre').inner_text()
  a.evaluate("""()=>window.dispatchEvent(new CustomEvent('studio:sales-settings',{detail:{pricing:{enabled:true,
    base:{'Small business website':100},page:25,styles:{'Clean and approachable':0},features:{'Interactive galleries':50}}}}))""")
  root.get_by_text('$250.00 AUD indicative estimate',exact=True).wait_for()
  root.get_by_role('button',name='7. Requirements').focus();a.keyboard.press('Enter')
  assert root.get_by_label('Business goals',exact=True).is_visible()
  a.reload();root.get_by_role('button',name='8. Review').click()
  assert all(x in root.locator('pre').inner_text() for x in ['Our materials','VERDANT','Fixture Gardens','Interactive galleries'])
  assert a.evaluate('document.documentElement.scrollWidth<=innerWidth')
  root.get_by_role('link',name='Continue to enquiry →').click()
  a.locator('#cform [name=name]').fill('Test Fixture');a.locator('#cform [name=email]').fill('fixture@example.test')
  assert a.locator('#cform [name=message]').input_value()=='Existing enquiry draft'
  a.locator('#cform button[type=submit]').click();a.get_by_text('I couldn’t confirm delivery.',exact=False).wait_for()
  a.reload()
  a.locator('#cform button[type=submit]').click();a.get_by_text('Project enquiry received.',exact=False).wait_for()
  assert len(sent)==2 and sent[0]==sent[1]
  assert sent[1]['project']['plan']['business']=='Fixture Gardens'
  assert sent[1]['project']['study']=='VERDANT Landscaping'
  assert sent[1]['project']['plan']['estimate'] is None
  assert not errors,errors
  print('PASS',w,'all steps, preview, persistence, editable handoff, failure and idempotent retry')
 b.close()
