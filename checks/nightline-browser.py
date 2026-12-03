"""Start NIGHTLINE using only its own origin, including the standalone server."""
import os
import sys
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

url=sys.argv[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),
        args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':800,'height':600},service_workers='block')
    errors=[]
    page.on('pageerror',lambda exc:errors.append(str(exc)))
    page.route('**/*',lambda route: route.continue_() if urlsplit(route.request.url).netloc==urlsplit(url).netloc else route.abort())
    page.goto(url,wait_until='domcontentloaded')
    expect(page.locator('#boot-loading')).to_be_hidden(timeout=90000)
    page.locator('#playbtn').click(timeout=30000)
    expect(page.locator('#start')).to_be_hidden()
    page.keyboard.press('w')
    page.keyboard.press('Escape')
    assert not errors, errors
    browser.close()
print('NIGHTLINE started free roam with external hosts blocked')
