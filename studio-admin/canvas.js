import {applyVisual,responsiveStyle,canWriteText,styleOptions} from '../assets/studio/visual.js';
import {tag} from '../assets/studio/model.js';

export function connectCanvas(doc,page,library,mark,hydrate,token){
  const region=doc.querySelector('.page[data-p="'+page.route+'"]');
  if(!region)return;
  const panel=document.querySelector('#selection');
  const bindings=hydrate(region,doc);
  const choose=node=>{
    const section=page.sections.find(s=>!s.target && s.index===Number(node.closest('[data-studio-section]').dataset.studioSection));
    if(!section)return;
    region.querySelector('[data-inspecting]')?.removeAttribute('data-inspecting');
    node.dataset.inspecting='';
    const key=node.dataset.studioElement;
    let styleTarget='all';
    const update=(prop,value)=>{
      const bound=bindings.get(node)?.[prop];
      if(bound){bound(value);applyVisual(node,{[prop]:value},token);mark(false);return}
      const edits=section.visual ||= {};
      const change=edits[key] ||= {};
      if(prop==='src'){delete change.media;delete node.dataset.visualMedia}
      if(styleTarget!=='all' && Object.hasOwn(styleOptions,prop)){
        const variants=change.variants ||= {};const variant=variants[styleTarget] ||= {};
        variant[prop]=value;responsiveStyle(node,variants);mark(false);return;
      }
      change[prop]=value;applyVisual(node,{[prop]:value},token);mark(false);
    };
    const css=doc.defaultView.getComputedStyle(node);
    panel.hidden=false;panel.replaceChildren(tag('small',page.title+' / '+section.name),tag('h2',key==='section'?'Section design':'Edit '+node.localName));
    function control(prop,title,value,options){
      const label=tag('label',title);
      const el=tag(Array.isArray(options)?'select':options==='textarea'?'textarea':'input');
      if(Array.isArray(options)){
        const choices=[...new Set([value,...options])];
        for(const choice of choices)el.add(new Option(choice,choice));
      }else if(el.tagName==='INPUT')el.type=options||'text';
      el.value=value;el.oninput=()=>update(prop,el.value);
      label.append(el);panel.append(label);return el;
    }
    if(key!=='section' && canWriteText(node)){
      const input=control('copy','Text',node.textContent,'textarea');
      node.ondblclick=()=>{
        node.contentEditable='plaintext-only';node.focus();
        node.oninput=()=>{input.value=node.textContent;};
        node.onblur=()=>{node.removeAttribute('contenteditable');update('copy',node.textContent)};
      };
    }
    if(node.matches('a'))control('href','Link destination',node.getAttribute('href')||'');
    if(node.matches('img,video'))control('src','Media address',node.getAttribute('src')||'');
    if(key==='section'||node.matches('img,video')){
      const label=tag('label',key==='section'?'Background from media library':'Replace from media library');
      const select=tag('select');select.add(new Option('Choose an uploaded asset',''));
      for(const file of library.filter(f=>node.matches('video')?/\.(webm|mp4)$/.test(f.path):/\.(png|avif|jpg|webp)$/.test(f.path)))select.add(new Option(file.name,file.path));
      select.value=section.visual?.[key]?.media||'';
      select.onchange=()=>{update('media',select.value);if(!select.value)mark()};
      label.append(select);panel.append(label);
    }
    if(node.matches('img')){
      const existing=new Set(['/assets/hero.webp','/assets/hero-mobile.webp','/assets/studies/verdant-desktop.webp','/assets/studies/verdant-phone.webp','/assets/studies/vyra-desktop.webp','/assets/studies/vyra-phone.webp']);
      for(const img of doc.querySelectorAll('.page img[src]')){
        const src=img.getAttribute('src');if(/^\/assets\//.test(src))existing.add(src);
      }
      const label=tag('label','Use a website image'),select=tag('select');select.add(new Option('Choose image',''));
      for(const path of existing)select.add(new Option(path.split('/').pop(),path));
      select.onchange=()=>{if(select.value){update('src',select.value);choose(node)}};label.append(select);panel.append(label);
    }
    if(node.matches('img'))control('alt','Image description',node.alt);
    const scope=tag('label','Apply design changes to'),devices=tag('select');
    for(const [value,label] of [['all','All widths'],['tablet','Tablet and phone'],['phone','Phone only']])devices.add(new Option(label,value));
    scope.append(devices);panel.append(scope);
    devices.onchange=()=>{styleTarget=devices.value;document.querySelector('[data-viewport="'+(styleTarget==='all'?'desktop':styleTarget)+'"]')?.click()};
    for(const [prop,[title,spec]] of Object.entries(styleOptions)){
      const raw=css[prop];
      if(spec==='color'){
        const rgb=raw.match(/\d+/g)?.slice(0,3);
        control(prop,title,rgb?'#'+rgb.map(x=>Number(x).toString(16).padStart(2,'0')).join(''):'#000000','color');
      }else if(typeof spec[0]==='number'){
        const input=control(prop,title,parseFloat(raw)||0,'number');input.min=spec[0];input.max=spec[1];
      }else control(prop,title,raw,spec);
    }
    const parent=tag('button','Select section');parent.onclick=()=>choose(node.closest('[data-studio-section]'));panel.append(parent);
  };
  const style=doc.createElement('style');style.textContent='[data-studio-element]:hover{outline:2px dashed #e3915a;outline-offset:2px}[data-inspecting]{outline:3px solid #ee9c66!important}';doc.head.append(style);
  region.addEventListener('click',event=>{
    if(document.querySelector('.full-preview'))return;
    const node=event.target.closest('[data-studio-element]');
    if(!node||!node.closest('[data-studio-section]'))return;
    event.preventDefault();event.stopImmediatePropagation();choose(node);
  },true);
  const nodes=[...region.querySelectorAll('[data-studio-element]')].filter(el=>el.dataset.studioElement!=='section' && !el.closest('[hidden]'));
  const picker=tag('select');picker.setAttribute('aria-label','Select website content');
  picker.add(new Option('Select website content…',''));
  const search=tag('input');
  search.type='search';
  search.placeholder='Find text, links or media on this page';
  search.setAttribute('aria-label',search.placeholder);
  const entries=nodes.map((node,index)=>({
    index,
    label:node.localName+' · '+(node.textContent.trim()||node.alt||node.getAttribute('src')||''),
  }));
  function filter(){
    const query=search.value.trim().toLowerCase();
    const matches=entries.filter(entry=>entry.label.toLowerCase().includes(query));
    picker.replaceChildren(new Option(matches.length?'Select website content…':'No matching content',''));
    for(const entry of matches)picker.add(new Option(entry.label.slice(0,100),String(entry.index)));
  }
  search.oninput=filter;
  filter();
  picker.onchange=()=>{if(picker.value!==''){const node=nodes[Number(picker.value)];node.scrollIntoView({block:'center'});choose(node)}};
  const finder=tag('div');finder.dataset.contentFinder='';finder.append(search,picker);
  document.querySelector('#layers').prepend(finder);
}
