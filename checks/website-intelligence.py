import sys,time,threading,unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from monitoring import intelligence as engine
from monitoring import care
from api.intelligence import handler
from http.server import ThreadingHTTPServer
from urllib.request import urlopen
from urllib.error import HTTPError
class Evidence(unittest.TestCase):
 def test_scope(self):
  for url in ('file:///tmp/x','http://example.com','https://127.0.0.1','https://[::1]','https://x.test:8080/','https://a@b.test','https://meta.internal','https://example.com/a?q=private'):
   with self.assertRaises(ValueError):engine.validate(url)
  for ip in ('10.0.0.1','169.254.169.254','100.64.0.1','::1','224.0.0.1','192.0.2.1'):
   with patch.object(care.socket,'getaddrinfo',return_value=[(None,None,None,None,('1.1.1.1',443)),(None,None,None,None,(ip,443))]):
    with self.assertRaises(ValueError):care.public_address('example.com')
 def test_document(self):
  def sample(url,deadline,method='GET',allowed=None):
   html=b'<html><h1>Plumber</h1><h4>Visit</h4><img src="/cover.jpg"><a href="/gone">Contact</a><form></form></html>'
   return dict(url=url,headers={'content-type':'text/html'},chain=[200],code=404 if url.endswith('/gone') else 200,ms=17,expiry='Jan 2030',body=html)
  with patch.object(engine,'fetch',side_effect=sample):report=engine.audit('https://example.com/')
  rows={c['id']:c for c in report['checks']}
  for key in ('alt','viewport','headings','description','title','link2'):self.assertEqual(rows[key]['state'],'Review')
  self.assertEqual(rows['form']['state'],'Passed');self.assertEqual(report['headersMs'],17)
 def test_api_limits(self):
  server=ThreadingHTTPServer(('127.0.0.1',0),handler);threading.Thread(target=server.serve_forever,daemon=True).start()
  base='http://127.0.0.1:'+str(server.server_port)+'/?url=https://example.com/'
  try:
   with patch('api.intelligence.audit',side_effect=TimeoutError()):
    for i in range(13):
     with self.assertRaises(HTTPError) as err:urlopen(base+str(i))
     self.assertEqual(err.exception.code,504 if i<12 else 429)
  finally:server.shutdown();server.server_close()
if __name__=='__main__':unittest.main()
