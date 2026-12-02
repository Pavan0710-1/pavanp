import {tag} from '../assets/studio/model.js';

export async function openToday(root,api,status){
 root.hidden=false;root.replaceChildren(tag('h1','Command Centre'));
 const nav=tag('nav',null,'web-actions');root.append(nav);
 function link(label,path){const a=tag('a',label);a.href=path;return a}
 nav.append(link('Operations & calendar','?operations'),link('CRM','?crm'),link('Enquiries','#requests'),link('Websites and templates','?websites'),link('Care','?care'),link('Visual editor','./'));
 for(const a of nav.querySelectorAll('a[href^="#"]'))a.href='./'+a.getAttribute('href');
 const filters=tag('div',null,'web-actions'),search=tag('input'),type=tag('select');search.type='search';search.placeholder='Search records';search.setAttribute('aria-label','Search operations');type.setAttribute('aria-label','Record type');type.add(new Option('All records',''));const period=tag('select');period.setAttribute('aria-label','Due dates');for(const name of ['All dates','Due or overdue','Next seven days'])period.add(new Option(name,name));filters.append(search,type,period);root.append(filters);
 const scope=tag('p');root.append(scope);const list=tag('section');root.append(list);
 const missing=[],rows=[];
 async function get(table,query){
  try{const all=[];for(let offset=0;;offset+=500){const page=await api('/rest/v1/'+table+'?select='+query+'&limit=500&offset='+offset);all.push(...page);if(page.length<500)return all}}
  catch(e){missing.push(table+' ('+(e.code||'request failed')+')');return []}
 }
 const [projects,enquiries,leads,reminders,websites,tasks,entries,quotes,care,settings,activity,intakes,checks]=await Promise.all([
 get('client_projects','id,customer_id,title,due_on,stage,source_lead&order=id'),get('studio_enquiries','id,contact,status&status=eq.New&order=id'),get('crm_leads','id,title,customer_id,crm_stages!inner(phase),crm_customers!inner(archived)&crm_stages.phase=neq.closed&crm_customers.archived=eq.false&order=id'),get('crm_reminders','id,title,customer_id,due_on&done=eq.false&order=id'),get('studio_websites','id,name&order=id'),get('ops_tasks','*&order=id'),get('client_entries','id,project_id,kind,parent_id,title&order=id'),get('ops_quotes','id,project_id,state,version,valid_until&state=eq.Shared&order=id'),get('studio_website_tasks','id,title,site_id,due_on&done=eq.false&order=id'),get('ops_settings','support_to_task&order=id'),get('crm_activity','id,title,customer_id,created_at&order=created_at.desc,id&created_at=gte.'+new Date(Date.now()-7*86400000).toISOString()),get('client_intake','project_id,revision&order=project_id'),get('care_checks','id,site_id,outcome,checked_at&order=checked_at.desc,id&checked_at=gte.'+new Date(Date.now()-86400000).toISOString())]);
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
 for(const w of websites){const latest=checks.find(c=>c.site_id===w.id);row('Website',w.name+(latest?' · '+latest.outcome+' at '+new Date(latest.checked_at).toLocaleString():''),'?website='+w.id)}
 for(const t of care)row('Maintenance',t.title,'?website='+t.site_id,t.due_on);
 for(const a of activity)row('Recent activity',a.title,'?crm&customer='+a.customer_id);
 const renewalCutoff=new Date(Date.now()+365*86400000).toISOString().slice(0,10);
 const scheduled=await get('infrastructure_records','id,title,kind,due_on,reminder_days,state:attributes->>state&archived=eq.false&due_on=lte.'+renewalCutoff+'&order=due_on,id');
 const {day,withinReminder}=await import('./operations/model.js');
 for(const r of scheduled)if(!['Verified live','Deployed'].includes(r.state)&&withinReminder(r,day()))row('Operations reminder',r.title+' · '+r.kind,'?operations&record='+r.id,r.due_on);
 for(const k of [...new Set(rows.map(r=>r.kind))].sort())type.add(new Option(k,k));
 rows.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.title.localeCompare(b.title));
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Sydney',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const weekEnd=new Date(Date.parse(today+'T00:00:00Z')+7*86400000).toISOString().slice(0,10);
 function inPeriod(r){if(period.value==='All dates')return true;if(!r.date)return false;return period.value==='Due or overdue'?r.date<=today:r.date>=today&&r.date<weekEnd}
 function draw(){list.replaceChildren();const filtered=rows.filter(r=>inPeriod(r)&&(!type.value||r.kind===type.value)&&(r.title+' '+r.kind).toLowerCase().includes(search.value.toLowerCase()));scope.textContent=filtered.length+' matching records · dated work first';
 for(const r of filtered){const line=tag('article',null,'ops-row');line.append(tag('small',r.kind),link(r.title,r.url));if(r.date)line.append(tag('time',r.date));if(r.action)line.append(r.action());list.append(line)}
 if(!filtered.length)list.append(tag('p',missing.length?'No matching records from available sources.':'No matching records.'))}
 search.oninput=type.onchange=period.onchange=draw;draw();
 if(settings.length){const toggle=action(settings[0].support_to_task?'Disable support task automation':'Enable support task automation',async()=>{await mutate('ops_settings?id=eq.true','PATCH',{support_to_task:!settings[0].support_to_task});location.reload()});nav.append(toggle())}
 status(missing.length?'Unavailable sources: '+missing.join(', '):'Today · current operational records');
}
