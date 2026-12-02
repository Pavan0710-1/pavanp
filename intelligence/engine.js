export const inspector='https://pavanp.vercel.app/api/intelligence';
export function address(input){
 const text=input.trim();const url=new URL(text.includes('://')?text:'https://'+text);
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||!/^([a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}$/i.test(url.hostname)||/\.(internal|localhost|local|arpa|onion|invalid)$/i.test(url.hostname)||url.href.length>2048||/[\\\s]/.test(text))throw Error('Enter a public HTTPS hostname or page without a query, login or custom port.');
 return url.href;
}
async function get(url,signal){
 const r=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
 if(!r.ok){let message;try{message=(await r.json()).error}catch{}throw Error(typeof message==='string'?message:r.status===429?'Provider quota or capacity reached. Try again later.':'Provider returned HTTP '+r.status+'.')}
 return r.json();
}
export async function inspect(url,signal){return get(inspector+'?'+new URLSearchParams({url}),signal)}
const metrics=[
 ['largest-contentful-paint','Largest contentful paint','ms','When the main visible content appears.'],
 ['first-contentful-paint','First contentful paint','ms','When the first text or image appears.'],
 ['total-blocking-time','Total blocking time','ms','Time long tasks held up the main thread during loading.'],
 ['cumulative-layout-shift','Cumulative layout shift','','Unexpected movement during the measured load.'],
 ['server-response-time','Document response','ms','Lighthouse estimate for the main document response.'],
 ['bootup-time','JavaScript startup','ms','Time spent evaluating scripts.']
];
const tests=[
 ['label','Accessibility','Give each form control a programmatic name.'],['color-contrast','Accessibility','Increase contrast between text and its background.'],
 ['button-name','Accessibility','Provide a meaningful accessible name for each button.'],['target-size','Mobile','Increase the size or separation of small touch targets.'],
 ['image-alt','Accessibility','Describe informative images.'],['link-name','Accessibility','Give links descriptive names.'],
 ['render-blocking-insight','Performance','Review resources delaying the initial render.'],['image-delivery-insight','Performance','Serve appropriately sized images.'],
 ['use-cache-insight','Performance','Review cache lifetimes for repeat visits.'],['unused-javascript','Performance','Defer or remove unnecessary JavaScript.']
];
export function lighthouse(lhr,experience){
 if(lhr?.runtimeError||!lhr?.audits||!lhr.fetchTime||!lhr.finalDisplayedUrl&&!lhr.finalUrl)throw Error('Lighthouse did not complete a usable run.');
 if(lhr.audits['http-status-code']?.score===0)throw Error('Lighthouse received an unsuccessful document status.');
 const readings=metrics.flatMap(([id,name,unit,help])=>Number.isFinite(lhr.audits[id]?.numericValue)?[{id,name,unit,help,value:lhr.audits[id].numericValue}]:[]);
 const scores=Object.entries(lhr.categories||{}).filter(([k,v])=>['performance','accessibility','seo','best-practices'].includes(k)&&Number.isFinite(v.score)).map(([id,v])=>({id,name:v.title,score:Math.round(v.score*100)}));
 const checks=tests.flatMap(([id,category,action])=>{const a=lhr.audits[id];if(!a||a.score==null)return [];return [{id,category,title:a.title,state:a.score===1?'Passed':'Review',priority:'High',evidence:a.displayValue||('Lighthouse audit score '+a.score),effort:'Requires inspection',action}]});
 const field=Object.entries(experience?.metrics||{}).filter(([k,v])=>['LARGEST_CONTENTFUL_PAINT_MS','INTERACTION_TO_NEXT_PAINT','INTERACTION_TO_NEXT_PAINT_MS','CUMULATIVE_LAYOUT_SHIFT_SCORE'].includes(k)&&Number.isFinite(v.percentile)).map(([name,v])=>({name,value:v.percentile,category:v.category}));
 return {at:lhr.fetchTime,url:lhr.finalDisplayedUrl||lhr.finalUrl,device:lhr.configSettings?.formFactor||'Unknown',version:lhr.lighthouseVersion,readings,scores,checks,field,fieldScope:experience?.id};
}
export async function speed(url,device,signal){
 const endpoint=new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
 endpoint.searchParams.set('url',url);endpoint.searchParams.set('strategy',device);
 for(const c of ['performance','accessibility','seo','best-practices'])endpoint.searchParams.append('category',c);
 const data=await get(endpoint,signal);return lighthouse(data.lighthouseResult,data.loadingExperience);
}
