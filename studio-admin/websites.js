import {tag} from '../assets/studio/model.js';
import {fieldWorkspace} from './site-editor.js';

const nativeId='00000000-0000-0000-0000-000000000001';
const categories=['Own','Demonstration','Customer','Development','Archived'];
const industries={General:['Pages','Navigation','Branding','Contact'],Plumbing:['Services','Service areas','Project gallery','Enquiries'],Landscaping:['Services','Landscape projects','Gallery','Consultations'],Restaurant:['Menus','Dishes','Prices','Opening hours','Reservations'],Automotive:['Services','Detailing packages','Vehicle gallery','Bookings'],'Real estate':['Listings','Prices','Images','Agents','Inspections'],Product:['Products','Collections','Images']};
const root=document.querySelector('#web-directory');
const date=value=>value?new Date(value).toLocaleDateString('en-AU',{dateStyle:'medium'}):'Unavailable';
const detail=id=>'?website='+encodeURIComponent(id);
const rows='/rest/v1/studio_websites';
const known=()=>fetch('./site-directory.json').then(r=>r.json());
const link=(caption,href)=>{const a=tag('a',caption);a.href=href;return a};
function https(value){try{return new URL(value).protocol==='https:'?new URL(value).href:''}catch{return ''}}
function switcher(sites,id){
  const el=document.querySelector('#site-switch');
  el.replaceChildren(new Option('All websites',''),...sites.map(s=>new Option(s.name,s.id)));
  el.value=id||'';el.onchange=()=>{const next=el.value;el.value=id||'';location.href=next?detail(next):'?websites'};
  document.querySelector('#site-switch-wrap').hidden=false;
}
export async function nativeSwitcher(api){
  let sites;try{sites=await api(rows+'?select=id,name&order=name')}catch{sites=await known()}
  switcher(sites,nativeId);
}
async function deployment(repository){
  const match=/^https:\/\/github\.com\/([a-z0-9_.-]+)\/([a-z0-9_.-]+)\/?$/i.exec(repository);
  if(!match)throw Error('Enter a verified GitHub repository URL.');
  const base='https://api.github.com/repos/'+match[1]+'/'+match[2]+'/deployments';
  async function get(url){const response=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('GitHub deployment records unavailable (HTTP '+response.status+').');return response.json()}
  const [record]=await get(base+'?per_page=1');if(!record)return 'No GitHub deployments recorded.';
  const [status]=await get(base+'/'+record.id+'/statuses?per_page=1');
  return [record.environment,status?.state||'No status recorded',date(status?.created_at),record.sha?.slice(0,8)].filter(Boolean).join(' · ');
}
function select(options,first){const el=tag('select');if(first)el.add(new Option(first,''));options.forEach(v=>el.add(new Option(v,v)));return el}
function control(text,el){el.setAttribute('aria-label',text);const label=tag('label',text);label.append(el);return label}
function act(text,fn,status){
  const b=tag('button',text);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){status(e.message)}finally{b.disabled=false}};return b;
}
function noteList(values){const dl=tag('dl');for(const [key,value] of values){dl.append(tag('dt',key),tag('dd',value||'Unavailable'))}return dl}
function integration(site){return {native:'PAVANP visual editor',registered:'Registered · adapter required','fields-v1':'Field adapter configured'}[site.adapter]}
const deploymentDates={pavanp:'2026-12-01',plumbing:'2026-12-01',landscaping:'2026-12-01',apex:'2026-12-01',ember:'2026-12-01',estate:'2026-12-01',outdoorlandscape:'2026-11-27',VYRA:'2026-11-21'};
export async function directory(api,status,admin,id){
  let database=true,sites;
  const inventory=await known();
  try{sites=await api(rows+'?select=*&order=name')}
  catch(e){if(!admin||!['PGRST205','42P01'].includes(e.code))throw e;database=false;sites=inventory}
  root.hidden=false;
  const site=sites.find(s=>s.id===id);
  switcher(sites,id);
  if(id&&!site){status('Website unavailable for this account.');root.append(link('Return to websites','?websites'));return}
  const [customers,associations,drafts,releases]=database?await Promise.all([
    admin?api('/rest/v1/crm_customers?select=id,name&order=name'):[],admin?api('/rest/v1/studio_website_customers?select=site_id,customer_id'):[],
    api('/rest/v1/studio_website_drafts?select=site_id,revision,updated_at'),
    api('/rest/v1/studio_website_releases?select=site_id,revision,published_at&order=revision.desc')
  ]):[[],[],[],[]];
  const customer=s=>customers.find(c=>c.id===associations.find(a=>a.site_id===s.id)?.customer_id);
  const evidence=s=>inventory.find(i=>i.repository===s.repository&&i.domain===s.domain);
  const repo=s=>s.repository.split('/').pop();
  const image=s=>{
    const found=evidence(s);if(!found?.domain)return tag('div','Preview unavailable','web-placeholder');
    const img=tag('img');img.src='./previews/'+repo(found).toLowerCase()+'.webp';img.alt=s.name+' homepage captured 1 December 2026';img.loading='lazy';return img;
  };
  const nativeState=admin?await Promise.all([api('/rest/v1/studio_draft?select=revision&limit=1'),api('/rest/v1/studio_live?select=revision&limit=1')]):[[],[]];
  const state=s=>{
    const draft=s.id===nativeId?nativeState[0][0]:drafts.find(v=>v.site_id===s.id);
    const release=s.id===nativeId?nativeState[1][0]:releases.find(v=>v.site_id===s.id);
    return {draft,release,label:release?'Published v'+release.revision+(draft?.revision>release.revision?' · draft changes':''):draft?.revision?'Draft v'+draft.revision:'No Studio release recorded'};
  };
  status(database?'Website workspace': 'Verified directory only. Apply Supabase migration 006 to register and manage websites.');
  async function write(path,method,body,upsert=false){
    return api('/rest/v1/'+path,{method,headers:{Prefer:upsert?'resolution=merge-duplicates,return=minimal':'return=minimal'},...(body?{body:JSON.stringify(body)}:{})});
  }
  function registration(source,editing=false){
    const dialog=tag('dialog');const form=tag('form');form.className='web-form';dialog.append(form);root.append(dialog);
    form.append(tag('h2',editing?'Website settings':source?'Start from '+source.name:'Register a website'));
    const data={};
    function field(k,title,value='',choices=null){
      const el=choices?select(choices):tag('input');if(k==='name')el.required=true;el.value=value||'';form.append(control(title,el));data[k]=el;
    }
    field('name','Website name',editing?source.name:'');field('category','Category',editing?source.category:'Development',categories);
    field('industry','Industry',source?.industry||'General',[...new Set([...Object.keys(industries),source?.industry].filter(Boolean))]);
    field('domain','Homepage URL (HTTPS)',editing?source.domain:'');field('repository','Repository URL',editing?source.repository:'');
    field('hosting','Hosting provider',editing?source.hosting:'');field('logo','Logo URL',editing?source.logo:'');
    field('accent','Brand colour',source?.design?.accent);field('typeface','Brand typeface',source?.design?.typeface);
    const structure=tag('textarea');structure.rows=4;structure.value=(source?.design?.sections||industries[source?.industry]||industries.General).join('\n');
    data.industry.onchange=()=>{structure.value=(industries[data.industry.value]||industries.General).join('\n')};
    form.append(control('Reusable section names (one per line)',structure));
    if(source&&!editing)form.append(tag('p','Copies the industry structure and brand settings. Add the new business identity and its own hosting details.'));
    const save=tag('button',editing?'Save website':'Register website');save.type='submit';form.append(save,act('Cancel',()=>dialog.close(),status));
    form.onsubmit=async e=>{
      e.preventDefault();const values=Object.fromEntries(Object.entries(data).map(([k,el])=>[k,el.value.trim()]));
      const msg=form.querySelector('output')||tag('output');form.append(msg);
      if(['domain','logo','repository'].some(k=>values[k]&&!https(values[k]))){msg.textContent='Enter a full HTTPS address.';return}
      if(editing&&source.adapter!=='registered'&&source.domain!==values.domain){msg.textContent='An integrated site keeps its bound origin.';return}
      values.design={accent:values.accent,typeface:values.typeface,sections:structure.value.split('\n').map(v=>v.trim()).filter(Boolean).slice(0,40)};delete values.accent;delete values.typeface;
      if(!editing)values.id=crypto.randomUUID();save.disabled=true;
      try{await write('studio_websites'+(editing?'?id=eq.'+source.id:''),editing?'PATCH':'POST',values);location.href=detail(editing?source.id:values.id)}
      catch(error){msg.textContent=error.message;save.disabled=false}
    };
    dialog.onclose=()=>dialog.remove();dialog.showModal();
  }
  if(!site){
    const top=tag('header');top.append(tag('h1','Websites'),tag('p','Choose a website to see its content, connection and maintenance records.'));
    if(database&&admin)top.append(act('Register website',()=>registration(null),status));
    const search=tag('input');search.type='search';search.placeholder='Name, domain, industry or customer';search.setAttribute('aria-label','Find websites');
    const category=select(categories,'All categories'),order=select(['Name','Last updated']),layout=select(['Grid','List']);
    const bar=tag('div',null,'web-actions');bar.append(search,control('Category',category),control('Sort',order),control('View',layout));
    const cards=tag('div',null,'web-grid');root.append(top,bar,cards);
    function draw(){
      const visible=sites.filter(s=>(!category.value||s.category===category.value)&&[s.name,s.domain,s.industry,customer(s)?.name].join(' ').toLowerCase().includes(search.value.toLowerCase()));
      visible.sort((a,b)=>order.value==='Name'?a.name.localeCompare(b.name):String(b.updated_at||'').localeCompare(a.updated_at||''));
      cards.classList.toggle('list',layout.value==='List');cards.replaceChildren();
      for(const s of visible){
        const item=tag('article');const a=link('',detail(s.id));a.append(image(s));item.append(a);
        const summary=tag('div');summary.append(tag('small',s.category+' · '+s.industry),link(s.name,detail(s.id)),tag('p',s.domain?new URL(s.domain).host:'Domain unverified'),tag('p',integration(s)));
        if(customer(s))summary.append(tag('p',customer(s).name));summary.append(tag('small',state(s).label));item.append(summary);cards.append(item);
      }
      if(!visible.length)cards.append(tag('p','No websites match this view.'));
    }
    [search,category,order,layout].forEach(el=>el.oninput=draw);draw();return;
  }
  root.append(link('← All websites','?websites'));
  const head=tag('header');if(https(site.logo)){const logo=tag('img');logo.className='web-logo';logo.src=site.logo;logo.alt='';head.append(logo)}
  head.append(tag('small',site.category+' / '+site.industry),tag('h1',site.name),tag('p',integration(site)));root.append(head);
  const bar=tag('div',null,'web-actions');root.append(bar);
  if(https(site.domain))bar.append(link('Visit website ↗',site.domain));
  if(https(site.repository))bar.append(link('View repository ↗',site.repository));
  if(site.adapter==='native'&&admin)bar.append(link('Edit PAVANP website','./'));
  if(admin&&database){
    bar.append(act('Website settings',()=>registration(site,true),status));
    if(site.category==='Demonstration')bar.append(act('Use as starting point',()=>registration(site),status));
  }
  const group=tag('div',null,'web-detail'),overview=tag('section');overview.append(image(site));
  const check=evidence(site),history=state(site);
  group.append(overview,noteList([['Homepage',site.domain],['Hosting',site.hosting],['Availability',check?.domain?'HTTP 200 observed 1 Dec 2026':'Not verified'],['Successful Pages deployment (last inspected)',check&&deploymentDates[repo(site)]],['Registry updated',date(site.updated_at)],['Studio content',history.label],['Content update',date(history.draft?.updated_at||history.release?.published_at)],['Certificate expiry, link and performance reports','No monitoring connected']]));
  root.append(group);
  if(site.repository){const result=tag('output');root.append(act('Check latest GitHub deployment',async()=>{result.textContent='Checking repository…';try{result.textContent=await deployment(site.repository)}catch(e){result.textContent=e.message}},status),result)}
  if(site.adapter==='registered')root.append(tag('p','The website runs independently. Visual editing, media replacement and content publishing become available after its owner installs and connects a compatible adapter.'),tag('h2','Content structure'),tag('p',(site.design?.sections||industries[site.industry]||industries.General).join(' · ')));
  if(admin&&database&&site.adapter==='registered'&&site.category!=='Archived'&&https(site.domain)){
    root.append(act('Verify installed adapter',async()=>{
      const url=new URL(site.domain);if(url.origin===location.origin)throw Error('Use the native editor for PAVANP.');
      url.searchParams.set('studio-site',site.id);
      const probe=tag('iframe');probe.hidden=true;probe.title='Check website adapter';probe.setAttribute('sandbox','allow-scripts allow-same-origin');probe.referrerPolicy='no-referrer';
      status('Checking '+site.domain+' for a compatible adapter…');
      await new Promise((resolve,reject)=>{
        const end=()=>{clearTimeout(timer);removeEventListener('message',receive);probe.remove()};
        const receive=e=>{
          if(e.origin!==url.origin||e.source!==probe.contentWindow||e.data?.type!=='website-fields'||e.data.site!==site.id||!Array.isArray(e.data.fields)||!e.data.fields.length)return;
          end();resolve();
        };
        const timer=setTimeout(()=>{end();reject(Error('No adapter confirmed. Install the integration on the independent website and allow Studio to preview it.'))},8000);
        addEventListener('message',receive);probe.onload=()=>probe.contentWindow.postMessage({type:'website-inspect',site:site.id},url.origin);probe.src=url;root.append(probe);
      });
      if(confirm('Connect '+site.name+' at '+url.origin+' to its own content workspace?')){
        await write('studio_websites?id=eq.'+site.id,'PATCH',{adapter:'fields-v1'});location.reload();
      }else status('Website remains registered.');
    },status));
  }
  if(site.adapter==='fields-v1'&&site.category!=='Archived'){
    const member=admin?[]:await api('/rest/v1/studio_website_members?select=role&site_id=eq.'+site.id);
    await fieldWorkspace({site,api,panel:root,status,writable:admin||member.some(m=>m.role==='editor')});
  }
  if(database&&admin){
    const customerPicker=select([],'Unassigned');customers.forEach(c=>customerPicker.add(new Option(c.name,c.id)));customerPicker.value=customer(site)?.id||'';
    root.append(tag('h2','Customer ownership'),control('CRM customer',customerPicker),act('Save association',async()=>{
      await write('studio_website_customers'+(customerPicker.value?'':'?site_id=eq.'+site.id),customerPicker.value?'POST':'DELETE',customerPicker.value?{site_id:site.id,customer_id:customerPicker.value}:null,true);status('Customer association saved for '+site.name);
    },status));
    if(site.adapter!=='native'){
      const members=await api('/rest/v1/studio_website_members?select=user_id,role&site_id=eq.'+site.id);
      root.append(tag('h2','Website permissions'));
      for(const m of members){const row=tag('p',m.user_id+' · '+m.role+' ');row.append(act('Revoke',async()=>{await write('studio_website_members?site_id=eq.'+site.id+'&user_id=eq.'+m.user_id,'DELETE');location.reload()},status));root.append(row)}
      const user=tag('input');user.placeholder='Verified account UUID';const role=select(['reader','editor']);
      root.append(control('Member account',user),control('Access level',role),act('Grant site access',async()=>{
        if(!/^[0-9a-f-]{36}$/i.test(user.value.trim()))throw Error('Enter the verified Supabase user UUID.');
        await write('studio_website_members','POST',{site_id:site.id,user_id:user.value.trim(),role:role.value},true);location.reload();
      },status));
    }
    root.append(tag('h2','Maintenance tasks'));const tasks=await api('/rest/v1/studio_website_tasks?select=id,title,done&site_id=eq.'+site.id+'&order=title');
    const list=tag('div');root.append(list);
    for(const t of tasks){const box=tag('input');box.type='checkbox';box.checked=t.done;box.onchange=async()=>{box.disabled=true;try{await write('studio_website_tasks?id=eq.'+t.id,'PATCH',{done:box.checked})}catch(e){box.checked=!box.checked;status(e.message)}finally{box.disabled=false}};list.append(control(t.title,box))}
    const title=tag('input');title.maxLength=240;root.append(control('New task',title),act('Add task',async()=>{if(!title.value.trim())return;await write('studio_website_tasks','POST',{site_id:site.id,title:title.value.trim()});location.reload()},status));
  }
}
