"""Bounded, non-rendering public HTTPS document inspection."""
from collections import Counter, OrderedDict
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
from datetime import datetime, timezone
from html.parser import HTMLParser
import http.client
import json
import re
import socket
import ssl
import threading
import time
from urllib.parse import urljoin, urlsplit
from .care import public_address, target

MAX_BYTES = 512 * 1024
REDIRECTS = {301, 302, 303, 307, 308}
dns_pool = ThreadPoolExecutor(max_workers=4)
dns_slots = threading.BoundedSemaphore(4)

def validate(raw):
    if not isinstance(raw, str) or len(raw)>2048 or raw!=raw.strip():
        raise ValueError('Enter a public HTTPS page address under 2,048 characters.')
    host = urlsplit(raw).hostname or ''
    if host.endswith(('.local','.localhost','.internal','.home','.arpa','.onion','.invalid')):
        raise ValueError('Use a public website hostname.')
    return target(raw,{host})

def remaining(deadline):
    duration=deadline-time.monotonic()
    if duration<=0: raise TimeoutError('Analysis time limit reached.')
    return min(duration,4)

def resolve(host,deadline):
    if not dns_slots.acquire(False): raise TimeoutError('DNS resolver busy.')
    future=dns_pool.submit(public_address,host)
    future.add_done_callback(lambda _:dns_slots.release())
    try: return future.result(timeout=remaining(deadline))
    except FutureTimeout: raise TimeoutError('DNS lookup timed out.') from None

def fetch(url,deadline,method='GET',allowed=None):
    chain=[]
    for hop in range(4):
        host,path=validate(url)
        if allowed is not None and host not in allowed:raise ValueError('Host outside scheduled inventory.')
        address=resolve(host,deadline)
        start=time.monotonic()
        with socket.create_connection((address,443),remaining(deadline)) as raw:
            with ssl.create_default_context().wrap_socket(raw,server_hostname=host) as tls:
                expiry=tls.getpeercert()['notAfter']
                def stop():
                    try: tls.shutdown(socket.SHUT_RDWR)
                    except OSError: pass
                timer=threading.Timer(max(.01,deadline-time.monotonic()),stop)
                timer.daemon=True
                timer.start()
                conn=http.client.HTTPConnection(host)
                conn.sock=tls
                try:
                    conn.request(method,path,headers={'User-Agent':'PAVANP-Intelligence/1.0','Accept-Encoding':'identity','Connection':'close'})
                    response=conn.getresponse()
                    headers={k.lower():v for k,v in response.getheaders()}
                    ms=round((time.monotonic()-start)*1000)
                    chain.append(response.status)
                    if response.status in REDIRECTS:
                        if not headers.get('location') or hop==3: raise ValueError('Unusable redirect or redirect limit reached.')
                        url=urljoin(url,headers['location'])
                        validate(url)
                        continue
                    body=b''
                    if method=='GET':
                        if headers.get('content-encoding','identity').lower()!='identity': raise ValueError('Unsupported compressed response.')
                        body=response.read(MAX_BYTES+1)
                        if len(body)>MAX_BYTES: raise ValueError('Document exceeds the 512 KiB analysis limit.')
                    return dict(url=url,headers=headers,chain=chain,code=response.status,ms=ms,
                                expiry=expiry,body=body)
                finally:
                    timer.cancel()
                    conn.close()

class Document(HTMLParser):
    def __init__(self):
        super().__init__(); self.tags=Counter(); self.meta={}; self.links=[]; self.canonical=''; self.titles=[]
        self.in_title=False; self.headings=[]; self.missing_alt=0; self.mixed=0; self.structured=0; self.text=[];self.skip=0
    def handle_starttag(self,tag,attrs):
        a={k:(v or '') for k,v in attrs}; self.tags[tag]+=1
        if tag in ('script','style','template'):self.skip+=1
        if tag=='title':self.in_title=True;self.titles.append('')
        if tag=='meta':self.meta[(a.get('name') or a.get('property','')).lower()]=a.get('content','').strip()
        if tag=='a' and a.get('href'):self.links.append(a['href'])
        if tag=='link' and 'canonical' in a.get('rel','').lower().split():self.canonical=a.get('href','')
        if re.fullmatch('h[1-6]',tag):self.headings.append(int(tag[1]))
        if tag=='img' and 'alt' not in a:self.missing_alt+=1
        if tag=='script' and a.get('type','').lower()=='application/ld+json':self.structured+=1
        if tag in ('script','img','iframe','video','audio','source') and a.get('src','').lower().startswith('http:'):self.mixed+=1
    def handle_endtag(self,tag):
        if tag=='title':self.in_title=False
        if tag in ('script','style','template'):self.skip=max(0,self.skip-1)
    def handle_data(self,s):
        if self.in_title:self.titles[-1]+=s
        if not self.skip:self.text.append(s)

def audit(url,deadline=None,allowed=None):
    deadline=deadline or time.monotonic()+18
    page=fetch(url,deadline,allowed=allowed)
    if page['code']!=200:raise ValueError('Website returned HTTP '+str(page['code'])+'. No page assessment was generated.')
    if 'text/html' not in page['headers'].get('content-type','').lower():raise ValueError('The response was not an HTML page.')
    doc=Document();doc.feed(page['body'].decode('utf-8','replace'));doc.close()
    checks=[]
    def check(key,group,label,good,evidence,fix,priority='Recommended',effort='Small'):
        checks.append(dict(id=key,category=group,title=label,state='Unavailable' if good is None else 'Passed' if good else 'Review',
                           evidence=str(evidence)[:350],action=fix,priority=priority,effort=effort))
    title=' '.join(doc.titles[0].split()) if doc.titles else ''
    check('title','SEO','Page title',bool(title) and len(doc.titles)==1,title or 'No title text found.','Write one descriptive title so visitors can recognise the page in search results.','High')
    for key,label,fix in [('description','Search description','Add a concise summary for search snippets.'),('og:title','Social sharing title','Supply sharing metadata so link previews identify the page.')]:
        check(key,'SEO',label,bool(doc.meta.get(key)),doc.meta.get(key) or 'Not detected in returned HTML.',fix)
    check('canonical','SEO','Canonical address',bool(doc.canonical),doc.canonical or 'No canonical link detected.','Check whether a preferred URL would consolidate alternate versions.')
    robots=doc.meta.get('robots','')+' '+page['headers'].get('x-robots-tag','')
    check('index','SEO','Indexing directives',not bool(re.search(r'\b(noindex|none)\b',robots,re.I)),robots.strip() or 'No general indexing restriction detected.','Confirm this page should be public in search before changing indexing directives.','High')
    check('headings','Accessibility','Heading structure',doc.headings.count(1)==1 and all(b<=a+1 for a,b in zip(doc.headings,doc.headings[1:])),str(doc.headings[:24]),'Use a descriptive main heading and a logical outline for screen-reader navigation.')
    check('alt','Accessibility','Image text alternatives',doc.missing_alt==0,f'{doc.missing_alt} of {doc.tags["img"]} image elements lack an alt attribute.','Give informative images an equivalent description and decorative images an empty alt attribute.')
    check('viewport','Mobile','Responsive viewport','width=device-width' in doc.meta.get('viewport','').lower().replace(' ',''),doc.meta.get('viewport') or 'Missing viewport declaration.','Set the viewport to device width and test layouts on a phone.','High')
    check('https','Reliability','Verified HTTPS connection',True,'Certificate valid for the final hostname. Expires '+page['expiry'],'Continue checking certificate renewal.')
    check('mixed','Reliability','Insecure embedded resources',doc.mixed==0,f'{doc.mixed} explicit HTTP source attributes.','Serve embedded resources over HTTPS to avoid browser blocking.','High')
    for k in ['strict-transport-security','content-security-policy','x-content-type-options']:
        check(k,'Reliability',k,k in page['headers'],'Response header present.' if k in page['headers'] else 'Header not present on this response.','Review this header with your hosting provider for the deployed application.','Recommended','Moderate')
    check('jsonld','SEO','Structured data markup',bool(doc.structured),f'{doc.structured} JSON-LD script elements.','Consider accurate business structured data where applicable.','Optional')
    words=' '.join(doc.text).lower()
    for k,label,found,fix in [
        ('contact','Contact route',any(re.search(r'contact|mailto:|tel:',l,re.I) for l in doc.links),'Make the preferred contact route easy to reach.'),
        ('form','Form presence',doc.tags['form']>0,'Consider a short enquiry form if enquiries are a business goal.'),
        ('phone','Tap-to-call link',any(l.lower().startswith('tel:') for l in doc.links),'Consider a tap-to-call action for mobile customers.'),
        ('booking','Booking route',any(re.search(r'book|reserv',l,re.I) for l in doc.links),'If bookings matter, link directly to the booking flow.'),
        ('services','Service information',bool(re.search(r'\bservices?\b',words)),'Help customers find the services you offer.'),
        ('privacy','Privacy link',any('privacy' in l.lower() for l in doc.links),'Make your privacy information findable.'),
        ('social','Social profile links',any(re.search(r'^https?://(?:www\.)?(?:facebook\.com|instagram\.com|linkedin\.com|youtube\.com)/',l,re.I) for l in doc.links),'Link to active business profiles if customers use them.'),
        ('hours','Opening-hours information',bool(re.search(r'opening hours|business hours|hours of operation',words)),'If you receive visitors, make opening hours easy to find.'),
        ('cta','Action-oriented contact or booking copy',bool(re.search(r'get (?:a )?quote|request (?:a )?quote|book (?:now|online)|contact us',words)),'Give visitors a clear next step relevant to your business.'),
        ('nav','Navigation landmark',doc.tags['nav']>0,'Group key destinations in a named navigation landmark.')]:
        check(k,'Business',label,found,'Detected in returned HTML.' if found else 'Not detected in returned HTML.',fix,'Optional')
    origin='https://'+urlsplit(page['url']).netloc
    def auxiliary(key,label,resource,kind):
        try:
            sample=fetch(resource,min(deadline,time.monotonic()+2.5), 'HEAD' if kind=='link' else 'GET',allowed=allowed)
            ok=sample['code']==200
            if kind=='robots':ok=ok and bool(re.search(br'^\s*user-agent\s*:',sample['body'],re.M|re.I))
            if kind=='sitemap':ok=ok and bool(re.search(br'<(?:urlset|sitemapindex)\b',sample['body'],re.I))
            if kind=='compare' and ok and 'text/html' in sample['headers'].get('content-type',''):
                other=Document();other.feed(sample['body'].decode('utf-8','replace'));other.close()
                for field,first,second in [('title',title,other.titles[0] if other.titles else ''),('description',doc.meta.get('description',''),other.meta.get('description',''))]:
                    if first and second:check('duplicate-'+field,'SEO','Distinct '+field+' on sampled page',first.strip().casefold()!=second.strip().casefold(),resource,'Write metadata specific to the purpose of each page.')
            status=None if sample['code'] in (401,403,405,429) else ok
            check(key,'SEO',label,status,resource+' · HTTP '+str(sample['code']),'Verify this address and its contents. A sitemap can also be hosted at another path.')
        except (OSError,ValueError,http.client.HTTPException):
            check(key,'SEO',label,None,'Resource could not be measured within the request budget.','Check manually.')
    auxiliary('robots','Robots file',origin+'/robots.txt','robots')
    auxiliary('sitemap','Standard sitemap path',origin+'/sitemap.xml','sitemap')
    seen={page['url']}
    for href in doc.links:
        if len(seen)>=3 or time.monotonic()>=deadline:break
        try:
            candidate=urljoin(page['url'],href).split('#')[0]; host,_=validate(candidate)
        except ValueError:continue
        if host!=urlsplit(page['url']).hostname or candidate in seen:continue
        seen.add(candidate);auxiliary('link'+str(len(seen)),'Sampled internal link',candidate,'compare' if len(seen)==2 else 'link')
    return dict(schema=1,requested=url,url=page['url'],at=datetime.now(timezone.utc).isoformat(),title=title[:180],
                headersMs=page['ms'],bytes=len(page['body']),redirects=page['chain'],checks=checks)
