import {visualNodes,applyVisual} from './visual.js';
import {request, renderPage, destination, native, tag, catalogues, safeLink} from './model.js?v=sales-1';
import {sectionTargets} from './builder.js';
import {applySite} from './site.js?v=sales-1';
const root=document.getElementById('edition-root');
const slug=new URLSearchParams(location.search).get('p');
function setSeo(page){
  if(page.seoTitle)document.title=page.seoTitle;
  for(const [selector,attribute,value] of [
    ['meta[name="description"]','name',page.description],
    ['meta[property="og:description"]','property',page.description],
    ['meta[name="twitter:description"]','name',page.description],
    ['meta[property="og:title"]','property',page.seoTitle],
    ['meta[name="twitter:title"]','name',page.seoTitle]
  ]){
    if(!value)continue;
    let meta=document.querySelector(selector);
    if(!meta){meta=document.createElement('meta');meta.setAttribute(attribute,selector.split('"')[1]);document.head.append(meta)}
    meta.content=value;
  }
}
function directory(pages){
  const nav=tag('nav',null,'edition-directory');
  nav.setAttribute('aria-label','Studio editions');
  const editions=pages.filter(page=>!page.route);
  const groups={page:'Pages',article:'Articles',project:'Projects',service:'Services',play:'Games, tools and experiments'};
  const grouped=editions.some(page=>Object.hasOwn(groups,page.category) && page.category!=='page');
  for(const [type,title] of Object.entries(groups)){
    const entries=editions.filter(page=>(Object.hasOwn(groups,page.category)?page.category:'page')===type);
    if(!entries.length)continue;
    const group=tag('div',null,'edition-group');
    if(grouped)group.append(tag('strong',title));
    for(const page of entries){
      const link=tag('a',page.title);
      link.href=destination(page);
      group.append(link);
    }
    nav.append(group);
  }
  return nav;
}
function applyNative(page,token){
  if(!Object.hasOwn(native,page.route))return;
  const region=document.querySelector('.page[data-p="'+page.route+'"]');
  if(!region)return;
  const original=[...region.children].filter(node=>!node.matches('.chapter-rail,.cinema-demo,.shader-lab'));
  const entries=page.sections || [];
  const editing=new URLSearchParams(location.search).has('studio-preview') && parent!==window;
  for(const entry of entries.filter(item=>!item.target)){
    const section=original[entry.index];if(!section)continue;
    if(editing)section.dataset.studioSection=entry.index;
    if(!editing && !entry.visual)continue;
    for(const [path,node] of visualNodes(section)){
      if(editing)node.dataset.studioElement=path;
      if(entry.visual && Object.hasOwn(entry.visual,path))applyVisual(node,entry.visual[path],token);
    }
  }
  const legacy=entries.filter(section=>!section.target);
  const reordered=legacy.some((section,index)=>section.index!==index);
  for(const section of entries){
    const target=section.target && sectionTargets[page.route]?.[section.target];
    const node=section.target ? target && region.querySelector(target[1]) : original[section.index];
    if(!node)continue;
    node.hidden=section.enabled===false;
    const heading=node.querySelector('h2,h3') || node.querySelector('h1');
    if(section.heading && heading){
      heading.textContent=section.heading;
      heading.setAttribute('aria-label',section.heading);
    }
    const intro=node.querySelector('.hero-intro,.lede,p');
    if(section.body && intro && section.target!=='selected-work')intro.textContent=section.body;
    if(section.target==='selected-work' && section.body){
      const intro=tag('p',section.body,'index-intro');
      node.querySelector('.index-heading > div')?.append(intro);
    }
    if(reordered && !section.target)region.append(node);
  }
  if(/^#[a-f0-9]{6}$/i.test(page.accent))region.style.setProperty('--a',page.accent);
  if(page.typeface==='editorial')region.style.setProperty('--sg','Georgia, serif');
  if(page.typeface==='mono')region.style.setProperty('--sg','monospace');
  if(page.blocks.length||page.heading||page.intro)region.prepend(renderPage(page,token));
  applyCatalogue(region,page);
  if(page.route==='work')window.dispatchEvent(new Event('studio:catalogue'));
  const jump=region.querySelector('.hero-scroll,a[href="#service-demo"]');
  if(jump) jump.hidden=Boolean(region.querySelector(jump.hash)?.closest('[hidden]'));
}
function applyCatalogue(region,page){
  const config=catalogues[page.route];if(!config)return;
  for(const [group,items] of Object.entries(page.catalogue||{})){
    let schema=config[group],entries=items;
    if(!schema&&page.route==='home'&&group==='Featured projects'){
      schema=config['Other featured projects'];const item=items.find(entry=>entry.name==='NIGHTLINE')||items[3];entries=item?[{...item,index:0}]:[];
    }
    if(!schema&&page.route==='work'&&group==='Projects'){
      schema=config['Other projects'];entries=schema.names.map((name,index)=>{const item=items.find(entry=>entry.name===name);return item&&{...item,index}}).filter(Boolean);
    }
    if(!schema)continue;
    const nodes=[...region.querySelectorAll(schema.selector)];
    for(const item of entries){
      const node=nodes[item.index];if(!node)continue;
      node.dataset.studioHidden=String(item.enabled===false);node.hidden=item.enabled===false;
      for(const [key,selector] of Object.entries(schema.fields)){
        const el=selector===':scope'?node:node.querySelector(selector),value=item[key];
        if(key==='demo'){
          const url=safeLink(value);
          if(url && /^https?:/.test(url)){
            const demo=tag('a','Launch demo ↗','show-link studio-demo-link');demo.href=url;
            node.querySelector('.show-actions').prepend(demo);
          }
          continue;
        }
        if(!el||!value)continue;
        if(key==='url'){const href=safeLink(value);if(href)el.href=href}
        else el.textContent=value;
      }
      if(entries.some((entry,i)=>entry.index!==i))node.parentNode.append(node);
    }
  }
}
function renderEdition(page, pages, token) {
  root.replaceChildren(page ? renderPage(page,token,true) : tag('h1',slug?'Edition unavailable':'Studio editions'),directory(pages));
  if(!page){
    if(slug){
      const robots=document.createElement('meta');
      robots.name='robots';
      robots.content='noindex';
      document.head.append(robots);
    }
    return;
  }
  const canonical=new URL(destination(page),'https://pavanp.me');
  document.title=page.title+' · PAVANP';
  setSeo(page);
  const link=document.createElement('link');
  link.rel='canonical';
  link.href=canonical.href;
  document.head.append(link);
  const graph=document.createElement('script');
  graph.type='application/ld+json';
  const article = page.category==='article';
  graph.textContent=JSON.stringify({'@context':'https://schema.org','@type':article?'Article':'WebPage',
    url:canonical.href,name:document.title,description:page.description || undefined,
    headline:article ? page.heading || page.title : undefined,
    datePublished:article && /^\d{4}-\d{2}-\d{2}$/.test(page.date || '') ? page.date : undefined});
  document.head.append(graph);
}
function pageIsReady(){
  if (root || window.PPHost) return Promise.resolve();
  return new Promise(resolve=>window.addEventListener('studio:route',resolve,{once:true}));
}
async function start(){
  if(new URLSearchParams(location.search).has('studio-preview') && parent!==window){
    async function receivePreview(event){
      if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='studio-draft')return;
      window.removeEventListener('message',receivePreview);
      const {page,site,pages}=event.data;
      let token='';
      try{token=JSON.parse(localStorage.getItem('pp-session')||sessionStorage.getItem('pp-session')||'{}').access}catch{}
      if (root) {
        root.replaceChildren(page ? renderPage(page,token,true) : tag('h1','Studio preview'));
        applySite(site,pages || []);
        window.dispatchEvent(new CustomEvent('studio:portfolio',{detail:{projects:site?.portfolio}}));
        parent.postMessage({type:'studio-canvas-ready'},location.origin);
        return;
      }
      await pageIsReady();
      window.dispatchEvent(new CustomEvent('studio:portfolio',{detail:{projects:site?.portfolio}}));
      if (page) {applyNative(page,token);setSeo(page);}
      applySite(site,pages || []);
      window.dispatchEvent(new Event('resize'));
      parent.postMessage({type:'studio-canvas-ready'},location.origin);
    }
    window.addEventListener('message',receivePreview);
    return;
  }
  const [release]=await request('/rest/v1/studio_live?select=document,revision&limit=1');
  const pages=release?.document.pages||[];
  if(root){
    const page=pages.find(p=>!p.route&&(p.id===slug||p.slug===slug));
    renderEdition(page,pages);
    applySite(release?.document.site,pages);
    return;
  }
  await pageIsReady();
  window.dispatchEvent(new CustomEvent('studio:portfolio',{detail:{projects:release?.document.site?.portfolio}}));
  pages.forEach(page=>applyNative(page));
  applySite(release?.document.site,pages);
  const notice=release?.document.notice;
  if(notice?.body && notice.enabled){
    const key='studio-notice:'+release.revision;
    let dismissed=false;
    try{dismissed=sessionStorage.getItem(key)==='1'}catch{}
    if(!dismissed){
      const bar=tag('aside',null,'studio-notice');
      const close=tag('button','Dismiss');
      close.onclick=()=>{bar.remove();try{sessionStorage.setItem(key,'1')}catch{}};
      bar.append(tag('strong',notice.title),tag('span',notice.body),close);
      document.querySelector('footer').before(bar);
    }
  }
  const nav=directory(pages);
  if(nav.childElementCount)document.querySelector('footer').before(nav);
  const update=()=>{if(/^#\/work\//.test(location.hash))return;const page=pages.find(p=>p.route===document.body.dataset.rk);if(page)setSeo(page)};
  window.addEventListener('studio:route',update);update();window.dispatchEvent(new Event('resize'));
}
start().catch(()=>{if(root)root.replaceChildren(tag('p','This edition is currently unavailable.'))});
