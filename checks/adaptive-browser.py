"""Read-only UI checks on the local site or deployed public domain."""
import sys
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in [390,1360]:
        page=browser.new_page(viewport=dict(width=width,height=840),reduced_motion='reduce',ignore_https_errors=True)
        page.route('**/*',lambda r:r.continue_() if r.request.method in ['GET','HEAD'] else r.abort())
        page.goto(sys.argv[1].rstrip('/')+'/')
        page.locator('#adaptive summary').click()
        mode=page.get_by_label('Experience',exact=True)
        for key in ['customer','essential','creative','technology','business']:
            mode.select_option(key)
            expect(page.locator('#adaptive-hero nav a')).to_have_count(2)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.get_by_label('Industry',exact=True).select_option('Landscaping')
        expect(page.locator('#adaptive-hero')).to_contain_text('VERDANT')
        expect(page.locator('#adaptive-hero a').nth(1)).to_have_attribute('href','/?industry=Landscaping#/plan')
        page.get_by_label('Remember in this tab').check()
        page.reload()
        expect(page.locator('#adaptive-hero')).to_contain_text('VERDANT')
        page.locator('#adaptive summary').click()
        page.locator('#adaptive button').click()
        expect(page.locator('#adaptive-hero')).to_be_hidden()
        assert not page.evaluate("sessionStorage.getItem('pavanp-adaptive-v1')")
        page.goto(sys.argv[1].rstrip('/')+'/adaptive-demo/')
        page.locator('select').select_option('Learn')
        expect(page.locator('#guide')).to_have_text('Start with a guided exercise.')
        page.close()
        print('PASS',width)
