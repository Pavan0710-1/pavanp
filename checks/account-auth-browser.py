from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium')
 for w,h in [(1280,800),(390,844),(844,390)]:
  a=b.new_page(viewport={'width':w,'height':h},ignore_https_errors=True,reduced_motion='reduce');errs=[];a.on('pageerror',lambda e:errs.append(str(e)))
  a.goto(sys.argv[1]+'/#/login');a.locator('#fLogin [type=submit]').click();assert 'email and password' in a.locator('#mLogin').inner_text()
  assert a.locator('#lEm').get_attribute('autocomplete')=='email'
  assert a.locator('#lPw').get_attribute('autocomplete')=='current-password'
  a.goto(sys.argv[1]+'/#/signup');a.locator('#fSign [type=submit]').click();assert 'name' in a.locator('#mSign').inner_text()
  assert a.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert not errs,errs
  def fixture(r):
   if '/auth/v1/token' in r.request.url:r.fulfill(status=200,json={'access_token':'fixture','expires_in':3600,'user':{'id':'11111111-1111-4111-8111-111111111111','email':'fixture@example.test','user_metadata':{'name':'A very long studio account name'}}})
   else:r.fulfill(status=200,json=[])
  a.route('**/*.supabase.co/**',fixture)
  a.goto(sys.argv[1]+'/#/login');a.locator('#lEm').fill('fixture@example.test');a.locator('#lPw').fill('fixture-password');a.locator('#fLogin [type=submit]').click();a.wait_for_url('**/#/account')
  a.locator('#acctBtn').click();a.locator('#account-popover').wait_for();a.screenshot(path='/workspace/account-menu-'+str(w)+'.png');a.keyboard.press('Escape');assert a.locator('#acctBtn').evaluate('(e)=>e===document.activeElement')
  assert a.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print('PASS auth validation, autofill, phone/landscape widths, no page errors')
 b.close()
