import {tag} from '../assets/studio/model.js';
import {render,findings,summary} from './report.js';
function action(label,fn,status){const b=tag('button',label);b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){status(e.message)}finally{b.disabled=false}};return b}
export async function history(root,api,status,sites,clientSupport){
 root.hidden=false;root.classList.add('intelligence-history');root.replaceChildren(tag(clientSupport?'h2':'h1','Website Intelligence'));
 if(!sites.length){root.append(tag('p','No registered website available.'));return}
 const pick=tag('select');pick.setAttribute('aria-label','Registered website');sites.forEach(s=>pick.add(new Option(s.name,s.id)));root.append(pick);
 const body=tag('section');root.append(body);let generation=0;
 async function load(){
 const generationId=++generation;body.replaceChildren();const site=sites.find(s=>s.id===pick.value);
 if(!clientSupport){const link=tag('a','Analyse registered homepage ↗');link.href='/intelligence/?'+new URLSearchParams({url:site.domain,site:site.id});body.append(link)}
 if(!clientSupport){
 const [schedule]=await api('/rest/v1/intelligence_schedule?select=days,last_attempt,last_status&site_id=eq.'+site.id);
 if(generationId!==generation)return;
 const settings=tag('section',null,'inspection-settings');settings.append(tag('h2','Inspection schedule'));body.append(settings);
 const label=tag('label','Scheduled HTML inspections '),frequency=tag('select');for(const [n,v] of [['Off',0],['Weekly',7],['Every 30 days',30]])frequency.add(new Option(n,v));frequency.value=schedule?.days||0;label.append(frequency);settings.append(label,action('Save interval',async()=>{await api('/rest/v1/intelligence_schedule'+(schedule?'?site_id=eq.'+site.id:''),{method:schedule?'PATCH':'POST',body:JSON.stringify(schedule?{days:+frequency.value}:{site_id:site.id,days:+frequency.value})});await load()},status),tag('p',schedule?.last_attempt?schedule.last_status+' · '+schedule.last_attempt:'No runner attempt recorded.'));
 }
 const rows=await api('/rest/v1/intelligence_reports?select=id,created_at,document,shared&site_id=eq.'+site.id+(clientSupport?'&shared=eq.true&customer_id=eq.'+site.customer:'')+'&order=created_at.desc&limit=30');
 if(generationId!==generation)return;if(!rows.length){const empty=tag('section',null,'report-empty');empty.append(tag('h2','Report history'),tag('p',clientSupport?'Your studio will share completed reports here.':'Run a homepage inspection and save its report to compare observations over time.'));body.append(empty);return}
 const versions=tag('select');versions.setAttribute('aria-label','Audit history');for(const r of rows)versions.add(new Option(r.document.at+' · '+r.document.device,r.id));body.append(versions);
 const view=tag('section');body.append(view);
 function draw(){const ix=versions.selectedIndex,row=rows[ix],r=row.document;const printAll=render(view,r);
 const prior=rows.slice(ix+1).find(x=>x.document.device===r.device&&x.document.url===r.url);
 if(prior){const cmp=tag('section');cmp.append(tag('h3','Previous run · '+prior.document.at));for(const m of r.lab?.readings||[]){const before=prior.document.lab?.readings.find(x=>x.id===m.id);if(before)cmp.append(tag('p',m.name+' · '+before.value.toFixed(2)+' → '+m.value.toFixed(2)+' '+m.unit))}
 const previousPassed=new Set(findings(prior.document).filter(c=>c.state==='Passed').map(c=>c.id));for(const c of findings(r).filter(c=>c.state==='Review'&&previousPassed.has(c.id)))cmp.append(tag('p','New regression · '+c.title));
 const old=new Set(findings(prior.document).filter(c=>c.state==='Review').map(c=>c.id));for(const c of findings(r).filter(c=>c.state==='Passed'&&old.has(c.id)))cmp.append(tag('p','Previously flagged, now passed · '+c.title));view.append(cmp)}
 view.append(action('Print / save PDF',printAll,status));
 if(!clientSupport)view.append(action(row.shared?'Withdraw customer access':'Share with assigned customer',async()=>{if(!confirm('Change customer visibility for this report?'))return;await api('/rest/v1/intelligence_reports?id=eq.'+row.id,{method:'PATCH',body:JSON.stringify({shared:!row.shared})});await load()},status),action('Copy proposal starting scope',()=>navigator.clipboard.writeText(summary(r)),status));
 for(const c of findings(r).filter(c=>c.state==='Review'))view.append(action((clientSupport?'Request help · ':'Assign Care task · ')+c.title,async()=>{if(clientSupport){if(!confirm('Submit a project support request for '+c.title+'?'))return;await clientSupport(c,r);status('Support request stored.')}else{await api('/rest/v1/rpc/intelligence_assign',{method:'POST',body:JSON.stringify({report:row.id,finding_key:c.id})});status('Maintenance task recorded for '+site.name)}},status))}
 versions.onchange=draw;draw()}
 pick.onchange=()=>load().catch(e=>status(e.message));await load()
}
