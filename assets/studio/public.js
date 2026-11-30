import {request, renderPage, destination, native, tag} from './model.js';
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
  const nav=tag('nav',null,'edition-directory');nav.setAttribute('aria-label','Studio editions');
  for(const page of pages.filter(p=>!p.route)){
    const link=tag('a',page.title);link.href=destination(page);nav.append(link);
  }
  return nav;
}
function applyNative(page,token){
  if(!Object.hasOwn(native,page.route))return;
  const region=document.querySelector('.page[data-p="'+page.route+'"]');
  if(!region)return;
  const original=[...region.children].filter(node=>!node.classList.contains('chapter-rail'));
  for(const section of page.sections||[]){
    const node=original[section.index];
    if(!node)continue;
    node.hidden=section.enabled===false;
    const heading=node.querySelector('h2,h3') || node.querySelector('#greet');
    if(section.heading && heading){heading.textContent=section.heading;heading.setAttribute('aria-label',section.heading)}
    const intro=node.querySelector('p');
    if(section.body && intro)intro.textContent=section.body;
    if(page.sections.some((s,i)=>s.index!==i))region.append(node);
  }
  if(/^#[a-f0-9]{6}$/i.test(page.accent))region.style.setProperty('--a',page.accent);
  if(page.typeface==='editorial')region.style.setProperty('--sg','Georgia, serif');
  if(page.typeface==='mono')region.style.setProperty('--sg','monospace');
  if(page.blocks.length||page.heading||page.intro)region.prepend(renderPage(page,token));
  applyCatalogue(region,page);
}
import {catalogues,safeLink} from './model.js';
function applyCatalogue(region,page){
  const config=catalogues[page.route];if(!config)return;
  for(const [group,items] of Object.entries(page.catalogue||{})){
    const schema=config[group];if(!schema)continue;
    const nodes=[...region.querySelectorAll(schema.selector)];
    for(const item of items){
      const node=nodes[item.index];if(!node)continue;
      node.dataset.studioHidden=String(item.enabled===false);node.hidden=item.enabled===false;
      for(const [key,selector] of Object.entries(schema.fields)){
        const el=node.querySelector(selector),value=item[key];
        if(key==='demo'){
          const url=safeLink(value);
          if(url && /^https?:/.test(url)){
            const demo=tag('a','Launch demo ↗','show-link');demo.href=url;
            node.querySelector('.show-actions').prepend(demo);
          }
          continue;
        }
        if(!el||!value)continue;
        if(key==='url'){const href=safeLink(value);if(href)el.href=href}
        else el.textContent=value;
      }
      if(items.some((entry,i)=>entry.index!==i))node.parentNode.append(node);
    }
  }
}
async function start(){
  if(new URLSearchParams(location.search).has('studio-preview') && parent!==window){
    window.addEventListener('message',event=>{
      if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='studio-draft')return;
      const page=event.data.page;
      let token='';
      try{token=JSON.parse(localStorage.getItem('pp-session')||sessionStorage.getItem('pp-session')||'{}').access}catch{}
      applyNative(page,token);setSeo(page);window.dispatchEvent(new Event('resize'));
    },{once:true});return;
  }
  const [release]=await request('/rest/v1/studio_live?select=document,revision&limit=1');
  document.documentElement.dataset.studioIntake='ready';
  const pages=release?.document.pages||[];
  if(root){
    const page=pages.find(p=>!p.route&&p.id===slug);
    root.replaceChildren(page?renderPage(page):tag('h1',slug?'Edition unavailable':'Studio editions'),directory(pages));
    if(page){document.title=page.title+' · PAVANP';setSeo(page)}
    return;
  }
  pages.forEach(page=>applyNative(page));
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
  const update=()=>{const page=pages.find(p=>p.route===document.body.dataset.rk);if(page)setSeo(page)};
  window.addEventListener('studio:route',update);update();window.dispatchEvent(new Event('resize'));
}
start().catch(()=>{if(root)root.replaceChildren(tag('p','This edition is currently unavailable.'))});
