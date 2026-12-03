import {tag} from '../assets/studio/model.js';
import {health,historyChart,stamp} from '../assets/studio/care-report.js';

const standardServices=['Website health monitoring','Content updates','Performance reviews','Website backups','Technical support','Minor design changes','Scheduled maintenance'];
const paths={fleet:'?care',plans:'?care&view=plans',setup:'?care&view=setup'};
const sitePath=id=>'?care&site='+encodeURIComponent(id);
const link=(name,href)=>Object.assign(tag('a',name),{href});
const section=title=>{const s=tag('section',null,'care-panel');s.append(tag('h2',title));return s};
const choices=(values,value)=>{const el=tag('select');for(const option of values){const [name,id]=Array.isArray(option)?option:[option,option];el.add(new Option(name,id))}if(value!=null)el.value=value;return el};
function field(label,control){const wrap=tag('label',label);control.setAttribute('aria-label',label);wrap.append(control);return wrap}
function input(type='text',value=''){const el=tag(type==='textarea'?'textarea':'input');if(type!=='textarea')el.type=type;el.value=value??'';return el}
const copy=(label,value)=>tag('p',label+' · '+(value??'Unavailable'));
function indicator(site){
  const state=health(site),badge=tag('span',state,'care-indicator');
  badge.dataset.level=state==='Available'?'ok':state==='Downtime detected'?'down':['Check failed','Check overdue'].includes(state)?'warn':'unknown';
  return badge;
}

export async function lastDeployment(repository){
  const match=/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/?$/.exec(repository);
  if(!match)throw Error('No supported GitHub repository is registered.');
  const base='https://api.github.com/repos/'+match[1]+'/'+match[2]+'/deployments';
  async function read(path){const r=await fetch(path,{credentials:'omit',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('GitHub deployment records unavailable (HTTP '+r.status+').');return r.json()}
  const rows=await read(base+'?per_page=30');
  for(const r of rows.filter(r=>/^(production|github-pages)$/i.test(r.environment)).slice(0,5)){
    const statuses=await read(base+'/'+encodeURIComponent(r.id)+'/statuses?per_page=20');
    const successful=statuses.find(s=>s.state==='success');
    if(successful)return r.environment+' · '+stamp(successful.created_at)+' · '+r.sha.slice(0,8);
  }
  return 'No verified success in the recent production or Pages records checked.';
}

export async function openCare({root,api,status,query}){
  root.classList.add('care');root.hidden=false;
  const rpc=(name,data={})=>api('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(data)});
  async function read(table,params){return api('/rest/v1/'+table+'?'+params)}
  async function all(table,params){
    const rows=[];for(let offset=0;;offset+=400){const part=await read(table,params+'&limit=400&offset='+offset);rows.push(...part);if(part.length<400)return rows}
  }
  function write(table,data,filter=''){return api('/rest/v1/'+table+filter,{method:filter?'PATCH':'POST',body:JSON.stringify(data),headers:{Prefer:'return=minimal'}})}
  function button(label,fn){const b=tag('button',label);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){status(e.message)}finally{b.disabled=false}};return b}
  function form(label,items,fn){
    const f=tag('form',null,'care-form'),b=tag('button',label);b.type='submit';f.append(...items,b);
    f.onsubmit=async e=>{e.preventDefault();if(b.disabled)return;b.disabled=true;try{await fn();await load();status('Changes saved')}catch(err){status(err.message)}finally{b.disabled=false}};return f;
  }
  let sites,plans;
  async function load(){
    [sites,plans]=await Promise.all([rpc('care_overview'),all('care_plans','select=*&order=name,id')]);
    root.replaceChildren(tag('h1','PAVANP Care'));
    const nav=tag('nav');nav.setAttribute('aria-label','Care navigation');nav.append(link('Website health',paths.fleet),link('Maintenance plans',paths.plans),link('Scheduler setup',paths.setup));root.append(nav);
    const active=paths[query.get('view')]||paths.fleet;for(const a of nav.children)if(a.getAttribute('href')===active)a.setAttribute('aria-current','page');
    if(query.has('site')){const site=sites.find(s=>s.site_id===query.get('site'));if(site)await workspace(site);else root.append(tag('p','Website unavailable.'));return}
    if(query.get('view')==='plans'){planManager();return}
    if(query.get('view')==='setup'){await setup();return}
    const [alerts,heartbeat]=await Promise.all([read('care_checks','select=site_id,alert,checked_at&alert=not.is.null&order=checked_at.desc&limit=50'),rpc('care_heartbeat')]);
    const summary=tag('section',null,'fleet-summary');
    for(const [label,count] of [['Registered websites',sites.length],['Available',sites.filter(s=>health(s)==='Available').length],['Downtime detected',sites.filter(s=>s.outage).length],['Monitoring off',sites.filter(s=>health(s)==='Monitoring off').length]]){
      const metric=tag('div');metric.append(tag('span',label),tag('strong',String(count)));summary.append(metric);
    }
    root.append(summary,copy('Last scheduler contact',stamp(heartbeat)));
    const block=section('Website health'),search=input('search'),filter=choices(['All websites','Needs attention','Monitoring off','Available']);
    const controls=tag('div',null,'care-actions');controls.append(field('Find website',search),field('Filter',filter));block.append(controls);
    const scroll=tag('div',null,'care-scroll');block.append(scroll);root.append(block);
    function fleet(){
      const table=tag('table'),head=table.createTHead().insertRow();
      for(const label of ['Website','Health','Last check','Response','Open tasks','Last content backup'])head.append(tag('th',label));
      const body=table.createTBody();
      for(const s of sites){
        const h=health(s),attention=!!(s.open_tasks||s.outage||s.broken?.length||['Check overdue','Check failed','Unverified'].includes(h)||(s.tls_until&&Date.parse(s.tls_until)<Date.now()+30*86400000)||(s.expiry&&Date.parse(s.expiry)<Date.now()+30*86400000));
        if(!s.name.toLowerCase().includes(search.value.toLowerCase())||(filter.value==='Needs attention'?!attention:filter.value!=='All websites'&&filter.value!==h))continue;
        const row=body.insertRow();row.insertCell().append(link(s.name,sitePath(s.site_id)));row.insertCell().append(indicator(s));for(const v of [stamp(s.checked_at),s.ms==null?'—':s.ms+' ms',s.open_tasks,stamp(s.backup)])row.insertCell().textContent=v;
      }
      scroll.replaceChildren(table);if(!body.rows.length)scroll.append(tag('p','No matching websites.'));
    }search.oninput=filter.onchange=fleet;fleet();
    const feed=section('Maintenance alerts');
    if(!alerts.length)feed.append(tag('p','No recorded downtime or recovery alerts.'));
    for(const a of alerts){const p=tag('p',stamp(a.checked_at)+' · '+a.alert+' · ');p.append(link(sites.find(s=>s.site_id===a.site_id)?.name||'Website',sitePath(a.site_id)));feed.append(p)}root.append(feed);
  }
  async function setup(){
    const panel=section('Scheduled runner'),beat=await rpc('care_heartbeat');panel.append(copy('Last contact',stamp(beat)),tag('p','Approve exact public hostnames in the GitHub Actions variable CARE_HOSTS. Store the generated token in the repository secret CARE_RUNNER_TOKEN. Enable an interval on each website.'),
      link('Open repository Actions settings','https://github.com/Pavan0710-1/pavanp/settings/secrets/actions'),tag('p','The hourly workflow checks up to eight due websites. GitHub can delay runs.'));
    const slot=tag('div');panel.append(button('Generate or replace runner token',async()=>{
      if(!confirm('Replace the runner credential? Update the GitHub secret before the next check.'))return;
      const value=await rpc('care_rotate'),out=input('password',value);out.readOnly=true;out.autocomplete='off';
      slot.replaceChildren(field('Runner token · copy once',out),button('Copy token',async()=>{await navigator.clipboard.writeText(out.value);slot.replaceChildren(tag('p','Copied. Save the token in GitHub Actions secrets.'))}));
    }),slot);root.append(panel);
  }
  function planManager(){
    const panel=section('Plan catalogue'),picker=choices([['Create a plan',''],...plans.map(p=>[p.name,p.id])]),editor=tag('div');
    panel.append(field('Maintenance plan',picker),editor);root.append(panel);
    function draw(){
      const p=plans.find(p=>p.id===picker.value),name=input('text',p?.name),price=input('number',p?.monthly_aud),kind=choices(['Illustrative','Approved'],p?.price_kind),limits=input('textarea',p?.limits),services=input('textarea',(p?.services||[]).join('\n'));
      name.required=true;name.maxLength=100;price.min=0;price.step='.01';limits.maxLength=2000;services.placeholder=standardServices.join('\n');
      editor.replaceChildren(form(p?'Update plan':'Create plan',[field('Plan name',name),field('Monthly AUD · optional',price),field('Price approval',kind),field('Included services · one per line',services),field('Maintenance limits',limits)],()=>write('care_plans',{name:name.value.trim(),monthly_aud:price.value===''?null:Number(price.value),price_kind:kind.value,services:services.value.split('\n').map(v=>v.trim()).filter(Boolean),limits:limits.value},p?'?id=eq.'+p.id:'')));
    }picker.onchange=draw;draw();
  }
  async function workspace(s){
    const id=s.site_id,filter='site_id=eq.'+id;
    const [configs,history,tasks,projects]=await Promise.all([read('care_sites','select=*&'+filter),read('care_checks','select=*&'+filter+'&target=eq.'+encodeURIComponent(s.domain)+'&order=checked_at.desc,id.desc&limit=90'),
      all('studio_website_tasks','select=*&'+filter+'&kind=eq.task&order=done,due_on.asc.nullslast,id'),read('client_projects','select=id,title,customer_id&website_id=eq.'+id+'&order=title')]);
    const cfg=configs[0]||{},grid=tag('div',null,'care-grid'),h=section(s.name),backup=section('Recovery & releases');
    h.append(indicator(s),copy('Observed',stamp(s.checked_at)),copy('Homepage',s.detail),copy('HTTP status',s.http),copy('HTTPS sample duration',s.ms==null?null:s.ms+' ms'),
      copy('Verified TLS expiry',stamp(s.tls_until)),copy('Registrar expiry',s.expiry?s.expiry+' · '+cfg.expiry_source:null),
      copy('Broken links',s.links?s.broken.length+' confirmed / '+s.links+' sampled':'No links sampled'));
    for(const [label,value] of [['Certificate',s.tls_until],['Domain registration',s.expiry]]){if(value&&Date.parse(value)<Date.now()+30*86400000)h.append(tag('strong',label+' · review expiry '+value.slice(0,10)))}
    if(s.broken?.length)h.append(tag('p',s.broken.join(' · ')));
    h.append(historyChart(history));backup.append(copy('Last content publication',stamp(s.updated)),copy('Latest stored content snapshot',stamp(s.backup)),
      copy('Source-code backup','No independent backup verified'),copy('Database backup','No database backup evidence connected'));
    if(s.adapter!=='registered')backup.append(link('Content snapshots, export and restore','?website='+id+'&section=backups'));
    else backup.append(tag('p','Content snapshots require a connected editor.'));
    backup.append(link('Website versions and settings','?website='+id));
    const deploy=tag('p','Last successful deployment · not checked');backup.append(deploy,button('Check GitHub deployments',async()=>{deploy.textContent='Last verified success · '+await lastDeployment(s.repository)}));
    grid.append(h,backup);root.append(grid);
    const settings=section('Maintenance settings'),frequency=choices([['Off','0'],...([1,6,12,24,168].map(n=>['Every '+n+' hours',String(n)]))],String(s.hours)),plan=choices([['No plan',''],...plans.map(p=>[p.name,p.id])],cfg.plan_id),expiry=input('date',s.expiry),source=input('text',cfg.expiry_source);
    source.maxLength=300;settings.append(form('Save settings',[field('Monitoring interval',frequency),field('Assigned plan',plan),field('Verified domain expiry',expiry),field('Registrar evidence or reference',source)],()=>rpc('care_config',{site:id,frequency:Number(frequency.value),plan:plan.value||null,domain_expiry:expiry.value||null,evidence:source.value})));
    root.append(settings);
    const work=section('Maintenance work'),open=tasks.filter(t=>!t.done),closed=tasks.filter(t=>t.done);
    for(const t of open){const entry=tag('details',null,'care-record');entry.append(tag('summary',(t.care_issue?'Issue · ':'')+t.priority+' · '+t.title+(t.due_on?' · due '+t.due_on:'')));entry.append(taskForm(id,t));work.append(entry)}
    if(!open.length)work.append(tag('p','No open maintenance tasks.'));
    const create=tag('details');create.append(tag('summary','Add task or issue'),taskForm(id));work.append(create);root.append(work);
    const timeline=section('Completed maintenance');
    for(const t of closed){timeline.append(copy(t.title,stamp(t.completed_at)),tag('p',t.resolution||'No resolution note recorded.'))}if(!closed.length)timeline.append(tag('p','No completed work recorded.'));root.append(timeline);
    if(projects.length){const customers=section('Client reports & support');for(const p of projects)customers.append(link(p.title,'/studio-admin/client-space.html?customer='+p.customer_id+'&project='+p.id+'&section=care'));root.append(customers)}
  }
  function taskForm(site,t){
    const title=input('text',t?.title),priority=choices(['Low','Normal','High','Urgent'],t?.priority||'Normal'),due=input('date',t?.due_on),repeat=input('number',t?.repeat_days??0),kind=choices(['Task','Issue'],t?.care_issue?'Issue':'Task'),lines=input('textarea',Object.keys(t?.checklist||{}).join('\n')),note=input('textarea',t?.resolution),shared=input('textarea',t?.client_summary);
    title.required=true;title.maxLength=240;repeat.min=0;repeat.max=366;repeat.required=true;note.maxLength=2000;shared.maxLength=1000;
    const fields=[field('Task title',title),field('Type',kind),field('Priority',priority),field('Deadline',due),field('Repeat after completion (days, 0 for once)',repeat),field('Checklist · one item per line',lines)];
    const checks=new Map();for(const [label,done] of Object.entries(t?.checklist||{})){const box=input('checkbox');box.checked=done;checks.set(label,box);fields.push(field(label,box))}
    const state=choices(['Open','Complete']);fields.push(field('Private resolution notes',note),field('Customer report summary · optional',shared));if(t)fields.push(field('Status',state));
    return form(t?'Save work':'Create work',fields,()=>{
      const checklist=Object.fromEntries(lines.value.split('\n').map(s=>s.trim()).filter(Boolean).map(s=>[s,checks.get(s)?.checked||false]));
      return write('studio_website_tasks',{title:title.value.trim(),priority:priority.value,due_on:due.value||null,repeat_days:Number(repeat.value),care_issue:kind.value==='Issue',checklist,resolution:note.value,client_summary:shared.value,done:state.value==='Complete',...(t?{}:{site_id:site})},t?'?id=eq.'+t.id:'');
    });
  }
  try{await load();status('PAVANP Care')}catch(e){if(['42P01','PGRST205','PGRST202'].includes(e.code))status('Care requires database migration 012. Open the Care setup guide in the repository.');else throw e}
}
