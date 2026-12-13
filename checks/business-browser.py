"""Public sales path. All backend requests are blocked or answered by this fixture."""
import os
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip('/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH', '/usr/bin/chromium'))
    for width, height in [(390, 844), (1366, 850)]:
        page = browser.new_page(viewport=dict(width=width, height=height), has_touch=width < 500,
                                reduced_motion='reduce', service_workers='block')
        page.set_default_timeout(9000)
        errors, sent = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))

        def intercept(route):
            request = route.request
            if request.url.endswith('/rpc/studio_submit_project'):
                sent.append(request.post_data_json)
                if len(sent) == 1:
                    route.fulfill(status=204)
                else:
                    route.fulfill(json=sent[-1]['request_id'])
            elif request.method == 'GET' and urlsplit(request.url).netloc == urlsplit(base).netloc:
                route.continue_()
            else:
                route.abort()

        page.route('**/*', intercept)
        page.goto(base + '/')
        page.locator('#pre').wait_for(state='hidden')
        link = page.locator('.hero-project')
        initial = link.get_attribute('href')
        page.get_by_role('button', name='Next website').click()
        assert link.get_attribute('href') != initial
        page.get_by_role('button', name='Previous website').click()
        expect(link).to_have_attribute('href', initial)
        page.locator('#ai-launch').click()
        suggestion = page.locator('#project-ai .ai-prompts button').first
        expect(suggestion).to_be_visible()
        contrast = suggestion.evaluate(r"""node => {
            const luminance = colour => {
                const [r,g,b] = colour.match(/\d+/g).map(n => n / 255)
                    .map(x => x <= 0.04045 ? x/12.92 : ((x + 0.055)/1.055)**2.4);
                return .2126*r + .7152*g + .0722*b;
            };
            const style = getComputedStyle(node);
            const a = luminance(style.color), b = luminance(style.backgroundColor);
            return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        }""")
        assert contrast >= 4.5, contrast
        page.locator('#ai-close').click()
        page.locator('#menuBtn').click()
        page.locator('#kbtn').click()
        expect(page.locator('#cmdIn')).to_be_focused()
        page.keyboard.press('Escape')
        expect(page.locator('#menuBtn')).to_be_focused()
        page.locator('.offer-heading a').click()
        page.locator('a[href="#packages"]').click()
        expect(page.locator('#packages')).to_be_focused()
        page.locator('.logo').click()
        page.locator('#manifesto [data-service-path="Website redesign"]').click()
        expect(page.locator('#cfgProjectType')).to_have_value('Website redesign')
        page.locator('.logo').click()
        page.locator('.hero-actions a[href="#/work"]').click()
        filters = page.locator('.show-filters')
        filters.select_option('industry:landscaping')
        expect(page.locator('.show-project:visible')).to_have_count(1)
        page.locator('[data-device="mobile"]').click()
        expect(page.locator('[data-portfolio=verdant] .show-visual')).to_have_attribute('data-format','mobile')
        page.locator('[data-portfolio=verdant] a[href="#/work/verdant"]').click()
        page.locator('.portfolio-study a[href="#/contact"]').click()
        expect(page.locator('#sales-attached')).to_contain_text('VERDANT')
        page.locator('#f-name').fill('Studio fixture')
        page.locator('#f-mail').fill('fixture@example.test')
        page.locator('#f-msg').fill('Please redesign our garden website.')
        details = page.locator('.enquiry-options summary')
        details.click()
        page.locator('#f-site').fill('bad address')
        details.click()
        submit = page.locator('#cform [type=submit]')
        submit.click()
        expect(page.locator('#f-site')).to_be_visible()
        assert not sent
        page.locator('#f-site').fill('https://example.test')
        submit.click()
        expect(page.locator('#cnote')).to_contain_text('couldn’t confirm')
        expect(page.locator('#f-msg')).to_have_value('Please redesign our garden website.')
        submit.click()
        expect(page.locator('#cnote')).to_contain_text('Project enquiry received')
        assert len(sent) == 2 and sent[0] == sent[1] and 'VERDANT' in sent[1]['brief_text']
        assert not errors, errors
        page.close()
        print('PASS', width, 'navigation, service, filters, project, validation and receipt retry')
