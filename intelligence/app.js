import {address,inspect,speed,lighthouse} from './engine.js';
import {render,summary} from './report.js';
import {tag,request} from '../assets/studio/model.js';
const $=q=>document.querySelector(q),form=$('#audit'),status=$('#status'),root=$('#report');
const params=new URLSearchParams(location.search);$('#url').value=params.get('url')||'';
let current,runId=0,controller,previousStart=0;
function btn(label,fn){const b=tag('button',label);b.type='button';b.onclick=async()=>{try{await fn()}catch(e){status.textContent=e.message}};return b}
function handoff(r,route){const key='pp-project-draft-v1';const draft=JSON.parse(localStorage.getItem(key)||'{}');
 const text=summary(r);draft.form??={};draft.planner??={};draft.planner.fields??={};
 for(const [obj,field] of [[draft.form,'message'],[draft.planner.fields,'cfgRequirements']]){const prior=obj[field]||'';if(!prior.includes(text)){if((prior+'\n\n'+text).length>3500)throw Error('Your existing brief has insufficient space. Download the report and review your brief first.');obj[field]=[prior,text].filter(Boolean).join('\n\n')}}
 draft.form.website||=r.url;draft.plannerTouched=true;delete draft.attempt;localStorage.setItem(key,JSON.stringify(draft));location.href='/#/'+route}
function show(r){
 current=r;const printAll=render(root,r),actions=tag('div',null,'actions');root.append(actions);
 const work=tag('a','Explore studio work');work.href='/#/work';
 actions.append(btn('Print / save PDF',printAll),btn('Add findings to planner',()=>handoff(r,'plan')),btn('Request help with this report',()=>handoff(r,'contact')),work);
 const site=params.get('site');if(site&&/^[0-9a-f-]{36}$/i.test(site)){const receipt=crypto.randomUUID();
 actions.append(btn('Save privately to Studio',async()=>{const s=JSON.parse(localStorage.getItem('pp-session')||sessionStorage.getItem('pp-session')||'null');if(!s?.access||s.exp<Date.now())throw Error('Sign in with your Studio administrator account.');
 await request('/rest/v1/rpc/intelligence_save',{method:'POST',body:JSON.stringify({receipt,site,report:r})},s.access);status.textContent='Report saved privately. Open Studio Intelligence to share it.'}))}
}
function busy(value){form.querySelector('button').disabled=value;$('#cancel').hidden=!value;$('#file').disabled=value}
$('#cancel').onclick=()=>{runId++;controller?.abort();busy(false);status.textContent='Analysis cancelled.'};
form.onsubmit=async e=>{
 e.preventDefault();let url;try{url=address($('#url').value)}catch(err){status.textContent=err.message;return}
 if(Date.now()-previousStart<5000){status.textContent='Wait a few seconds before starting another run.';return}
 previousStart=Date.now();const id=++runId;controller=new AbortController();busy(true);root.replaceChildren();const device=$('#device').value,lab=$('#psi').checked;
 const r={schema:1,url,device,at:new Date().toISOString(),errors:{},page:null,lab:null};const pending=new Set();
 async function measure(k,label,fn,limit){pending.add(label);const state=()=>{if(id===runId)status.textContent=pending.size?'Running · '+[...pending].join(' and '):'Preparing report…'};state();const c=new AbortController(),cancel=()=>c.abort();const parent=controller.signal;parent.addEventListener('abort',cancel,{once:true});const timer=setTimeout(cancel,limit);
 try{r[k]=await fn(c.signal)}catch(err){r.errors[k]=c.signal.aborted?'Measurement timed out or was interrupted.':err.message}finally{clearTimeout(timer);parent.removeEventListener('abort',cancel);pending.delete(label);state()}}
 await Promise.all([measure('page','HTTPS document inspection',s=>inspect(url,s),24000),lab?measure('lab','Google PageSpeed lab test',s=>speed(url,device,s),95000):null]);
 if(id!==runId)return;busy(false);
 if(!r.page&&!r.lab){status.textContent='No report available. Document inspection: '+r.errors.page+(lab?' · PageSpeed: '+r.errors.lab:'');return}
 show(r);status.textContent=r.errors.page||r.errors.lab?'Partial report · unavailable measurements are identified below.':'Report ready.';
};
$('#file').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>20*1024*1024)throw Error('Choose a Lighthouse JSON export smaller than 20 MiB.');const lab=lighthouse(JSON.parse(await file.text()));show({schema:1,url:address(lab.url),at:lab.at,device:lab.device,lab,page:null,errors:{page:'Imported Lighthouse report.'}});status.textContent='Imported report · measured by your Lighthouse run.'}catch(err){status.textContent=err.message}finally{e.target.value=''}};
const theme=$('#theme');function toggle(dark){document.documentElement.classList.toggle('dark',dark);theme.textContent=dark?'Light theme':'Dark theme'}toggle((localStorage.getItem('pp-intel-theme')|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark');theme.onclick=()=>{toggle(!document.documentElement.classList.contains('dark'));localStorage.setItem('pp-intel-theme',document.documentElement.classList.contains('dark')?'dark':'light')};
