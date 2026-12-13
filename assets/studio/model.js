import {isolatedCode, sectionTargets} from './builder.js';
// This is Supabase's public browser key. Row policies control access to data.
export const base = 'https://ttpyqevanhmndzmegaje.supabase.co';
export const key = 'sb_publishable_LRH4aH2DDwPypjJdlKJUgQ_k_cCkpvW';
export async function request(path, options = {}, token = '') {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const hint = options.method && options.method !== 'GET' ?
    ' Check the saved record or version history before trying again.' : ' Try again when the connection is available.';
  const timer = setTimeout(cancel, path.startsWith('/storage/') ? 120000 : 30000);
  if(options.signal?.aborted)cancel();
  options.signal?.addEventListener('abort',cancel,{once:true});
  try {
    const response = await fetch(base + path, {
      ...options, signal:controller.signal, cache:'no-store',
      headers:{apikey:key, ...(token ? {Authorization:'Bearer '+token} : {}),
        'Content-Type':'application/json', ...options.headers}
    });
    const body = await response.text();
    let data = null;
    if(body.trim()){
      try { data=JSON.parse(body); }
      catch { if(response.ok)throw Error('The server returned an unreadable response.'+hint); }
    }
    if(!response.ok){
      const error = new Error(data?.message || data?.error || 'Request failed ('+response.status+')');
      error.status = response.status;
      error.code = data?.code;
      throw error;
    }
    return data;
  } catch(error) {
    if(controller.signal.aborted) throw Error('Request interrupted or timed out.'+hint);
    if(error instanceof TypeError) throw Error('Connection interrupted.'+hint);
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort',cancel);
  }
}
export function confirmedRevision(previous,next){
  if(!Number.isSafeInteger(next) || next!==previous+1)
    throw Error('Save unconfirmed. Export your draft and check version history before retrying.');
  return next;
}
export const native = {
  home:['Introduction','Website services','Studio directory'],
  work:['Selected studies','3D concept tour','Gallery and design study'],
  services:['Introduction','Service details','Who I build for','Ways to work','Packages','Toolkit','Next steps'],
  lab:['Introduction','Tools','Playable worlds','Next steps'],
  about:['Introduction','Story','Quick facts','Principles','Enquiry'],
  process:['Introduction','Discovery','Structure','Design','Build','Optimise','Launch','Care','Checklist','Enquiry'],
  features:['Introduction','Demonstrations','Philosophy','Planner'],
  games:['Introduction','Games directory','Enquiry'],
  plan:['Introduction','Configurator'],
  guides:['Introduction','Guides','Enquiry'],
  insights:['Introduction','Articles','Enquiry'],
  seo:['Introduction','Search','Speed','Coverage','Audit','Sydney','AI search','Approach','Glossary','Questions','Enquiry'],
  contact:['Introduction','Enquiry form','Questions'],
  privacy:['Introduction','Local storage','Third parties','Privacy controls','Questions']
};
export function pageRecord(title, route = '') {
  return {id:crypto.randomUUID(), title, route, enabled:true, blocks:[], layout:'spread', typeface:'studio', motion:'slide', intensity:1,
    sections:(native[route] || []).map((name,index)=>({name,index,enabled:true}))};
}
export function blockRecord(kind = 'Story') {
  return {id:crypto.randomUUID(),kind,title:'',body:'',label:'',url:'',price:'',media:'',alt:'',enabled:true};
}
export function nativeTargets(page) {
  const original = (native[page.route] || []).map((name,index)=>({name,index,enabled:true}));
  const additions = Object.entries(sectionTargets[page.route] || {}).map(([target,[name]])=>({target,name,enabled:true}));
  return [...original,...additions];
}
export const kinds = ['Story','Project','Live demo','Service','Package','Game','Tool','Experiment','Announcement','Post','Notification','Custom code'];
export const destination = page => page.route ? '/#/'+(page.route==='home'?'':page.route) : '/edition/?p='+encodeURIComponent(page.slug || page.id);
export function safeLink(value) {
  if (!value) return '';
  try { const url=new URL(value, location.origin); return ['https:','mailto:','tel:'].includes(url.protocol) || (url.protocol==='http:' && url.origin===location.origin) ? url.href : ''; }
  catch {return '';}
}
export function tag(name, text, cls) {
  const node=document.createElement(name);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
export async function signedMedia(path, token) {
  if(!/^[a-z0-9-]+\.(jpg|png|webp|avif|mp4|webm|pdf)$/.test(path)) throw Error('Invalid media path');
  const result=await request('/storage/v1/object/sign/studio-library/'+path,{method:'POST',body:JSON.stringify({expiresIn:3600})},token);
  return base+'/storage/v1'+result.signedURL;
}
export function renderPage(page, token = '', standalone = false) {
  const wrap=tag('section',null,'edition-content');
  wrap.dataset.layout=page.layout;
  wrap.dataset.typeface=page.typeface;
  wrap.dataset.motion=page.motion;
  wrap.dataset.spacing=page.spacing || '';
  wrap.dataset.tone=page.tone || '';
  wrap.dataset.trigger=page.trigger || '';
  if (page.width && Number.isFinite(Number(page.width))) {
    wrap.style.maxWidth=Math.min(1920,Math.max(420,Number(page.width)))+'px';
  }
  wrap.style.setProperty('--intensity',String(Math.max(0,Math.min(2,Number(page.intensity)||0))));
  if(/^#[a-f0-9]{6}$/i.test(page.accent))wrap.style.setProperty('--edition-accent',page.accent);
  wrap.append(tag(standalone?'h1':'h2',page.heading || page.title));
  if(page.intro)wrap.append(tag('p',page.intro,'edition-intro'));
  for(const block of page.blocks.filter(block=>block.enabled!==false)){
    const article=tag('article');
    article.dataset.studioBlock=block.id;
    article.dataset.layout=block.layout || '';
    article.dataset.motion=block.motion || '';
    article.dataset.trigger=block.trigger || page.trigger || '';
    if (block.padding !== '' && block.padding != null && Number.isFinite(Number(block.padding))) {
      article.style.paddingBlock=Math.min(160,Math.max(0,Number(block.padding)))+'px';
    }
    article.append(tag('small',block.kind),tag(standalone?'h2':'h3',block.title));
    if(block.price)article.append(tag('strong',block.price));
    if(block.body)article.append(tag('p',block.body));
    if(block.kind==='Custom code' && block.codeEnabled) article.append(isolatedCode(block));
    if(block.media){
      const media=tag(/\.(mp4|webm)$/.test(block.media)?'video':block.media.endsWith('.pdf')?'a':'img');
      if(media.tagName==='IMG'){media.alt=block.alt||'';media.loading='lazy'}
      if(media.tagName==='VIDEO'){media.controls=true;media.preload='none';media.setAttribute('aria-label',block.alt || block.title)}
      article.append(media);
      signedMedia(block.media,token).then(url=>{
        if(media.tagName==='A'){media.href=url;media.textContent=block.alt||'Open document'}else media.src=url;
      }).catch(()=>media.replaceWith(tag('small','Media unavailable')));
    }
    const href=safeLink(block.url);
    if(href){const a=tag('a',block.label||'Explore');a.href=href;article.append(a)}
    wrap.append(article);
  }
  return wrap;
}
const guideQuestions={selector:'.acc',names:['Question 1','Question 2','Question 3','Question 4','Question 5'],fields:{heading:'h3',description:'.acc-in p'}};
export const catalogues={
  contact:{'Ask PAVANP questions':guideQuestions},
  seo:{'Ask PAVANP questions':guideQuestions},
  home:{
    'Other featured projects':{selector:'.index-scene:not([data-portfolio-feature])',names:['NIGHTLINE'],fields:{heading:'.index-caption strong',description:'.index-caption span',url:':scope'}}
  },
  games:{
    'Game directory':{selector:'.tz > .brk',names:['Packet Run','Bug Storm','NIGHTLINE','Neon Velocity'],fields:{heading:'h3',description:'p',button:'.cta',url:'a.cta'}}
  },
  guides:{
    'Website guides':{selector:'.gd',names:['Website cost','Choosing a designer','Custom or website builder','SEO basics','Website speed','Local SEO','Accessibility','Homepage essentials'],fields:{heading:'h3',description:'p'}}
  },
  features:{
    'Live demonstrations':{selector:'.fgrid .fc',names:['Scroll-reactive music','3D hero worlds','NIGHTLINE','Neon Velocity','Cinematic transitions','Accounts and saved content','Accessibility settings','Music stations','Kinetic typography','Dark and light chapters','Adaptive performance','Per-page SEO','Command palette','Free web tools','Touch-friendly'],fields:{heading:'h3',description:'p'}}
  },
  services:{
    'Starting points':{selector:'.service-starts article',names:['New website','Website redesign','Ongoing website care'],fields:{heading:'h3',description:'p',button:'[data-service-path]',url:'[data-service-path]'}},
    Services:{selector:'.acc',names:['Website design','Custom development','Website redesign','SEO','Performance','Accessibility','Interactive and 3D','Launch and care'],fields:{heading:'h3',description:'.acc-in p'}},
    Packages:{selector:'.package',names:['Starter website','Business website','Premium custom','Website care','Landing page','E-commerce','Custom development'],fields:{name:'.lab',heading:'h3',description:'p',deliverables:'.package-deliverables span',price:'strong',button:'a',url:'a'}}
  },
  work:{'Other projects':{selector:'.show-project:not([data-portfolio])',names:['VYRA','Nova','Orbit','Pulse','Ember','Lab','NIGHTLINE','Neon Velocity','Packet Run','Bug Storm'],fields:{heading:'.show-meta h3',description:'.show-meta p',demo:'.show-actions',button:'.show-actions a:last-child',url:'.show-actions a:last-child'}}},
  lab:{Tools:{selector:'.lab-grid .tool',names:['Search preview','Contrast checker','Type scale','Palette maker','Synth'],fields:{heading:'h3'}}}
};
