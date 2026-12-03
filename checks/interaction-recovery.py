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
    page.locator('#bqx').focus()
    page.keyboard.press('Tab')
    assert page.evaluate("document.querySelector('#barena').contains(document.activeElement)")
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    expect(page.locator('#bres')).to_be_focused()
    page.keyboard.press('Space')
    expect(page.locator('#bpause')).to_be_hidden()
    page.locator('#bqx').click()
    expect(page.locator('.page.on [data-play=bug]').first).to_be_focused()
    for _ in range(2):
        page.locator('.page.on [data-play=bug]').first.click()
        page.keyboard.press('Escape')
        page.locator('#bq2:visible,#bq3:visible').first.click()
        assert page.evaluate("!document.querySelector('main').inert && !document.body.classList.contains('lock')")
    page.goto(base + '/neon-velocity/')
    expect(page.locator('#start')).to_be_visible()
    # Measure between real display frames. The race clock must stay idle on the menu.
    frames = page.evaluate("""() => new Promise(resolve => {
      const original=window.requestAnimationFrame.bind(window);
      let gameCallbacks=0, samples=0;
      window.requestAnimationFrame=cb=>{
        if(['frame','tick'].includes(cb.name))gameCallbacks++;
        return original(cb);
      };
      function sample(){if(++samples<10)original(sample);else resolve(gameCallbacks)}
      original(sample);
    })""")
    assert frames == 0, frames
    assert not errors, errors
    print('Arcade focus, blur, repeated exit and idle race clock passed')
    page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args){
        return kind.includes('webgl') ? null : get.call(this,kind,...args);
      };""")
    page.reload()
    page.locator('#start', has_text='Play Bug Storm in 2D').click()
    expect(page.locator('#barena')).to_be_visible()
    page.locator('#bqx').click()
    assert not errors, errors
    print('No-WebGL fallback opens a playable 2D game')
