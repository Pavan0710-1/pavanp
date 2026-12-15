import {cleanPortfolio,portfolioDefaults} from './portfolio-data.js';
import {signedMedia,tag,safeLink} from './studio/model.js';

let projects=cleanPortfolio(portfolioDefaults),installed=false;
const legacyStudies=[{
  id:'vyra',name:'VYRA',industry:'Product',businessType:'Creative studio',tone:'vyra',style:'Bold',palette:'Electric violet',enabled:true,
  domain:'https://pavan0710-1.github.io/VYRA/',desktopMedia:'/assets/studies/vyra-desktop.webp',phoneMedia:'/assets/studies/vyra-phone.webp',
  overview:'A drinks concept that pairs bright packaging with a flavour-led product story.',
  design:'The bottle sits beside oversized type on desktop while a restrained dark background keeps the vivid packaging and flavour collection in focus.',
  features:'Flavour collection\nProduct storytelling\nResponsive campaign layout',technology:'Semantic HTML\nResponsive CSS\nProgressive JavaScript'
}];
const work=()=>document.querySelector('.page[data-p=work]');
const lines=value=>String(value||'').split(/\n+/).map(item=>item.trim()).filter(Boolean).slice(0,20);
function media(img,path){
  if(!path)return;
  if(path.startsWith('/')||/^https:\/\//.test(path)){img.src=path;return}
  signedMedia(path).then(url=>img.src=url).catch(()=>{img.alt+=' (image unavailable)'});
}
// Temporary fallback for demo domains that did not resolve or pass TLS on 15 Dec 2026.
// Keep case studies and all CMS project data intact; other validated URLs remain usable.
function liveDemoUrl(project){
  const href=safeLink(project.domain);
  if(!href)return '';
  try{const url=new URL(href);if(['ember.pavanp.me','estate.pavanp.me','forge.pavanp.me'].includes(url.hostname))return ''}catch{return ''}
  return href;
}
function action(label,href,cls='show-link'){
  const node=tag('a',label,cls);node.href=href;return node;
}
function metadata(project){
  const title=project?project.name+' Website Concept | Pavan Patel':'Website Design Concepts for Five Industries | Pavan Patel';
  const description=project?project.overview.slice(0,160):'Explore live website demonstrations for plumbing, landscaping, restaurants, automotive detailing and real estate, plus interactive games and creative experiments.';
  document.title=title;for(const selector of ['meta[name="description"]','meta[property="og:description"]','meta[name="twitter:description"]'])document.querySelector(selector)?.setAttribute('content',description);
  for(const selector of ['meta[property="og:title"]','meta[name="twitter:title"]'])document.querySelector(selector)?.setAttribute('content',title);
}
function projectCard(project){
  const article=tag('article',null,'show-project portfolio-project');
  article.dataset.category='portfolio';article.dataset.industry=project.industry.toLowerCase();article.dataset.portfolio=project.id;
  const visual=tag('div',null,'show-visual portfolio-visual '+project.tone);visual.dataset.tilt='';
  const frame=tag('div',null,'portfolio-frame');
  const desktop=tag('img',null,'portfolio-shot portfolio-shot-desktop');desktop.alt=project.name+' desktop homepage';desktop.loading='lazy';desktop.width=1440;desktop.height=960;media(desktop,project.desktopMedia);
  const phone=tag('img',null,'portfolio-shot portfolio-shot-phone');phone.alt=project.name+' mobile homepage';phone.loading='lazy';phone.width=390;phone.height=844;media(phone,project.phoneMedia);
  frame.append(desktop,phone);visual.append(frame,tag('span','DEMONSTRATION WEBSITE · CONCEPT','preview-label'));
  const meta=tag('div',null,'show-meta'),copy=tag('div');copy.append(tag('span',project.industry+' · Website concept','lab accent'),tag('h3',project.name),tag('p',project.overview));
  const controls=tag('div',null,'show-actions');controls.append(action('Inspect project ↗','#/work/'+project.id));
  const live=liveDemoUrl(project);if(live){const link=action('View live website ↗',live);link.target='_blank';link.rel='noopener';controls.append(link)}else if(project.domain){controls.append(tag('span','Live demo temporarily unavailable · see project preview','show-link'))}
  const similar=action('Request a similar website ↗','#/contact');similar.dataset.project=project.name;controls.append(similar);meta.append(copy,controls);article.append(visual,meta);return article;
}
function renderGrid(){
  const grid=work()?.querySelector('.show-grid');if(!grid)return;
  grid.querySelectorAll('[data-portfolio]').forEach(node=>node.remove());
  const legacy=new Set(portfolioDefaults.map(item=>item.name));
  grid.querySelectorAll('.show-project').forEach(node=>{if(legacy.has(node.querySelector('.show-meta h3')?.textContent))node.remove()});
  const before=grid.firstChild;
  for(const project of projects.filter(item=>item.enabled!==false))grid.insertBefore(projectCard(project),before);
  const vyra=[...grid.querySelectorAll('.show-project:not([data-portfolio])')].find(node=>node.querySelector('h3')?.textContent.trim()==='VYRA');
  const explore=vyra?.querySelector('[data-style]');if(explore){const inspect=action('Inspect project ↗','#/work/vyra');explore.replaceWith(inspect)}
  const device=work().querySelector('[data-device][aria-pressed=true]')?.dataset.device;
  if(device)grid.querySelectorAll('.show-visual').forEach(node=>node.dataset.format=device);
  const filter=work().querySelector('.show-filters');
  const previous=filter.value;
  const industries=new Set(projects.filter(item=>item.enabled!==false).map(item=>item.industry));
  filter.querySelector('optgroup').replaceChildren(...[...industries].map(name=>new Option(name,'industry:'+name.toLowerCase())));
  if([...filter.options].some(opt=>opt.value===previous))filter.value=previous;
  else filter.value=industries.size?'portfolio':'all';
  filter.onchange=filterGrid;
  filterGrid();
}

function filterGrid(){
  const page=work();
  const value=page.querySelector('.show-filters').value;
  const industry=value.startsWith('industry:')?value.slice(9):'';
  for(const item of page.querySelectorAll('.show-project')){
    const match=value==='all' || (industry ? item.dataset.industry===industry : value===item.dataset.category);
    item.hidden=item.dataset.studioHidden==='true' || !match;
  }
}

function renderFeatured(){
  const rail=document.querySelector('#studio-index .index-scenes');if(!rail)return;
  rail.querySelectorAll('[data-portfolio-feature]').forEach(node=>node.remove());
  const before=rail.firstChild;
  const featured=projects.filter(item=>item.enabled!==false && item.featured && item.desktopMedia).slice(0,6);
  rail.closest('#studio-index').classList.toggle('no-projects',!featured.length);
  for(const project of featured){
    const link=action('', '#/work/'+project.id,'index-scene portfolio-feature');link.dataset.portfolioFeature=project.id;
    const image=tag('img');image.alt='';image.loading='lazy';image.width=720;image.height=480;media(image,project.desktopMedia);
    const caption=tag('div',null,'index-caption');caption.append(tag('strong',project.name),tag('span',project.industry+' website concept ↗'));link.append(image,caption);rail.insertBefore(link,before);
  }
  rail.querySelectorAll('.index-scene:not([data-portfolio-feature])').forEach(node=>{if(node.matches('.index-aqua,.index-verdant,.index-vyra'))node.remove()});
}
function study(){
  const page=work();if(!page)return;
  let detail=page.querySelector('.portfolio-study');if(!detail){detail=tag('section',null,'study-sheet portfolio-study');page.append(detail)}
  const match = location.hash.match(/^#\/work\/([a-z0-9]+(?:-[a-z0-9]+)*)$/);
  const project = match && [...projects,...legacyStudies.filter(item=>!projects.some(managed=>managed.id===item.id))].find(item=>item.id===match[1]&&item.enabled!==false);
  const active = Boolean(match);
  const entering=active && detail.dataset.slug!==match[1];
  if(active)detail.dataset.slug=match[1];else delete detail.dataset.slug;
  page.classList.toggle('reading-study',active);detail.hidden=!active;if(!active){if(document.body.dataset.rk==='work')metadata();return}
  if (!project) {
    document.title = 'Project unavailable | PAVANP';
    delete detail.dataset.study;
    const heading = tag('h2','This project is unavailable');
    heading.tabIndex = -1;
    detail.replaceChildren(heading,tag('p','The project may have moved or been removed from the public portfolio.'),action('Browse all work','#/work'));
    requestAnimationFrame(()=>heading.focus({preventScroll:true}));
    return;
  }
  metadata(project);
  detail.dataset.study=project.tone;detail.replaceChildren();
  detail.append(action('← All work','#/work'),tag('small','Demonstration website · '+project.industry));
  const title=tag('h2',project.name);title.tabIndex=-1;detail.append(title,tag('p',project.overview,'need'));
  const layout=tag('div',null,'study-layout'),board=tag('div',null,'study-board'),devices=tag('div',null,'study-devices');devices.setAttribute('role','group');devices.setAttribute('aria-label','Preview size');
  for(const [size,label] of [['desktop','Desktop'],['phone','Mobile']]){const button=tag('button',label);button.type='button';button.dataset.size=size;button.setAttribute('aria-pressed',String(size==='desktop'));devices.append(button)}
  const screen=tag('div',null,'study-screen'),image=tag('img');image.alt=project.name+' desktop screenshot';image.width=1440;image.height=960;media(image,project.desktopMedia);screen.append(image);board.append(devices,screen);
  const aside=tag('aside');aside.append(tag('h3','Design direction'),tag('p',project.design));
  for(const [heading,value] of [['Key functionality',project.features],['Technology',project.technology]]){aside.append(tag('h3',heading));const list=tag('ul');for(const item of lines(value))list.append(tag('li',item));aside.append(list)}
  const live=liveDemoUrl(project);if(live){const launch=action('View live website ↗',live,'portfolio-primary');launch.target='_blank';launch.rel='noopener';aside.append(launch)}else if(project.domain){aside.append(tag('p','Live demo temporarily unavailable. The project screenshots below are still available.'))}
  const brief=action('Request a similar website ↗','#/plan','portfolio-secondary');Object.assign(brief.dataset,{case:project.name,caseIndustry:project.businessType,caseStyle:project.style,casePalette:project.palette});aside.append(brief);
  const enquire=action('Start a project enquiry ↗','#/contact','portfolio-secondary');enquire.dataset.project=project.name;aside.append(enquire);
  const bookmark=tag('button','☆ Save project','portfolio-secondary');bookmark.type='button';bookmark.dataset.saveStudy='';aside.append(bookmark);
  layout.append(board,aside);detail.append(layout);
  window.dispatchEvent(new Event('studio:bookmark-ready'));
  devices.onclick=event=>{const button=event.target.closest('[data-size]');if(!button)return;devices.querySelectorAll('button').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));screen.dataset.size=button.dataset.size;image.alt=project.name+' '+button.dataset.size+' screenshot';media(image,button.dataset.size==='phone'?project.phoneMedia:project.desktopMedia)};
  if(entering){scrollTo(0,0);requestAnimationFrame(()=>detail.querySelector('h2')?.focus({preventScroll:true}))}
}
function render(next){
  projects=cleanPortfolio(next);window.PPPortfolio=[...projects,...legacyStudies.filter(legacy=>!projects.some(project=>project.id===legacy.id))].map(project=>({...project}));
  let graph=document.querySelector('#portfolio-jsonld');if(!graph){graph=document.createElement('script');graph.id='portfolio-jsonld';graph.type='application/ld+json';document.head.append(graph)}
  graph.textContent=JSON.stringify({'@context':'https://schema.org','@type':'ItemList',name:'PAVANP demonstration websites',itemListElement:projects.filter(item=>item.enabled!==false).map((project,index)=>({'@type':'ListItem',position:index+1,item:{'@type':'CreativeWork',name:project.name,description:project.overview,genre:project.industry,url:liveDemoUrl(project)||'https://pavanp.me/#/work/'+project.id}}))});
  renderGrid();renderFeatured();study();
  renderSpotlight();
}

// Keep the example, its caption and its destination tied to one published record.
function renderSpotlight(){
  const region=document.querySelector('.spotlight');
  if(!region)return;
  const items=projects.filter(item=>item.enabled!==false && item.featured && item.desktopMedia);
  region.hidden=!items.length;
  if(!items.length)return;
  const link=region.querySelector('.hero-project');
  const controls=region.querySelector('.project-switch');
  controls.hidden=items.length<2;
  let index=Math.max(0,items.findIndex(item=>link.hash==='#/work/'+item.id));
  function show(offset){
    index=(index+offset+items.length)%items.length;
    const item=items[index];
    link.href='#/work/'+item.id;
    link.querySelector('strong').textContent=item.name;
    const current=link.querySelector('img');
    if(current.getAttribute('src')===item.desktopMedia)return;
    const next=tag('img');
    next.alt='';
    next.onerror=()=>{next.hidden=true};
    current.replaceWith(next);
    media(next,item.desktopMedia);
  }
  controls.firstElementChild.onclick=()=>show(-1);
  controls.lastElementChild.onclick=()=>show(1);
  show(0);

}
export function installPortfolio(next=portfolioDefaults){
  if(!installed){installed=true;addEventListener('hashchange',study);addEventListener('studio:route',study);addEventListener('studio:catalogue',filterGrid);addEventListener('studio:portfolio',event=>render(event.detail?.projects));}
  render(next);
}
