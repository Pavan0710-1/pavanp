// Run against a local static server with Playwright and Chromium available.
const {chromium}=require('playwright');
const origin=new URL(process.env.PAVANP_TEST_ORIGIN || 'http://127.0.0.1:4481').origin;
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--enable-unsafe-swiftshader']});
 try{
 for(const width of [390,768,1440]){
 const p=await browser.newPage({viewport:{width,height:850},hasTouch:width<1000});
 const errors=[],three=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(r.url().includes('three.min.js'))three.push(r.url())});
 await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await p.goto(origin+'/#/services');await p.locator('#pre').waitFor({state:'hidden'});
 for(const r of ['contact','process','services','work','plan','games'])await p.evaluate(route=>location.hash='#/'+route,r);
 await p.waitForFunction(()=>document.body.dataset.rk==='games');
 await p.goBack();await p.waitForFunction(()=>document.body.dataset.rk==='plan');
 await p.goForward();await p.reload();await p.waitForFunction(()=>document.body.dataset.rk==='games');
 await p.locator('#menuBtn').click();await p.locator('#menuClose').click();
 await p.evaluate(()=>{scrollTo(0,600);location.hash='#/settings'});
 await p.locator('#setTh button').nth(1).click();await p.setViewportSize({width:width+10,height:720});
 await p.evaluate(()=>location.hash='#/games');await p.waitForFunction(()=>document.body.dataset.rk==='games');
 assert.equal(three.length,0);
 await p.locator('.page.on [data-play=bug]').first().click();await p.locator('#bpa').click();await p.locator('#bres').click();await p.locator('#bqx').click();
 if(width===1440){
 await p.evaluate(()=>PPHost.startPacketRun());await p.locator('#ggo').click();await p.locator('#gpa').click();await p.locator('#gres').click();await p.locator('#gx').click();
 assert.equal(three.length,1);
 }
 assert.equal(await p.locator('body').evaluate(n=>n.classList.contains('lock')),false);
 assert.deepEqual(errors,[]);console.log('PASS',width);await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
