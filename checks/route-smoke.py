"""Read-only route, navigation and layout smoke. Writes one JSON result per route."""
import argparse
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
# Historical upstream developer tools shipped inside the racing game's source.
VENDOR = {'neon-velocity/libs/Editor.html', 'neon-velocity/bkcore.coffee/tests.html'}
QUICK = ['/', '/services/', '/work/', '/plan/', '/contact/', '/games/',
         '/industries/', '/studio-admin/', '/client-space/']
parser = argparse.ArgumentParser()
parser.add_argument('origin')
parser.add_argument('--quick', action='store_true')
parser.add_argument('--browser', choices=['chromium', 'webkit', 'firefox'], default='chromium')
parser.add_argument('--output', type=Path, default=Path('smoke-results'))
args = parser.parse_args()
origin = args.origin.rstrip('/')
files = sorted(p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*.html') if p.relative_to(ROOT).as_posix() not in VENDOR)
routes = QUICK if args.quick else ['/' + f.removesuffix('index.html') for f in files]
widths = [390, 1440] if args.quick else [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]
args.output.mkdir(exist_ok=True, parents=True)
(args.output/'routes.jsonl').write_text('')
failures = []
with sync_playwright() as pw:
    engine = getattr(pw, args.browser)
    opts = {'executable_path': os.getenv('CHROMIUM_PATH', '/usr/bin/chromium')} if args.browser == 'chromium' else {}
    browser = engine.launch(**opts)
    context = browser.new_context(reduced_motion='reduce', service_workers='block')
    for route in routes:
        page = context.new_page()
        errors, resources, same_origin_failures = [], [], []
        suppressed = []
        def read_only(request_route):
            req = request_route.request
            if req.method in ('GET', 'HEAD'):
                request_route.continue_()
            else:
                suppressed.append([req.method,urlsplit(req.url).path])
                request_route.abort()
        page.route('**/*', read_only)
        hosted = lambda url: urlsplit(url).netloc == urlsplit(origin).netloc
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', lambda response: resources.append([urlsplit(response.url).path, response.status]) if hosted(response.url) and response.status >= 400 else None)
        page.on('requestfailed', lambda req: same_origin_failures.append([urlsplit(req.url).path,req.failure]) if req.method in ('GET','HEAD') and hosted(req.url) and req.failure not in ('net::ERR_ABORTED','NS_BINDING_ABORTED','cancelled','Load request cancelled') else None)
        page.set_default_timeout(12000)
        result = {'route': route, 'overflow': [], 'errors': errors, 'http_errors': resources, 'failed_requests':same_origin_failures, 'suppressed_by_read_only_test':suppressed}
        try:
            response = page.goto(origin + route, wait_until='domcontentloaded', timeout=35000)
            if not response or response.status >= 400:
                raise ValueError('Unsuccessful navigation')
            source = ROOT / route.lstrip('/') / 'index.html'
            redirect = re.search(r'http-equiv="refresh" content="0; url=/#/([a-z-]+)"',source.read_text()) if source.is_file() else None
            if redirect or route == '/':
                expected = redirect.group(1) if redirect else 'home'
                # Explore has a deliberate Lab fallback when WebGL is unavailable.
                allowed = [expected, 'lab'] if expected == 'explore' else [expected]
                page.wait_for_function("allowed=>allowed.includes(document.body.dataset.rk)", arg=allowed)
                page.locator('#pre').wait_for(state='hidden')
            if not page.title().strip():
                raise ValueError('Missing page title')
            if route.startswith(('/studio-admin/', '/client-space/')) and 'noindex' not in page.locator('meta[name="robots"]').get_attribute('content'):
                raise ValueError('Private page missing noindex')
            for width in widths:
                page.set_viewport_size({'width': width, 'height': 430 if width==768 else 844})
                overflow = page.evaluate('document.documentElement.scrollWidth-innerWidth')
                if overflow > 1:
                    result['overflow'].append([width, overflow])
            result['destination'] = page.url.removeprefix(origin)
        except Exception as exc:
            result['failure'] = str(exc)
        if errors or resources or same_origin_failures or result['overflow'] or 'failure' in result:
            failures.append(route)
            diagnostic=json.dumps(result,ensure_ascii=True)
            print(diagnostic,flush=True)
            if os.environ.get('GITHUB_ACTIONS'):
                print('::error::'+diagnostic.replace('%','%25').replace('\n','%0A'),flush=True)
            try: page.screenshot(path=str(args.output/(route.strip('/').replace('/','-') or 'home'))+'.png',timeout=4000)
            except Exception: pass
        with (args.output/'routes.jsonl').open('a') as report:
            report.write(json.dumps(result)+'\n')
        page.close()
    browser.close()
print(f'{len(routes)} routes, {len(widths)} viewport widths, {args.browser}. Failures: {failures}')
raise SystemExit(bool(failures))
