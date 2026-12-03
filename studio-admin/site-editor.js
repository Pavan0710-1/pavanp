import {downloadContent,readBackup} from './website-backups.js';
import {tag,confirmedRevision} from '../assets/studio/model.js';

export async function fieldWorkspace({site,api,panel,status,writable}){
  const filter='site_id=eq.'+site.id;
  const [existing]=await api('/rest/v1/studio_website_drafts?select=revision,document&'+filter);
  let revision=existing?.revision||0,doc=existing?.document||{fields:{},assets:[]};
  let changed=0,saved=0,timer,writing=false,ready=false,available=[];
  const origin=new URL(site.domain).origin;
  if(origin===location.origin)throw Error('An independent website needs its own origin.');
  const frame=tag('iframe');frame.title=site.name+' draft preview';frame.referrerPolicy='no-referrer';
  frame.setAttribute('sandbox','allow-scripts allow-same-origin');
  const bar=tag('div',null,'web-actions'),inspect=tag('section'),area=tag('div',null,'web-canvas');
  const versions=tag('select');versions.setAttribute('aria-label','Published version');
  const pageList=tag('select');pageList.setAttribute('aria-label','Website page');
  let previewSequence=0;
  const signed=new Map();
  async function tell(){
    if(!ready)return;
    const sequence=++previewSequence,fields={...doc.fields};
    try{
      for(const [key,value] of Object.entries(fields)){
        if(!value.startsWith('asset:'+site.id+'/'))continue;
        const path=value.slice(6);
        if(!signed.has(path)||signed.get(path).expires<Date.now()){
          const {signedURL}=await api('/storage/v1/object/sign/website-media/'+path.split('/').map(encodeURIComponent).join('/'),{method:'POST',body:JSON.stringify({expiresIn:600})});
          signed.set(path,{url:'https://ttpyqevanhmndzmegaje.supabase.co/storage/v1'+signedURL,expires:Date.now()+540000});
        }
        fields[key]=signed.get(path).url;
      }
      if(sequence===previewSequence&&ready)frame.contentWindow.postMessage({type:'website-preview',site:site.id,fields},origin);
    }catch(error){status('Preview media unavailable. '+error.message)}
  }
  const guard=e=>{if(changed!==saved){e.preventDefault();e.returnValue=''}};
  addEventListener('beforeunload',guard);
  function button(label,fn){const el=tag('button',label);el.onclick=()=>Promise.resolve(fn()).catch(e=>status(e.message));bar.append(el);return el}
  async function history(){
    const rows=await api('/rest/v1/studio_website_releases?select=revision,published_at&'+filter+'&order=revision.desc');
    versions.replaceChildren(...rows.map(r=>new Option('Version '+r.revision+' · '+new Date(r.published_at).toLocaleDateString(),r.revision)));
  }
  async function save(publish){
    if(!writable||(publish&&!ready))return status('Connect an editable page before publishing.');
    if(writing)return status('A save is in progress. Wait for confirmation.');
    if(!publish && saved===changed)return;
    if(publish&&!confirm('Publish the current content for '+site.name+' ('+site.domain+')?'))return;
    clearTimeout(timer);writing=true;const seq=changed;
    try{
      doc.assets=[...new Set(Object.values(doc.fields).filter(v=>v.startsWith('asset:'+site.id+'/')).map(v=>v.slice(6)))];
      const next=await api('/rest/v1/rpc/studio_site_save',{method:'POST',body:JSON.stringify({site:site.id,expected:revision,content:doc,publish_now:publish})});
      revision=confirmedRevision(revision,next);
      saved=seq;status(site.name+' · '+(publish?'Release stored':'Draft saved')+' · revision '+revision);
      if(publish)await history();
    }finally{writing=false;if(changed!==seq)schedule()}
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(()=>save(false).catch(e=>status(e.message)),1800)}
  function edit(){changed++;status('Unsaved changes for '+site.name);tell();schedule()}
  function draw(){
    inspect.replaceChildren();for(const field of available){
      const label=tag('label',field.group+' / '+field.label);const input=tag('textarea');
      input.rows=field.kind==='text'?2:1;input.value=doc.fields[field.key]??field.value;input.disabled=!writable;
      input.dataset.field=field.key;input.oninput=()=>{doc.fields[field.key]=input.value;edit()};label.append(input);
      if(writable && ['image','video'].includes(field.kind)){
        const choose=tag('button','Browse site media');choose.type='button';
        choose.onclick=async()=>{
          choose.disabled=true;
          try{
            const files=await api('/storage/v1/object/list/website-media',{method:'POST',body:JSON.stringify({prefix:site.id+'/',limit:100,sortBy:{column:'created_at',order:'desc'}})});
            const select=tag('select');select.setAttribute('aria-label','Recent files for '+site.name);
            select.add(new Option('Select a file from this website',''));
            for(const file of files){
              if((field.kind==='image'?/\.(jpg|png|webp)$/:/\.(mp4|webm)$/).test(file.name))select.add(new Option(file.name,file.name));
            }
            if(select.length===1){status('No matching files found in the latest 100 uploads for this website.');return}
            select.onchange=()=>{if(select.value){input.value=doc.fields[field.key]='asset:'+site.id+'/'+select.value;edit()}};
            choose.replaceWith(select);
          }catch(e){status(e.message)}finally{choose.disabled=false}
        };label.append(choose);
        const upload=tag('input');upload.type='file';upload.accept=field.kind==='image'?'image/jpeg,image/png,image/webp':'video/mp4,video/webm';
        upload.onchange=async()=>{
          const file=upload.files[0];if(!file)return;
          const ext={'image/png':'png','image/webp':'webp','image/jpeg':'jpg','video/mp4':'mp4','video/webm':'webm'}[file.type];
          if(!ext||file.size>20971520)return status('Choose a supported file up to 20 MiB.');
          try{const path=site.id+'/'+crypto.randomUUID()+'.'+ext;
            await api('/storage/v1/object/website-media/'+path,{method:'POST',headers:{'Content-Type':file.type},body:file});
            input.value=doc.fields[field.key]='asset:'+path;doc.assets=[...new Set(Object.values(doc.fields).filter(v=>v.startsWith('asset:'+site.id+'/')).map(v=>v.slice(6)))];edit();
            status('Image or video uploaded. Publish to grant public access.')
          }catch(e){status(e.message)}
        };label.append(upload);
      }
      inspect.append(label);
    }
  }
  function loadPage(path){
    const url=new URL(path,site.domain);if(url.origin!==origin)return;
    url.searchParams.set('studio-site',site.id);ready=false;inspect.replaceChildren(tag('p','Connecting to the website’s public field adapter…'));frame.src=url;
    setTimeout(()=>{if(!ready)inspect.replaceChildren(tag('p','The website has not confirmed an adapter connection. Check its integration and embedding permissions.'))},6500);
  }
  addEventListener('message',event=>{
    const msg=event.data;if(event.origin!==origin||event.source!==frame.contentWindow||msg?.site!==site.id)return;
    if(msg.type==='website-select'){[...inspect.querySelectorAll('textarea')].find(el=>el.dataset.field===msg.key)?.focus();return}
    if(msg.type!=='website-fields'||!Array.isArray(msg.fields))return;
    available=msg.fields.filter(f=>typeof f?.key==='string' && /^[a-z0-9._-]{1,140}$/i.test(f.key)&&typeof f.value==='string').slice(0,500);
    ready=available.length>0;draw();tell();
    pageList.replaceChildren(...[...new Set([site.domain,...(Array.isArray(msg.pages)?msg.pages:[])])].filter(p=>{try{return new URL(p,site.domain).origin===origin}catch{return false}}).map(p=>new Option(new URL(p,site.domain).pathname,p)));
    pageList.value=[...pageList.options].find(o=>new URL(o.value,site.domain).pathname===new URL(frame.src).pathname)?.value||site.domain;
    status(ready?site.name+' · revision '+revision:'No supported fields on this page.');
  });
  frame.onload=()=>frame.contentWindow.postMessage({type:'website-inspect',site:site.id},origin);
  pageList.onchange=()=>loadPage(pageList.value);bar.append(pageList);
  for(const [name,width] of [['Desktop','100%'],['Tablet','768px'],['Phone','390px']])button(name,()=>frame.style.width=width);
  if(writable){button('Save draft',()=>save(false));button('Publish '+site.name,()=>save(true));bar.append(versions);button('Restore to draft',async()=>{
    if(!versions.value||!ready||!confirm('Replace the draft for '+site.name+' with this version?'))return;
    const [v]=await api('/rest/v1/studio_website_releases?select=document&'+filter+'&revision=eq.'+versions.value);doc=v.document;draw();edit();
  })}
  button('Export content',()=>downloadContent(site,doc,revision));
  if(writable){
    const label=tag('label','Import content to draft'),fileInput=tag('input');
    fileInput.type='file';fileInput.accept='.json';label.append(fileInput);bar.append(label);
    fileInput.onchange=async()=>{
      try{
        const file=fileInput.files[0];fileInput.value='';if(!file)return;
        if(file.size>2000000)throw Error('Choose a content backup under 2 MB.');
        const parsed=JSON.parse(await file.text());
        const content=!parsed?.format&&file.name==='website-'+site.id+'.json'?parsed:readBackup(parsed,site);
        if(!content?.fields||Array.isArray(content.fields)||typeof content.fields!=='object'||Object.entries(content.fields).some(([key,value])=>!/^[-a-z0-9._]{1,140}$/i.test(key)||typeof value!=='string'||(value.startsWith('asset:')&&!value.startsWith('asset:'+site.id+'/'))))throw Error('Invalid field backup for this website.');
        if(!confirm('Replace the current draft fields for '+site.name+'?'))return;
        doc={fields:{...content.fields},assets:[]};draw();edit();
      }catch(error){status(error.message)}
    };
  }
  area.append(frame,inspect);panel.append(bar,area);await history();loadPage(site.domain);
}
