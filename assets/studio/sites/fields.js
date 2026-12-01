// Copy this file into a consenting site's repository. Only explicitly annotated public content participates.
const api='https://ttpyqevanhmndzmegaje.supabase.co';
const publicKey='sb_publishable_LRH4aH2DDwPypjJdlKJUgQ_k_cCkpvW';
const studio='https://pavanp.me';
export async function connectWebsite({site,pages=[]}){
  const preview=parent!==window && new URLSearchParams(location.search).get('studio-site')===site;
  const entries=new Map();
  const headers={apikey:publicKey,'Content-Type':'application/json'};
  const allowed=new Set(['text','link','image','video','alt','colour','background','font','padding','hidden','description']);
  for(const node of document.querySelectorAll('[data-studio-key]')){
    const key=node.dataset.studioKey,kind=node.dataset.studioKind||'text';
    if(!/^[a-z0-9._-]{1,140}$/i.test(key)||!allowed.has(kind)||entries.has(key))continue;
    const attr={link:'href',image:'src',video:'src',alt:'alt',description:'content'}[kind];
    const prop={colour:'color',background:'backgroundColor',font:'fontFamily',padding:'padding'}[kind];
    const value=attr?node.getAttribute(attr)||'':prop?getComputedStyle(node)[prop]:kind==='hidden'?String(node.hidden):node.textContent;
    entries.set(key,{node,attr,prop,kind,value,label:node.dataset.studioLabel||key,group:node.dataset.studioGroup||'Page'});
  }
  const lastValue=new Map();
  async function apply(fields){
    for(const [key,e] of entries){
      const value=Object.hasOwn(fields,key)?fields[key]:e.value;
      if(typeof value!=='string'||lastValue.get(key)===value)continue;
      lastValue.set(key,value);
      if(e.kind==='hidden')e.node.hidden=value==='true';
      else if(e.kind==='text')e.node.textContent=value;
      else if(e.prop){
        if(CSS.supports(e.prop.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),value))e.node.style[e.prop]=value;
      }else if(['href','src'].includes(e.attr)){
        if(value.startsWith('asset:'+site+'/') && e.attr==='src'){
          const path=value.slice(6);
          try{
            const res=await fetch(api+'/storage/v1/object/sign/website-media/'+path.split('/').map(encodeURIComponent).join('/'),{method:'POST',headers,body:JSON.stringify({expiresIn:3600})});
            if(res.ok){const {signedURL}=await res.json();if(lastValue.get(key)===value)e.node.src=api+'/storage/v1'+signedURL}
          }catch{}
        }else{
          try{const url=new URL(value,location.href);if(url.protocol==='https:'||url.origin===location.origin)e.node.setAttribute(e.attr,value)}catch{}
        }
      }else e.node.setAttribute(e.attr,value);
    }
  }
  if(preview){
    const report=()=>parent.postMessage({type:'website-fields',site,pages,fields:[...entries].map(([key,{kind,value,label,group}])=>({key,kind,value,label,group}))},studio);
    addEventListener('message',event=>{
      if(event.origin!==studio||event.source!==parent||event.data?.site!==site)return;
      if(event.data.type==='website-inspect')report();
      if(event.data.type==='website-preview' && event.data.fields)apply(event.data.fields);
    });
    document.addEventListener('click',event=>{
      const node=event.target.closest('[data-studio-key],a,button');if(!node)return;
      event.preventDefault();event.stopImmediatePropagation();
      parent.postMessage({type:'website-select',site,key:node.dataset.studioKey},studio);
    },true);
    report();return;
  }
  try{
    const response=await fetch(api+'/rest/v1/rpc/studio_site_live',{method:'POST',headers,body:JSON.stringify({site})});
    if(response.ok){const content=await response.json();if(content?.fields)await apply(content.fields)}
  }catch{/* The independently deployed site already contains its original content. */}
}
