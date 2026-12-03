"""Browser regression checks for pointer availability, interrupted navigation and game shortcuts."""
import os
import re
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'))
    page = browser.new_page(ignore_https_errors=True, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', lambda route: route.continue_() if route.request.method in ('GET','HEAD') else route.abort())
    page.goto(base + '/#/games')
    expect(page.locator('#pre')).to_be_hidden()
    page.locator('#menuBtn').focus()
    page.keyboard.press('Control+k')
    expect(page.locator('#cmd')).to_have_class(re.compile('open'))
    expect(page.locator('#cmdIn')).to_be_focused()
    page.keyboard.press('Tab')
    expect(page.locator('#cmdIn')).to_be_focused()
    page.keyboard.press('Escape')
    focus = page.evaluate("document.activeElement.id")
    page.keyboard.press('Control+k')
    page.evaluate("location.hash='#/services'")
    expect(page.locator('body')).to_have_attribute('data-rk', 'services')
    cursor = page.evaluate("getComputedStyle(document.body).cursor")
    unlocked = page.evaluate("!document.body.classList.contains('lock')")
    page.keyboard.press('Escape')
    page.evaluate("location.hash='#/games'")
    page.locator('.page.on [data-play=bug]').first.click()
    page.keyboard.press('Control+k')
    game_clear = page.evaluate("!document.querySelector('#cmd').classList.contains('open')")
    actual = (cursor != 'none', focus, unlocked, game_clear)
    print('native cursor, restored focus, scroll unlocked, game shortcut isolated:', actual)
    assert not errors, errors
    assert actual == (True, 'menuBtn', True, True)
