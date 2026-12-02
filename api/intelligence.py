"""Vercel function. GET-only and public; never forwards browser credentials."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from monitoring.intelligence import audit,validate
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlsplit,parse_qs
from collections import OrderedDict,deque
import json,time,threading
import http.client

cache=OrderedDict()
starts=deque()
lock=threading.Lock()
slots=threading.BoundedSemaphore(2)
class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.connection.settimeout(6)
        def send(code,obj):
            body=json.dumps(obj).encode()
            self.send_response(code);self.send_header('Content-Type','application/json');self.send_header('Access-Control-Allow-Origin','*')
            self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
        try:
            url=parse_qs(urlsplit(self.path).query,max_num_fields=1).get('url',[''])[0];validate(url)
        except ValueError:return send(400,{'error':'Use a public HTTPS page without credentials, a custom port, query or fragment.'})
        now=time.monotonic()
        with lock:
            entry=cache.get(url)
            if entry and now-entry[0]<600:return send(200,entry[1])
            while starts and starts[0]<now-60:starts.popleft()
            if len(starts)>=12 or not slots.acquire(False):return send(429,{'error':'Analysis capacity reached. Please retry in a minute.'})
            starts.append(now)
        try:
            data=audit(url)
            with lock:
                cache[url]=(now,data)
                if len(cache)>64:cache.popitem(last=False)
            send(200,data)
        except TimeoutError:send(504,{'error':'The website did not respond within the analysis time limit.'})
        except AssertionError:send(422,{'error':'The supplied website returned malformed HTML.'})
        except ValueError as e:send(422,{'error':str(e)[:200]})
        except (OSError,http.client.HTTPException):send(502,{'error':'The public HTTPS page could not be reached or verified.'})
        finally:slots.release()
