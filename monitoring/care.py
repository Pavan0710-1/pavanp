"""Hourly PAVANP Care runner. Only the fixed Supabase RPC receives the runner secret."""
import concurrent.futures
import datetime as dt
import http.client
import ipaddress
import json
import os
import re
import socket
import ssl
import time
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

DATABASE = 'ttpyqevanhmndzmegaje.supabase.co'
PUBLIC_KEY = 'sb_publishable_LRH4aH2DDwPypjJdlKJUgQ_k_cCkpvW'
HOST = re.compile(r'(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$')


class OutsideScope(ValueError):
    pass


def target(raw, allowed):
    parts = urlsplit(raw)
    hostname = parts.hostname or ''
    if (parts.scheme != 'https' or not HOST.fullmatch(hostname) or hostname not in allowed
            or parts.port not in (None, 443) or parts.username is not None or parts.password is not None
            or parts.query or parts.fragment or '\\' in raw or not raw.isascii() or re.search(r'[\x00-\x20\x7f]', raw)):
        raise OutsideScope('Address outside approved HTTPS scope')
    return hostname, parts.path or '/'


def public_address(hostname):
    records = socket.getaddrinfo(hostname, 443, socket.AF_UNSPEC, socket.SOCK_STREAM)
    addresses = [ipaddress.ip_address(item[4][0]) for item in records]
    if not addresses or any(not ip.is_global or ip.is_multicast or ip.is_reserved for ip in addresses):
        raise OutsideScope('Target does not resolve exclusively to public addresses')
    for ip in addresses:
        if ip.version == 4:
            return str(ip)
    raise OutsideScope('This runner requires a public IPv4 address')


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hrefs = []

    def handle_starttag(self, tag, attrs):
        if tag == 'a' and len(self.hrefs) < 100:
            href = dict(attrs).get('href')
            if href and href not in self.hrefs:
                self.hrefs.append(href)


def fetch(host, address, path, body=False):
    # Connect to the validated numeric address. TLS verifies the original DNS name.
    with socket.create_connection((address, 443), timeout=4) as raw:
        with ssl.create_default_context().wrap_socket(raw, server_hostname=host) as stream:
            expiry = ssl.cert_time_to_seconds(stream.getpeercert()['notAfter'])
            conn = http.client.HTTPConnection(host, timeout=4)
            conn.sock = stream
            try:
                conn.request('GET' if body else 'HEAD', path, headers={'User-Agent': 'PAVANP-Care/1.0','Connection':'close','Accept-Encoding':'identity'})
                response = conn.getresponse()
                html = ''
                if body and response.status == 200 and response.getheader('Content-Type','').lower().startswith('text/html'):
                    # One bounded read; a slowly streaming body cannot keep the job alive.
                    html = response.read1(65536).decode('utf-8','replace')
                return response.status, response.getheader('Location'), dt.datetime.fromtimestamp(expiry,dt.timezone.utc).isoformat(), html
            finally:
                conn.close()


def observe(url, allowed):
    started = time.monotonic()
    result = {'outcome':'unverified','detail':'Unverified','links':0,'broken':[]}
    try:
        host, path = target(url, allowed)
        address = public_address(host)
        for _ in range(3):
            code, location, expiry, html = fetch(host,address,path,True)
            result.update(http=code,tls_until=expiry,ms=round((time.monotonic()-started)*1000))
            if code not in (301,302,303,307,308):
                break
            if not location:
                raise OutsideScope('Redirect destination unavailable')
            _, path = target(urljoin('https://'+host+path,location),{host})
        else:
            raise OutsideScope('Redirect limit reached')
        if code in (401,403,429) or 300 <= code < 400:
            result.update(detail='Access restricted or redirected')
        elif 200 <= code < 300:
            result.update(outcome='up',detail='HTTPS response received')
        else:
            result.update(outcome='failed',detail='Homepage HTTP error')
        parser = Links()
        try:
            parser.feed(html)
        except (ValueError,AssertionError):
            result['detail'] = 'HTTPS response received; HTML link sample unavailable'
            return result
        seen = {path}
        for href in parser.hrefs:
            if result['links'] >= 3 or time.monotonic()-started > 15:
                break
            try:
                _, dest = target(urljoin('https://'+host+path,href),{host})
                if dest in seen or not re.fullmatch(r'/[A-Za-z0-9_./~-]{0,200}',dest):
                    continue
                seen.add(dest)
                status, _, _, _ = fetch(host,address,dest)
                if status in (404,410):
                    result['broken'].append(dest)
                result['links'] += 1
            except (ValueError,OSError,http.client.HTTPException):
                continue
    except ssl.SSLCertVerificationError:
        result.update(outcome='failed',detail='TLS certificate validation failed')
    except (ValueError,UnicodeError) as e:
        result.update(outcome='unverified',detail=str(e)[:200] if isinstance(e,OutsideScope) else 'Unsupported URL')
    except (OSError,http.client.HTTPException):
        result.update(outcome='failed',detail='DNS, connection or protocol failure')
    return result


def rpc(name, data):
    conn = http.client.HTTPSConnection(DATABASE, timeout=15)
    try:
        conn.request('POST','/rest/v1/rpc/'+name,json.dumps(data),{'Content-Type':'application/json','apikey':PUBLIC_KEY})
        response = conn.getresponse()
        if response.status >= 300:
            raise RuntimeError('Care database call failed: '+str(response.status))
        return json.loads(response.read() or b'null')
    finally:
        conn.close()


def main():
    secret = os.environ['CARE_RUNNER_TOKEN']
    allowed = {h.strip().lower() for h in os.environ['CARE_HOSTS'].split(',') if h.strip()}
    if not allowed or not all(HOST.fullmatch(h) for h in allowed) or not secret:
        raise SystemExit('Configure the runner token and exact approved hostnames.')
    jobs = rpc('care_claim',{'secret':secret})
    def check(job):
        result = observe(job['url'],allowed)
        rpc('care_finish',{'secret':secret,'site':job['site'],'ticket':job['ticket'],'result':result})
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(check,jobs))
    print('Recorded checks:',len(jobs))


if __name__ == '__main__':
    main()
