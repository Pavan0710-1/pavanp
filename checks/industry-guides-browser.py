from playwright.sync_api import sync_playwright,expect
import sys
base=sys.argv[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium')
 for width in (390,1360):
  p=b.new_page(viewport={'width':width,'height':844},ignore_https_errors=True)
  p.goto(base+'/#/services');p.get_by_role('link',name='Explore your industry').click()
  links=p.locator('li a').evaluate_all('(xs)=>xs.map(x=>x.href)');assert len(links)==9
  for url in links:
   assert p.goto(url).status==200
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert p.locator('h1').count()==1
   for img in p.locator('main img').all():assert img.evaluate('i=>i.complete&&i.naturalWidth>0')
  p.get_by_role('link',name='Build your website brief').click();p.wait_for_url('**#/plan');expect(p.get_by_label('Business industry',exact=True)).to_have_value('Professional services')
 print('PASS 9 industry guides, linked images, services entry and planner navigation at both widths')
