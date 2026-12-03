import {el,input,select,label,button} from './ui.js';
import {extensions,aud,defaults,planned} from './catalog.js';
import {editor} from './editor.js';

const rpc=(api,name,args)=>api('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(args)});
const get=(api,table,query)=>api('/rest/v1/'+table+'?'+query);
const insert=(api,table,data)=>api('/rest/v1/'+table,{method:'POST',body:JSON.stringify(data)});
function feedback(root){
  const status=el('p');status.setAttribute('role','status');root.append(status);
  return (caption,fn)=>button(caption,async event=>{
    const b=event.currentTarget;b.disabled=true;status.textContent='';
    try{status.textContent=await fn()||''}catch(error){status.textContent=error.message}finally{b.disabled=false}
  });
}
function details(parent,title){const d=el('details');d.append(el('summary',title));parent.append(d);return d}
function check(parent,title,value){const node=input('checkbox');node.checked=value;parent.append(label(title,node));return node}
function link(text,href){const a=el('a',text);a.href=href;return a}

async function inbox(root,api,i,operate,offset=0) {
  const [records,report]=await Promise.all([
    get(api,'connect_records','installation=eq.'+i.id+'&order=created_at.desc,id.desc&limit=50&offset='+offset),
    rpc(api,'connect_report',{target:i.id})]);
  const metric=i.kind==='booking'?' · '+report.upcoming+' upcoming appointments':i.kind==='calculator'?' · '+aud(report.estimated_cents)+' in indicative estimates over 30 days':'';
  root.append(el('h3','Business activity'),el('p',report.total+' requests · '+report.month+' in the last 30 days'+metric));
  if(offset>0 || offset+50<report.total){
    const nav=el('div',undefined,'cx-actions'),go=feedback(nav);
    for(const [text,start] of [['Earlier page',offset-50],['More records',offset+50]]){
      if(start>=0&&start<report.total)nav.append(go(text,async()=>{root.replaceChildren();await inbox(root,api,i,operate,start)}));
    }
    root.append(nav);
  }
  for(const r of records){
    const d=details(root,(r.payload.name||r.snapshot.title)+' · '+r.status+' · '+new Date(r.created_at).toLocaleDateString());
    const content=el('dl');
    const pairs=i.kind==='form'?r.snapshot.fields.filter(f=>Object.hasOwn(r.payload.answers,f.id)).map(f=>[f.label,r.payload.answers[f.id]]):[['Name',r.payload.name],['Email',r.payload.email]];
    if(i.kind==='calculator'){
      for(const item of r.snapshot.items)if(Number(r.payload.quantities[item.id]))pairs.push([item.label,r.payload.quantities[item.id]]);
      pairs.push(['Indicative estimate',aud(r.amount_cents)]);
    }
    if(i.kind==='booking')pairs.push(['Service',r.snapshot.items.find(x=>x.id===r.payload.service)?.label],['Staff',r.staff],['Time',new Date(r.starts_at).toLocaleString('en-AU',{timeZone:r.snapshot.zone})+' '+r.snapshot.zone]);
    for(const [k,v] of pairs){
      const dd=el('dd');
      if(v && typeof v==='object' && typeof v.text==='string'){
        dd.append(button('Download '+v.name,()=>{
          const url=URL.createObjectURL(new Blob([v.text],{type:'application/octet-stream'}));
          const a=link('Download',url);a.download=v.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        }));
      }else dd.textContent=String(v??'');
      content.append(el('dt',k),dd);
    }
    d.append(content);
    const action=feedback(d);
    const reload=async()=>{root.replaceChildren();await inbox(root,api,i,operate,offset)};
    if(operate){
      const commands=r.status==='Received'?['Reviewed']:r.status==='Requested'?['Confirmed','Cancelled']:r.status==='Confirmed'?['Cancelled']:[];
      for(const decision of commands)d.append(action(decision,async()=>{await rpc(api,'connect_action',{record:r.id,decision});await reload()}));
      if(['Confirmed','Requested'].includes(r.status)){
        const when=input('datetime-local'),worker=select(i.settings.staff.map(s=>[s.id,s.label]),r.staff);
        d.append(label('New time (your device time zone)',when),label('Staff',worker),action('Reschedule',async()=>{
          if(!when.value)throw Error('Choose a new time.');
          await rpc(api,'connect_action',{record:r.id,decision:'Reschedule',new_slot:new Date(when.value).toISOString(),new_worker:worker.value});await reload();
        }));
      }
    }
    const events=el('div');d.append(events);
    d.addEventListener('toggle',async()=>{
      if(!d.open)return;
      try{
        const rows=await get(api,'connect_events','record_id=eq.'+r.id+'&order=id.desc');
        events.replaceChildren();
        for(const e of rows){
          events.append(el('p',e.action+' · '+e.state+' · '+e.attempts+' attempt(s)'));
          if(operate && e.state==='Failed')events.append(action('Retry workflow',async()=>{await rpc(api,'connect_retry',{event_id:e.id});await reload()}));
        }
      }catch(e){events.textContent=e.message}
    });
  }
}
function configure(root,api,ctx,i,kind){
  const {admin,site,project,presets,reload}=ctx;
  const getConfig=editor(root,kind,i?.settings||defaults(kind),{presets});
  const active=check(root,'Enabled for public embeds',i?.enabled||false);
  const permissions=select(['none','read','operate','configure'],i?.access_level||'read');
  if(admin)root.append(label('Client access',permissions));else active.disabled=true;
  const follow=check(root,'Create a project follow-up task',i?.follow_up||false);
  const notice=check(root,'Notify business in Client Space',i?.notify??true);
  const action=feedback(root);
  root.append(action('Save configuration',async()=>{
    const projectId=i?i.project_id:project.value||null;
    if(!projectId && follow.checked)throw Error('Choose a linked project for follow-up tasks.');
    await rpc(api,'connect_save',{site,project:projectId,extension:kind,config:getConfig(),active:active.checked,permissions:permissions.value,task:follow.checked,notice:notice.checked,target:i?.id||null,expected:i?.revision||0});
    await reload();
  }));
  if(admin){
    const name=input();root.append(label('Reusable preset name',name),action('Save preset',async()=>{
      if(!name.value.trim())throw Error('Name the preset.');
      await insert(api,'connect_presets',{kind,name:name.value.trim(),settings:getConfig()});await reload();
    }));
  }
}
async function installation(root,api,i,ctx){
  const d=details(root,i.settings.title+' · '+(i.enabled?'Enabled':'Disabled')+' · v'+i.version);
  const body=el('div');d.append(body);let loaded=false;
  d.addEventListener('toggle',async()=>{
    if(!d.open||loaded)return;loaded=true;
    body.append(el('p',extensions[i.kind][0]+' · revision '+i.revision));
    if(ctx.admin){
      const url=new URL('/connect/widget.html',location.origin);url.searchParams.set('id',i.id);url.searchParams.set('v',1);
      // Serialize a DOM-created element so even the title cannot alter the snippet.
      const frame=document.createElement('iframe');frame.src=url.href;frame.title=i.settings.title;frame.loading='lazy';frame.referrerPolicy='origin';frame.width='100%';frame.height='620';frame.style.border='0';
      const snippet=el('textarea');snippet.readOnly=true;snippet.value=frame.outerHTML;
      body.append(el('p','Paste this iframe into the registered website’s HTML. Adjust its height to fit your content.'),label('Integration snippet',snippet),
        el('p',i.observed_at?'Last matching origin reported by an iframe · '+new Date(i.observed_at).toLocaleString():'No matching website embed observed.'));
      const action=feedback(body);
      body.append(action('Test public configuration',async()=>{const live=await rpc(api,'connect_open',{target:i.id,v:1});return 'Public configuration available · revision '+live.revision}),link('Open widget',url.href));
      body.append(action('Remove installation',async()=>{if(confirm('Remove this widget? The public link will stop serving it.')){await rpc(api,'connect_remove',{target:i.id,expected:i.revision});await ctx.reload()}}));
    }
    if(!ctx.readOnly && (ctx.admin||i.access_level==='configure'))configure(details(body,'Configure and preview'),api,ctx,i,i.kind);
    const activity=el('div');body.append(activity);
    try{await inbox(activity,api,i,!ctx.readOnly&&(ctx.admin||['configure','operate'].includes(i.access_level)))}catch(e){activity.textContent=e.message;loaded=false}
  });
}
function packages(root,api,project,stored,reload){
  const box=details(root,'Service packages and proposals'),name=input(),lines=[];
  box.append(label('Package name',name));
  for(const [kind,[title]] of Object.entries(extensions)){
    const row=el('div',undefined,'cx-grid'),once=input('number'),monthly=input('number');
    const chosen=check(row,title,false);
    row.append(label('Installation (AUD cents)',once),label('Monthly (AUD cents)',monthly));box.append(row);lines.push({kind,title,chosen,once,monthly});
  }
  const action=feedback(box);
  box.append(action('Save service package',async()=>{
    const prices=[];
    for(const l of lines.filter(x=>x.chosen.checked)){
      for(const [cycle,node] of [['Once',l.once],['Monthly',l.monthly]]){
        if(node.value==='')continue;
        if(!/^\d{1,9}$/.test(node.value))throw Error('Enter whole AUD cents.');
        prices.push({name:l.title,qty:1,cycle,cents:Number(node.value),kind:l.kind});
      }
      if(!prices.some(p=>p.kind===l.kind))throw Error('Enter a price, including zero for an included extension.');
    }
    if(!prices.length||!name.value.trim())throw Error('Name the package and select its contents.');
    await insert(api,'connect_packages',{name:name.value.trim(),lines:prices});await reload();
  }));
  for(const pack of stored){
    const d=details(box,pack.name);
    for(const l of pack.lines)d.append(el('p',l.name+' · '+l.cycle+' · '+aud(l.cents)));
    const expiry=input('date');d.append(label('Proposal valid until',expiry),action('Create project quotation draft',async()=>{
      if(!project.value||!expiry.value)throw Error('Choose a linked project and expiry date.');
      const quotes=await get(api,'ops_quotes','project_id=eq.'+project.value+'&select=version&order=version.desc&limit=1');
      await rpc(api,'ops_quote_draft',{project:project.value,prior:quotes[0]?.version||0,scope_text:pack.name,terms_text:'',lines:pack.lines,discount:0,expiry:expiry.value});
      return 'Draft created. Review it in Client Space → Quotations.';
    }));
  }
}
export async function manager(root,api,status,siteId){
  root.hidden=false;root.classList.add('connect');root.replaceChildren(el('h1','PAVANP Connect'));
  const sites=await get(api,'studio_websites','select=id,name&order=name');
  if(!sites.length){root.append(el('p','Register a website to configure its first extension.'),link('Register website','?websites&create=website'));status('No registered websites');return}
  const site=select(sites.map(s=>[s.id,s.name]),sites.some(s=>s.id===siteId)?siteId:sites[0].id);
  root.append(label('Website',site),link('Open isolated extension preview','/connect/'));const main=el('div');root.append(main);
  let generation=0;
  async function reload(){
    const seq=++generation,id=site.value;main.replaceChildren(el('p','Loading extensions…'));
    const [projects,installs,presets,packs]=await Promise.all([
      get(api,'client_projects','website_id=eq.'+id+'&select=id,title'),
      get(api,'connect_installations','site_id=eq.'+id+'&removed=eq.false&order=updated_at.desc'),
      get(api,'connect_presets','order=name'),get(api,'connect_packages','order=name')]);
    if(seq!==generation)return;
    main.replaceChildren();const project=select([['','Studio only'],...projects.map(p=>[p.id,p.title])]);
    main.append(label('Project for new installations and proposals',project),el('h2','Installed extensions'));
    const ctx={admin:true,site:id,project,presets,reload};
    if(!installs.length)main.append(el('p','This website has no configured extensions.'));
    for(const i of installs)await installation(main,api,i,ctx);
    main.append(el('h2','Extension library'),el('p','Choose an extension, preview its appearance, then save it to get the embed code.'));
    const grid=el('div',undefined,'cx-grid'),edit=el('div');main.append(grid,edit);
    for(const [kind,[name,desc]] of Object.entries(extensions)){
      const card=el('article',undefined,'cx-card');card.dataset.kind=kind;card.append(el('h3',name),el('p',desc),button('Configure '+name,()=>{
        edit.replaceChildren(el('h2',name));configure(edit,api,ctx,null,kind);edit.scrollIntoView({block:'start'});
      }));grid.append(card);
    }
    details(main,'Planned extensions').append(el('p',planned.join(' · ')));
    packages(main,api,project,packs,reload);status('Extensions ready');
  }
  const load=()=>reload().catch(error=>{
    main.replaceChildren(el('p',error.status===404?'Extension storage is unavailable. Apply migration 015 to the existing Supabase project.':error.message));
    status('Extension manager unavailable');
  });
  site.onchange=load;await load();
}
export async function clientConnect(root,{api,project,readOnly}){
  root.classList.add('connect');root.append(el('h2','Website extensions'));
  const rows=await get(api,'connect_installations','project_id=eq.'+project.id+'&removed=eq.false&order=updated_at.desc');
  if(!rows.length)root.append(el('p','No extensions shared with this project.'));
  for(const i of rows)await installation(root,api,i,{admin:false,site:i.site_id,presets:[],readOnly,reload:async()=>{root.replaceChildren();await clientConnect(root,{api,project,readOnly})}});
}
