import {tag} from '../assets/studio/model.js';
import {health} from '../assets/studio/care-report.js';

export async function openToday(root,api,status){
 root.hidden=false;root.classList.add('today-workspace');
 const head=tag('header'),date=tag('time',new Intl.DateTimeFormat('en-AU',{dateStyle:'full',timeZone:'Australia/Sydney'}).format(new Date()));
 head.append(date,tag('h1','Today'));root.replaceChildren(head);
 function link(label,path){const a=tag('a',label);a.href=path;return a}
 const metrics=tag('div',null,'today-metrics'),pulse=tag('section',null,'today-pulse');
 const context=tag('div',null,'today-context'),attention=tag('section',null,'today-attention');
 const fleet=tag('section',null,'today-fleet');context.append(attention,pulse);root.append(metrics,context,fleet);
 const nav=tag('div',null,'web-actions today-actions');
 nav.append(link('Add customer','?crm&create=customer'),link('Create project','client-space.html?create=project'),link('Open visual editor','./'));
 root.append(tag('h2','Work queue'));
 const filters=tag('div',null,'web-actions'),search=tag('input'),type=tag('select');search.type='search';search.placeholder='Search records';search.setAttribute('aria-label','Search operations');type.setAttribute('aria-label','Record type');type.add(new Option('All records',''));const period=tag('select');period.setAttribute('aria-label','Due dates');for(const name of ['All dates','Due or overdue','Next seven days'])period.add(new Option(name,name));filters.append(search,type,period);root.append(filters);
 const scope=tag('p');root.append(scope);const list=tag('section');root.append(list);
 const missing=[],failed=new Set(),rows=[];
 async function get(table,query){
  try{const all=[];for(let offset=0;;offset+=500){const page=await api('/rest/v1/'+table+'?select='+query+'&limit=500&offset='+offset);all.push(...page);if(page.length<500)return all}}
  catch(e){failed.add(table);missing.push(table+' ('+(e.code||'request failed')+')');return []}
 }
 const [projects,enquiries,leads,reminders,websites,tasks,entries,quotes,care,settings,activity,intakes,fleetRows]=await Promise.all([
 get('client_projects','id,customer_id,title,due_on,stage,source_lead&order=id'),get('studio_enquiries','id,contact,status&status=eq.New&order=id'),get('crm_leads','id,title,customer_id,crm_stages!inner(phase),crm_customers!inner(archived)&crm_stages.phase=neq.closed&crm_customers.archived=eq.false&order=id'),get('crm_reminders','id,title,customer_id,due_on&done=eq.false&order=id'),get('studio_websites','id,name&order=id'),get('ops_tasks','*&order=id'),get('client_entries','id,project_id,kind,parent_id,title&order=id'),get('ops_quotes','id,project_id,state,version,valid_until&state=eq.Shared&order=id'),get('studio_website_tasks','id,title,site_id,due_on&done=eq.false&order=id'),get('ops_settings','support_to_task&order=id'),get('crm_activity','id,title,customer_id,created_at&order=created_at.desc,id&created_at=gte.'+new Date(Date.now()-7*86400000).toISOString()),get('client_intake','project_id,revision&order=project_id'),
 api('/rest/v1/rpc/care_overview',{method:'POST',body:'{}'}).catch(()=>{missing.push('Website health');return null})]);
 fleet.append(link('Website health','?care'));
 if(!fleetRows)fleet.append(tag('small','Monitoring data unavailable.'));
 else if(!fleetRows.length)fleet.append(tag('small','No websites registered for Care.'));
 else{
   const counts=new Map();
   for(const site of fleetRows){const state=health(site);counts.set(state,(counts.get(state)||0)+1)}
   for(const [state,count] of counts)fleet.append(tag('span',count+' '+state.toLowerCase()));
 }
 const map=new Map(projects.map(p=>[p.id,p]));
 const workspace=p=>'client-space.html?customer='+p.customer_id+'&project='+p.id;
 function row(kind,title,url,date,action){rows.push({kind,title,url,date,action})}
 async function mutate(path,method,data){await api('/rest/v1/'+path,{method,body:JSON.stringify(data)})}
 function action(text,fn){return ()=>{const b=tag('button',text);b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){status(e.message);b.disabled=false}};return b}}
 for(const e of enquiries)row('New enquiry',e.contact,'./#request='+e.id);
 for(const l of leads.filter(l=>!projects.some(p=>p.source_lead===l.id)))row('Lead',l.title,'?crm&customer='+l.customer_id,null,action('Convert to project',async()=>{if(!confirm('Create or open the project for '+l.title+'?'))return location.reload();const id=await api('/rest/v1/rpc/ops_convert',{method:'POST',body:JSON.stringify({lead:l.id})});location.href=workspace({customer_id:l.customer_id,id})}));
 for(const p of projects)row('Project',p.title+' · '+p.stage,workspace(p),p.due_on,action('Prepare launch checklist',async()=>{await mutate('rpc/ops_prepare_launch','POST',{project:p.id});location.reload()}));
 for(const x of intakes){const p=map.get(x.project_id);if(p)row('Onboarding',p.title+' · saved brief v'+x.revision,workspace(p)+'&section=brief')}
 for(const x of reminders)row('Reminder',x.title,'?crm&customer='+x.customer_id,x.due_on);
 for(const x of quotes){const p=map.get(x.project_id);if(p)row('Awaiting quote response',p.title+' · v'+x.version,workspace(p)+'&section=quotes',x.valid_until)}
 const resolved=new Set(entries.filter(e=>['Approval','Resolution','Completed'].includes(e.kind)).map(e=>e.parent_id));
 for(const e of entries){const p=map.get(e.project_id);if(p&&!resolved.has(e.id)&&['Preview','Support'].includes(e.kind))row(e.kind==='Preview'?'Approval needed':'Open support',p.title+' · '+e.title,workspace(p)+'&section='+(e.kind==='Preview'?'review':'support'))}
 for(const t of tasks.filter(t=>!t.done)){const p=map.get(t.project_id);if(p)row(t.source+' task',p.title+' · '+t.title,workspace(p)+'&section=delivery',t.due_on,action('Mark done',async()=>{await mutate('ops_tasks?id=eq.'+t.id,'PATCH',{done:true});location.reload()}))}
 for(const w of websites){const latest=fleetRows?.find(c=>c.site_id===w.id);row('Website',w.name+(latest?' · '+health(latest):''),'?website='+w.id)}
 for(const t of care)row('Maintenance',t.title,'?website='+t.site_id,t.due_on);
 for(const a of activity)row('Recent activity',a.title,'?crm&customer='+a.customer_id);
 const invoices=await get('finance_invoices','project_id,number,total_cents,paid_cents,due_on&state=eq.Issued&order=id');
 for(const i of invoices){const p=map.get(i.project_id);if(p&&i.paid_cents<i.total_cents)row('Invoice balance due',p.title+' · invoice '+i.number,workspace(p)+'&section=invoices',i.due_on)}
 const renewalCutoff=new Date(Date.now()+365*86400000).toISOString().slice(0,10);
 const scheduled=await get('infrastructure_records','id,title,kind,due_on,reminder_days,state:attributes->>state&archived=eq.false&due_on=lte.'+renewalCutoff+'&order=due_on,id');
 const {day,withinReminder}=await import('./operations/model.js');
 for(const r of scheduled)if(!['Verified live','Deployed'].includes(r.state)&&withinReminder(r,day()))row('Operations reminder',r.title+' · '+r.kind,'?operations&record='+r.id,r.due_on);
 for(const k of [...new Set(rows.map(r=>r.kind))].sort())type.add(new Option(k,k));
 rows.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.title.localeCompare(b.title));
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Sydney',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const weekEnd=new Date(Date.parse(today+'T00:00:00Z')+7*86400000).toISOString().slice(0,10);
 function inPeriod(r){if(period.value==='All dates')return true;if(!r.date)return false;return period.value==='Due or overdue'?r.date<=today:r.date>=today&&r.date<weekEnd}
 function metric(label,items,source,kind,path){
   const item=path?link('',path):tag('button');item.className='today-metric';
   item.append(tag('span',label),tag('strong',failed.has(source)?'—':String(items.length)),tag('small',failed.has(source)?'Source unavailable':''));
   if(!path&&!Array.from(type.options).some(o=>o.value===kind))type.add(new Option(kind,kind));
   if(!path)item.onclick=()=>{search.value='';period.selectedIndex=0;type.value=kind;draw();filters.scrollIntoView({block:'center'})};
   metrics.append(item);
 }
 metric('Projects',projects,'client_projects','Project','client-space.html');
 metric('New enquiries',enquiries,'studio_enquiries','New enquiry','./#requests');
 metric('Shared quotations',quotes,'ops_quotes','Awaiting quote response');
 metric('Design approvals',rows.filter(r=>r.kind==='Approval needed'),failed.has('client_projects')?'client_projects':'client_entries','Approval needed');
 const deadlines=rows.filter(r=>r.date&&r.date<weekEnd);
 attention.append(tag('h2','On the calendar'),tag('small','Overdue and due in the next seven days'));
 for(const row of deadlines.slice(0,4)){const a=link(row.title,row.url);a.append(tag('time',row.date));attention.append(a)}
 if(!deadlines.length)attention.append(tag('p',missing.length?'No deadlines in the available records.':'No deadlines due this week.'));
 pulse.append(tag('h2','Customer activity'),tag('small','Recorded events over seven days'));
 if(failed.has('crm_activity'))pulse.append(tag('p','Activity history unavailable.'));
 else{
   const format=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Sydney'}),counts=new Map();
   for(let i=6;i>=0;i--){const date=new Date(Date.parse(today+'T12:00:00Z')-i*86400000);counts.set(date.toISOString().slice(0,10),0)}
   for(const event of activity){const key=format.format(new Date(event.created_at));if(counts.has(key))counts.set(key,counts.get(key)+1)}
   const chart=tag('div',null,'activity-bars');const max=Math.max(1,...counts.values());
   for(const [key,n] of counts){const col=tag('div'),bar=tag('i'),weekday=new Intl.DateTimeFormat('en-AU',{weekday:'short',timeZone:'UTC'}).format(new Date(key));
     col.title=key+' · '+n+' events';col.setAttribute('aria-label',col.title);bar.style.height=(n/max*54)+'px';col.append(tag('b',String(n)),bar,tag('small',weekday));chart.append(col)}
   if([...counts.values()].some(n=>n>0))pulse.append(chart);else pulse.append(tag('p','No customer activity recorded this week.'),link('Open customer directory','?crm&section=customers'));
 }
 function draw(offset=0){list.replaceChildren();const filtered=rows.filter(r=>inPeriod(r)&&(!type.value||r.kind===type.value)&&(r.title+' '+r.kind).toLowerCase().includes(search.value.toLowerCase()));scope.textContent=filtered.length+' matching records · dated work first';
 const pageSize=30;
 for(const r of filtered.slice(offset,offset+pageSize)){const line=tag('article',null,'ops-row');line.append(tag('small',r.kind),link(r.title,r.url));if(r.date)line.append(tag('time',r.date));if(r.date&&r.date<today)line.classList.add('past-due');if(r.action)line.append(r.action());list.append(line)}
 if(filtered.length>pageSize){
   scope.textContent=(offset+1)+'–'+Math.min(offset+pageSize,filtered.length)+' of '+filtered.length+' matching records';
   const controls=tag('div',null,'web-actions');
   for(const [name,next] of [['Previous',offset-pageSize],['Next',offset+pageSize]]){
     const button=tag('button',name);button.disabled=next<0||next>=filtered.length;button.onclick=()=>{draw(next);scope.tabIndex=-1;scope.focus()};controls.append(button)
   }
   list.append(controls);
 }
 if(!filtered.length)list.append(tag('p',missing.length?'No matching records from available sources.':'No matching records.'))}
 search.oninput=type.onchange=period.onchange=()=>draw();draw();
 root.append(tag('h2','Quick actions'),nav);
 if(settings.length){const toggle=action(settings[0].support_to_task?'Disable support task automation':'Enable support task automation',async()=>{await mutate('ops_settings?id=eq.true','PATCH',{support_to_task:!settings[0].support_to_task});location.reload()});nav.append(toggle())}
 status(missing.length?'Unavailable sources: '+missing.join(', '):'Today · current operational records');
}
