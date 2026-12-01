"""Use Playwright and Chromium against a static server or the live domain."""
import sys
from playwright.sync_api import sync_playwright

base = sys.argv[1].rstrip('/')
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width': 1280, 'height': 900},
                            ignore_https_errors=True)
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/rpc/studio_sales_event', lambda route: route.fulfill(status=204))

    page.goto(base + '/work/')
    page.wait_for_url('**/#/work')
    visual = page.locator('[data-portfolio=verdant] [data-tilt]')
    visual.wait_for()
    visual.hover()
    page.wait_for_function("""() => document.querySelector(
      '[data-portfolio=verdant] .portfolio-frame').style.transform.includes('rotateY')""")
    page.mouse.move(2, 2)
    page.wait_for_function("""() => !document.querySelector(
      '[data-portfolio=verdant] .portfolio-frame').style.transform""")

    page.goto(base + '/#/work/missing-study')
    page.get_by_role('heading', name='This project is unavailable').wait_for()
    page.get_by_role('link', name='Browse all work').click()
    page.locator('[data-portfolio=verdant]').wait_for()

    page.set_viewport_size({'width': 320, 'height': 667})
    page.goto(base + '/lab/')
    page.wait_for_url('**/#/lab')
    for selector in ['#sT', '#sU', '#cFg', '#cBg', '#tB', '#pM', '#yW']:
        field = page.locator(selector)
        field.wait_for()
        box = field.bounding_box()
        assert box['x'] >= 0 and box['x'] + box['width'] <= 321, (selector, box)

    pad = page.locator('#keys button').first
    pad.focus()
    page.keyboard.press('Enter')
    assert 'on' in pad.get_attribute('class').split()

    page.goto(base + '/#/work/verdant')
    page.get_by_role('link', name='Start a project enquiry ↗').click()
    assert page.locator('#sales-attached').is_visible()
    assert page.locator('#f-msg').input_value() == ''
    page.get_by_role('button', name='Remove attachment').click()
    assert not page.locator('#sales-attached').is_visible()

    page.goto(base + '/#/plan')
    page.get_by_label('Business industry', exact=True).select_option('Landscaping')
    page.get_by_role('button', name='Use as inspiration').click()
    page.get_by_role('button', name='8. Review').click()
    page.get_by_role('link', name='Continue to enquiry →').click()
    page.get_by_role('button', name='Clear draft').click()
    page.goto(base + '/#/plan')
    page.get_by_role('button', name='8. Review').click()
    assert 'VERDANT' not in page.locator('.configure-summary').inner_text()
    assert page.locator('.configure-canvas img').count() == 0

    assert not errors, errors
    print('PASS direct links, missing studies, portfolio hover, phone Lab, keyboard synth and draft clearing')
    browser.close()
