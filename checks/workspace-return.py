"""Exercise the real sign-in form with isolated Supabase responses."""
import os
import sys
from playwright.sync_api import sync_playwright

base = sys.argv[1].rstrip('/')
with sync_playwright() as tools:
    browser = tools.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH', '/usr/bin/chromium'))
    for path, width in [('/client-space/?section=support', 390),
                        ('/studio-admin/client-space.html?create=project', 1280),
                        ('/studio-admin/client-space?create=project', 1280)]:
        page = browser.new_page(viewport={'width': width, 'height': 820})
        def respond(route):
            body = []
            if '/auth/v1/token' in route.request.url:
                body = {'access_token': 'fixture', 'expires_in': 3600, 'user': {
                    'id': '11111111-1111-4111-8111-111111111111',
                    'email': 'fixture@example.test', 'user_metadata': {'name': 'Fixture'}}}
            elif '/rpc/studio_is_admin' in route.request.url:
                body = False
            route.fulfill(status=200, json=body)
        page.route('**/*.supabase.co/**', respond)
        # The production host serves the Studio HTML at this extensionless URL.
        if path.startswith('/studio-admin/client-space?') and base.startswith('http://127.0.0.1'):
            def clean_url(route):
                route.fulfill(response=route.fetch(url=base + '/studio-admin/client-space.html'))
            page.route(base + path, clean_url)
        page.goto(base + path)
        destination = page.url
        page.get_by_role('link', name='Sign in to PAVANP').click()
        page.locator('#lEm').fill('fixture@example.test')
        page.locator('#lPw').fill('fixture-password')
        page.locator('#fLogin [type=submit]').click()
        page.wait_for_url(lambda url: url == destination)
        assert page.evaluate("sessionStorage.getItem('pp-client-return')") is None
        page.close()
    browser.close()
print('PASS customer and Studio sign-in destinations')
