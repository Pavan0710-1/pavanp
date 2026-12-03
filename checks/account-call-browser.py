import asyncio,json,sys,uuid
from datetime import datetime,timezone
from playwright.async_api import async_playwright
base=sys.argv[1];phase=sys.argv[2] if len(sys.argv)>2 else 'after'
messages=[]
users=[{'id':'11111111-1111-4111-8111-111111111111','name':'Pavan Fixture'}, {'id':'22222222-2222-4222-8222-222222222222','name':'Taylor Fixture'}]
async def route(r):
 req=r.request;url=req.url;data=[]
 if 'pp_people' in url:data=users
 if 'pp_messages' in url:
  if req.method=='POST':
   row=req.post_data_json;row.update(id=str(uuid.uuid4()),created_at=datetime.now(timezone.utc).isoformat());messages.append(row);print('SIGNAL',row['kind'],row['sender_id'][:3],flush=True);data=[row]
  else:data=messages
 if 'studio_live' in url:data=[]
 await r.fulfill(status=200,json=data)
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path='/usr/bin/chromium',args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns','--webrtc-ip-handling-policy=default_public_and_private_interfaces'])
  pages=[]
  for i,user in enumerate(users):
   c=await b.new_context(viewport={'width':1280 if i==0 else 390,'height':800 if i==0 else 844},ignore_https_errors=True,permissions=['microphone','camera'],reduced_motion='reduce')
   await c.route('**/*.supabase.co/**',route)
   if '--fixture-media' in sys.argv or '--stalled-media' in sys.argv:
    await c.add_init_script('''window.RTCPeerConnection=class {
     addTrack(){} async createOffer(){return {type:'offer',sdp:'fixture'}} async createAnswer(){return {type:'answer',sdp:'fixture'}}
     async setLocalDescription(d){this.localDescription=d;await this.connect()}
     async setRemoteDescription(d){this.remoteDescription=d;await this.connect()}
     async addIceCandidate(){} async connect(){if(!this.localDescription||!this.remoteDescription)return;this.connectionState='connected';this.iceConnectionState='connected';this.onconnectionstatechange?.();this.oniceconnectionstatechange?.();const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:true});this.stream=stream;this.ontrack?.({streams:[stream],track:stream.getVideoTracks()[0]})}
     close(){this.stream?.getTracks().forEach(t=>t.stop());this.connectionState='closed'}
    }''')
   if '--stalled-media' in sys.argv:
    await c.add_init_script("""RTCPeerConnection.prototype.connect=async function(){};
     const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
     navigator.mediaDevices.getUserMedia=async options=>{const stream=await capture(options);window.qaTracks=stream.getTracks();return stream};
    """)
   await c.add_init_script("sessionStorage.setItem('pp-session',JSON.stringify("+json.dumps(dict(user,access='fixture',email='test@example.test',exp=9999999999999))+"))")
   a=await c.new_page();a.on('console',lambda m: print(m.type,m.text,flush=True) if m.type in ['error','warning'] else None);a.on('pageerror',lambda e: print('ERROR',e,flush=True));a.set_default_timeout(16000);await a.goto(base+'/#/account');await a.locator('[data-tab=people]').click();await a.locator('[data-social-peer]').first.click();pages.append(a)
  a,z=pages
  if phase=='after':
   for path in ['','work','services','about','lab','games','account']:
    await a.goto(base+'/#/'+path);await a.locator('#acctBtn').click();await a.locator('#account-popover').wait_for();await a.keyboard.press('Escape')
   await a.locator('#acctBtn').click();await a.screenshot(path='/workspace/account-menu-after.png');await a.get_by_role('link',name='Messages',exact=True).click();await a.locator('#messageText').fill('Draft stays here')
  else:await a.screenshot(path='/workspace/account-menu-before.png')
  await a.locator('[data-call=audio]').click();await z.locator('[data-call-answer]').wait_for();await z.screenshot(path='/workspace/incoming-'+phase+'.png')
  await z.locator('[data-call-answer]').click()
  if '--stalled-media' in sys.argv:
   # Either peer can detect the timeout first and signal the other to hang up.
   waiters=[asyncio.create_task(page.get_by_text('The call could not connect.',exact=False).wait_for(timeout=45000)) for page in pages]
   done,pending=await asyncio.wait(waiters,return_when=asyncio.FIRST_COMPLETED)
   for task in done:task.result()
   for task in pending:task.cancel()
   failed_page=pages[next(i for i,task in enumerate(waiters) if task in done)]
   assert await failed_page.evaluate("window.qaTracks?.every(track=>track.readyState==='ended')")
   for page in pages:
    await page.wait_for_function("window.qaTracks?.every(track=>track.readyState==='ended')")
    back=page.get_by_role('button',name='Back to conversation')
    if await back.is_visible():await back.click()
    await page.locator('#callStage.on').wait_for(state='hidden')
   assert await a.locator('#messageText').input_value()=='Draft stays here'
   print('PASS stalled call releases media and returns to the retained message draft',flush=True)
   await b.close()
   return
  await a.wait_for_function("document.querySelector('#callStatus').textContent==='Connected'",timeout=30000)
  await z.wait_for_function("document.querySelector('#callStatus').textContent==='Connected'",timeout=30000)
  await a.locator('[data-call-mic]').click();assert await a.locator('[data-call-mic]').get_attribute('aria-pressed')=='true'
  await a.screenshot(path='/workspace/audio-'+phase+'.png')
  await a.locator('[data-call-end]').click();await z.locator('#callStage.on').wait_for(state='hidden')
  if phase=='after':assert await a.locator('#messageText').input_value()=='Draft stays here'
  await z.locator('[data-call=video]').click();await a.locator('[data-call-answer]').click()
  await z.wait_for_function("document.querySelector('#callStatus').textContent==='Connected'",timeout=30000)
  await z.wait_for_function("document.querySelector('#remoteVideo').videoWidth>0",timeout=30000)
  await z.locator('[data-call-camera]').click();assert await z.locator('[data-call-camera]').get_attribute('aria-pressed')=='true'
  await z.screenshot(path='/workspace/video-'+phase+'.png');await z.locator('[data-call-camera]').click()
  await a.locator('[data-call-end]').click();await z.locator('#callStage.on').wait_for(state='hidden')
  await a.locator('[data-call=audio]').click();await z.locator('[data-call-answer]').wait_for();await z.locator('[data-call-end]').click();await a.locator('#callStage.on').wait_for(state='hidden')
  await a.evaluate("() => {window.fixtureGetMedia=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('Fixture denial','NotAllowedError'));}")
  await a.locator('[data-call=audio]').click();await a.get_by_role('button',name='Try again',exact=True).wait_for()
  assert 'permission was denied' in await a.locator('#callStage').inner_text()
  await a.evaluate('() => {navigator.mediaDevices.getUserMedia=window.fixtureGetMedia;}')
  await a.get_by_role('button',name='Try again',exact=True).click();await a.locator('[data-call-end]').click()
  assert await a.locator('#messageText').input_value()=='Draft stays here'
  print('PASS call UI, mute, camera, decline, hang-up, routes and draft preservation. Media mode: '+('fixture' if '--fixture-media' in sys.argv else 'WebRTC'),flush=True)
  await b.close()
asyncio.run(main())
