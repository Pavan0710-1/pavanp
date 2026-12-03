"""Exercise the Studio API contract in a browser with isolated HTTP responses."""
import os
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'))
    page = browser.new_page()
    page.goto(sys.argv[1].rstrip('/')+'/assets/studio/model.js')
    for status, body, expected in [
        (200, '8', '8'), (200, 'null', 'Save unconfirmed'), (200, '{}', 'Save unconfirmed'),
        (200, '7', 'Save unconfirmed'), (200, '<html>Error</html>', 'unreadable response'),
        (403, '{"message":"Administrator required"}', 'Administrator required'),
    ]:
        page.route('**/rest/v1/rpc/studio_save',lambda r: r.fulfill(
            status=status,content_type='application/json',headers={'Access-Control-Allow-Origin':'*'},body=body))
        result = page.evaluate("""async () => {
          const {request,confirmedRevision}=await import('/assets/studio/model.js');
          try{return String(confirmedRevision(7,await request('/rest/v1/rpc/studio_save',{method:'POST'})))}
          catch(error){return error.message}
        }""")
        assert expected in result, (status, result, expected)
        page.unroute('**/rest/v1/rpc/studio_save')
    page.route('**/rest/v1/probe',lambda r:r.fulfill(status=204))
    assert page.evaluate("""async()=> (await (await import('/assets/studio/model.js')).request('/rest/v1/probe'))===null""")
    result=page.evaluate("""async()=>{
      const controller=new AbortController();controller.abort();
      try{await (await import('/assets/studio/model.js')).request('/rest/v1/probe',{signal:controller.signal})}
      catch(error){return error.message}
    }""")
    assert 'interrupted' in result
    browser.close()
print('Confirmed revisions, malformed responses, access errors, empty writes and cancellation passed')
