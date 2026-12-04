import {experiences,destinations} from '../assets/adaptive/catalog.js';
import {industries,types,styles,features,faqs} from '../assets/sales-options.js';
import {readBackup} from './website-backups.js';
import {connectCanvas} from './canvas.js';
import {sectionTargets} from '../assets/studio/builder.js';
import {openInbox} from './inbox.js?v=sales-1';
import {openCrm} from './crm.js';
import {catalogues, request, confirmedRevision, native, pageRecord, blockRecord, nativeTargets, kinds, tag, safeLink, signedMedia, destination} from '../assets/studio/model.js?v=sales-1';
import {fitWidths, spacing, blockLayouts, effects, triggers, templates, pageSlug, slugPattern, uuidPattern, resolvePage} from '../assets/studio/builder.js';
import {portfolioDefaults,portfolioRecord} from '../assets/portfolio-data.js';

const byId = id => document.getElementById(id);
const status = message => { byId('status').textContent = message; };
let documentDraft, revision, selected, previewTimer, previewSequence = 0, fieldSequence = 0;
let view = 'page', dirty = false, busy = false, builderReady = false, portfolioReady = false, salesReady = false;
const current = () => documentDraft.pages.find(page => page.id === selected);

const controls=new WeakMap();
let autosave, snapshot='', past=[], future=[];
function remember(){
  const next=JSON.stringify(documentDraft);
  if(next!==snapshot){if(snapshot)past.push(snapshot);if(past.length>35)past.shift();future=[];snapshot=next}
  byId('undo').disabled=!past.length;byId('redo').disabled=!future.length;
}
function mark(refresh=true){
  remember();
  clearTimeout(autosave);
  function saveWhenIdle(){
    if(!dirty)return;
    if(busy){autosave=setTimeout(saveWhenIdle,1000);return}
    task(()=>save(false));
  }
  autosave=setTimeout(saveWhenIdle,2400);
  dirty = true;
  status('Unsaved changes');
  if(refresh)schedulePreview();
}

function studioSession(){
  try{
    const session=JSON.parse(localStorage.getItem('pp-session')||sessionStorage.getItem('pp-session')||'null');
    return session?.exp>Date.now() && session.access?session:null;
  }catch{return null}
}
const sessionToken=()=>studioSession()?.access||'';
function watchSession(initial){
  let expiry;
  function check(){
    clearTimeout(expiry);
    const session=studioSession();
    if(!session||session.id!==initial.id){
      dirty=false;
      document.body.replaceChildren();
      location.reload();
      return;
    }
    expiry=setTimeout(check,Math.min(2147483647,session.exp-Date.now()+50));
  }
  addEventListener('pageshow',event=>{if(event.persisted)check()});
  addEventListener('storage',event=>{if(event.key==='pp-session'||event.key===null)check()});
  check();
}

async function api(path, options){
  const token = sessionToken();
  if(!token) throw Error('Your session expired. Sign in through Account and reopen Studio.');
  return request(path,options,token);
}

function action(text, callback){
  const button = tag('button',text);
  button.type = 'button';
  button.onclick = callback;
  return button;
}

function field(object,key,title,options={}){
  const label = tag('label');
  const caption = tag('span',title);
  caption.id = 'field-caption-'+(++fieldSequence);
  const input = tag(options.values ? 'select' : options.multiline ? 'textarea' : 'input');
  input.setAttribute('aria-labelledby',caption.id);
  if(options.values){
    for(const [value,name] of options.values.map(item=>Array.isArray(item) ? item : [item,item])) input.add(new Option(name,value));
  } else if (!options.multiline) input.type = options.type || 'text';
  if (options.code) input.className = 'source';
  if (options.min != null) input.min = options.min;
  if (options.max != null) input.max = options.max;
  if (options.maxLength != null) input.maxLength = options.maxLength;
  if(input.type === 'checkbox') input.checked = object[key] ?? options.initial ?? true;
  else input.value = object[key] ?? options.initial ?? '';
  if(!controls.has(object))controls.set(object,new Map());
  controls.get(object).set(key,input);
  input.oninput = () => {
    object[key] = input.type === 'checkbox' ? input.checked : options.numeric ? (input.value === '' ? null : input.valueAsNumber) : input.value;
    mark();
    options.refresh?.();
  };
  label.append(caption,input);
  if(options.code){
    input.spellcheck=false;
    const details=tag('details'),pre=tag('pre');details.append(tag('summary','Highlighted source'),pre);
    function highlight(){
      const parts=input.value.split(/("[^"\n]*"|'[^'\n]*'|<\/?[a-zA-Z][\w-]*|\b(?:function|const|let|return|class|if|else|async|await)\b)/g);
      pre.replaceChildren(...parts.map((part,i)=>tag(i%2?'b':'span',part)));
    }
    details.ontoggle=()=>{if(details.open)highlight()};input.addEventListener('input',()=>{if(details.open)highlight()});label.append(details);
  }
  return label;
}

function move(list,from,to){
  if(from<0 || to<0 || to>=list.length || from===to) return;
  list.splice(to,0,list.splice(from,1)[0]);
  mark();
  draw();
}

function orderButtons(list,index,limit=list.length){
  const row = tag('div',null,'actions');
  const up = action('Move up',()=>move(list,index,index-1));
  const down = action('Move down',()=>move(list,index,index+1));
  up.disabled = index===0;
  down.disabled = index>=limit-1;
  row.append(up,down);
  return row;
}

function dragHandle(handle,target,list,index,limit=list.length){
  handle.draggable = true;
  handle.addEventListener('dragstart',event=>{
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/studio-order',JSON.stringify([selected,list===current()?.blocks ? 'blocks' : 'sections',index]));
  });
  target.ondragover = event => {
    if(event.dataTransfer.types.includes('text/studio-order')) event.preventDefault();
  };
  target.ondrop = event => {
    event.preventDefault();
    try {
      const [id,type,from] = JSON.parse(event.dataTransfer.getData('text/studio-order'));
      if(id===selected && list===current()?.[type] && Number.isInteger(from) && from<limit && index<limit) move(list,from,index);
    } catch {}
  };
}

function removeItem(list,item,question){
  if(!confirm(question)) return;
  list.splice(list.indexOf(item),1);
  mark();
  draw();
}

function initialise(stored){
  documentDraft = stored;
  documentDraft.site ||= {};
  documentDraft.site.portfolio ||= structuredClone(portfolioDefaults);
  documentDraft.components ||= [];
  documentDraft.templates ||= [];
  for(const page of documentDraft.pages){
    page.catalogue ||= {};
    if(page.route==='home'&&page.catalogue['Featured projects']&&!page.catalogue['Other featured projects']){
      const legacy=page.catalogue['Featured projects'],item=legacy.find(entry=>entry.name==='NIGHTLINE')||legacy[3];
      page.catalogue['Other featured projects']=item?[{...item,name:'NIGHTLINE',index:0}]:[];delete page.catalogue['Featured projects'];
    }
    if(page.route==='work'&&page.catalogue.Projects&&!page.catalogue['Other projects']){
      const legacy=page.catalogue.Projects,schema=catalogues.work['Other projects'];
      page.catalogue['Other projects']=schema.names.map((name,index)=>{const item=legacy.find(entry=>entry.name===name);return item&&{...item,name,index}}).filter(Boolean);delete page.catalogue.Projects;
    }
    page.blocks ||= [];
    page.sections ||= [];
    for(const entry of nativeTargets(page)){
      const found = entry.target ? page.sections.some(section=>section.target===entry.target) : page.sections.some(section=>!section.target && section.index===entry.index);
      if(!found) page.sections.push(entry);
    }
  }
  selected = documentDraft.pages[0]?.id;
  view = 'page';
}

function duplicate(page){
  const copy = structuredClone(page);
  copy.id = crypto.randomUUID();
  copy.title += ' copy';
  copy.slug = builderReady ? pageSlug(copy.title,documentDraft.pages) : '';
  copy.route = '';
  copy.sections = [];
  delete copy.catalogue;
  copy.blocks.forEach(block=>block.id=crypto.randomUUID());
  documentDraft.pages.push(copy);
  selected = copy.id;
  mark();
  draw();
}

function listPages(){
  byId('pages').replaceChildren(...documentDraft.pages.map(page=>{
    const button = action(page.title || 'Untitled',()=>{selected=page.id;openEditorView('page');});
    button.setAttribute('aria-current',String(view==='page' && selected===page.id));
    return button;
  }));
  const page = current();
  const business = ['inbox','crm'].includes(view);
  byId('inbox').setAttribute('aria-current',String(view==='inbox'));
  byId('crm').setAttribute('aria-current',String(view==='crm'));
  byId('return-editor').hidden = !business;
  byId('selected-title').textContent = view==='site'?'Site settings':view==='components'?'Reusable sections':view==='crm' ? 'CRM' : view==='inbox' ? 'Project requests' : page?.title || 'Pages';
  const link = byId('public-url');
  link.hidden = business || !page;
  if(page) link.href = destination(page);
  byId('preview').disabled = business || !page;
  for(const id of ['save','publish']) byId(id).hidden = business;
}

function drawLayers(){
  const strip = tag('div',null,'layer-strip');
  const page = current();
  byId('layers').replaceChildren(tag('h2','Section order'),strip);
  if(!page?.blocks.length){
    strip.append(tag('p',page?.route?'Select text, a link or an image in the preview to edit it. Double-click selected text to type on the page.':'Add sections from the inspector.','help'));
    return;
  }
  page.blocks.forEach((block,index)=>{
    const content = block.component ? documentDraft.components.find(item=>item.id===block.component)?.block : block;
    const button = action(content?.title || content?.kind || 'Reusable section',()=>{
      if(view!=='page'){view='page';draw();}
      const card = byId('editor').querySelector('[data-block-index="'+index+'"]');
      if(card){card.open=true;card.querySelector('summary').focus();}
    });
    dragHandle(button,button,page.blocks,index);
    strip.append(button);
  });
}

function drawLibrary(){
  byId('library').replaceChildren(...documentDraft.media.filter(media=>(media.name+' '+(media.folder||'')).toLowerCase().includes(byId('media-search').value.toLowerCase())).map(media=>{
    const line = tag('div');
    const usage=documentDraft.pages.filter(p=>p.blocks.some(b=>b.media===media.path)).map(p=>p.title);
    if(documentDraft.site.portfolio?.some(project=>project.desktopMedia===media.path||project.phoneMedia===media.path))usage.push('Portfolio');
    line.append(tag('p',media.name),tag('small',[media.path.split('.').pop().toUpperCase(),media.size && Math.ceil(media.size/1024)+' KB',...usage].filter(Boolean).join(' · ')),action('Open',()=>task(async()=>{
      const tab = window.open('about:blank','_blank');
      if(!tab) throw Error('Allow a new tab to open the media.');
      tab.opener = null;
      try { tab.location = await signedMedia(media.path,sessionToken()); }
      catch(error) { tab.close(); throw error; }
    })),action('Remove',()=>{
      const inUse = documentDraft.pages.some(p=>p.sections.some(s=>Object.values(s.visual||{}).some(v=>v.media===media.path))) || documentDraft.pages.some(page=>page.blocks.some(block=>block.media===media.path)) ||
        documentDraft.components.some(item=>item.block.media===media.path) || documentDraft.site.portfolio?.some(project=>project.desktopMedia===media.path||project.phoneMedia===media.path) ||
        documentDraft.templates.some(item=>item.design.blocks.some(block=>block.media===media.path));
      if(inUse) return status('Remove this media from its sections before removing it from the library.');
      removeItem(documentDraft.media,media,'Remove the file from the library? Published versions keep their files.');
    }));
    const details=tag('details');details.append(tag('summary','File details'),field(media,'name','File name'),field(media,'folder','Collection'),field(media,'alt','Default description'));
    if(/\.(jpg|png|avif|webp)$/.test(media.path))details.append(action('Preview image',()=>task(async()=>{
      const img=tag('img');img.alt=media.alt||media.name;img.style.maxWidth='100%';img.src=await signedMedia(media.path,sessionToken());details.querySelector('img')?.remove();details.append(img);
    })));
    line.append(details);return line;
  }));
}

function blockFields(block,onTitle){
  const fields = tag('div',null,'fields');
  fields.append(field(block,'kind','Content type',{values:builderReady ? kinds : kinds.filter(kind=>kind!=='Custom code'),refresh:()=>{
    if(onTitle) onTitle();
    code.hidden = block.kind!=='Custom code';
  }}),field(block,'title','Heading',{refresh:onTitle}),field(block,'body','Copy',{multiline:true}),
    field(block,'price','Price or scope'),field(block,'label','Button text'),field(block,'url','Button destination'),
    field(block,'media','Media',{values:[['','None'],...documentDraft.media.map(media=>[media.path,media.name])]}),
    field(block,'alt','Image description or media label'),field(block,'enabled','Visible',{type:'checkbox'}));
  const code = tag('details');
  if(builderReady){
    fields.append(field(block,'layout','Section layout',{values:blockLayouts}),field(block,'motion','Scroll effect',{values:effects}),
      field(block,'trigger','Scroll trigger',{values:triggers}),field(block,'padding','Vertical padding in pixels',{type:'number',min:0,max:160}));
    code.hidden = block.kind!=='Custom code';
    code.append(tag('summary','Custom HTML, CSS and JavaScript'),tag('p','This section runs in an isolated frame. Use inline code and embedded data media. The frame cannot read the site’s login state. Fetches, embeds and form submissions are blocked.','help'),
      field(block,'codeEnabled','Run this custom section',{type:'checkbox',initial:false}),
      field(block,'codeHeight','Height in pixels',{type:'number',initial:360,min:160,max:1200}),
      field(block,'html','HTML',{multiline:true,code:true}),field(block,'css','CSS',{multiline:true,code:true}),field(block,'js','JavaScript',{multiline:true,code:true}));
    fields.append(code);
  }
  return fields;
}

function pageEditor(editor,page){
  editor.append(tag('h2',page.route ? 'Built-in page' : 'Page settings'));
  const settings = tag('div',null,'fields');
  settings.append(field(page,'title','Page name',{refresh:listPages}),field(page,'heading','Display heading'),
    field(page,'intro','Introduction',{multiline:true}),field(page,'description','Search description',{multiline:true}),
    field(page,'seoTitle','Search title'),field(page,'accent','Accent colour',{type:'color'}),
    field(page,'typeface','Typography',{values:['studio','editorial','mono']}),field(page,'layout','Composition',{values:['spread','column']}),
    field(page,'motion','Default scroll effect',{values:builderReady ? effects.slice(1) : effects.filter(([value])=>['slide','reveal','still'].includes(value))}),
    field(page,'intensity','Motion intensity',{values:[['0','None'],['0.5','Subtle'],['1','Standard'],['2','Strong']]}),
    field(page,'enabled',page.route?'Publish customisations':'Include page in release',{type:'checkbox'}));
  if(builderReady){
    settings.append(field(page,'spacing','Section spacing',{values:spacing}),
      field(page,'tone','Page palette',{values:[['','Site'],['paper','Paper'],['night','Night']]}),field(page,'trigger','Default scroll trigger',{values:triggers}),
      field(page,'width','Maximum content width in pixels',{type:'number',min:420,max:1920}));
    if(!page.route) settings.append(field(page,'slug','Custom URL slug',{refresh:listPages}),
      field(page,'category','Edition type',{values:[['','Page'],['article','Article'],['project','Project'],['service','Service'],['play','Game, tool or experiment']]}),
      field(page,'date','Article publication date',{type:'date'}));
  }
  const actions = orderButtons(documentDraft.pages,documentDraft.pages.indexOf(page));
  actions.append(action(page.route ? 'Duplicate custom content' : 'Duplicate page',()=>duplicate(page)),
    action(page.route?'Remove customisations':'Delete page',()=>{
      const referenced = documentDraft.site.links?.some(link=>link.pageId===page.id);
      if(!confirm(referenced?'Remove this page from the draft and remove menu links to it?':'Remove this page from the draft?')) return;
      const currentIndex = documentDraft.pages.indexOf(page);
      documentDraft.pages.splice(currentIndex,1);
      if(referenced) documentDraft.site.links = documentDraft.site.links.filter(link=>link.pageId!==page.id);
      selected = documentDraft.pages[Math.min(currentIndex,documentDraft.pages.length-1)]?.id;
      mark();draw();
    }));
  if(builderReady && !page.route) actions.append(action('Save as template',()=>{
    const {id,slug,title,enabled,...design}=resolvePage(structuredClone(page),documentDraft.components);
    design.blocks.forEach(block=>delete block.component);
    documentDraft.templates.push({id:crypto.randomUUID(),name:title || 'Untitled page',design});
    mark();
    status('Template added to the draft library. Save the draft to keep it.');
  }));
  if(page.route){const advanced=tag('details');advanced.append(tag('summary','Page settings and additional content'),settings,actions);editor.append(advanced)}
  else editor.append(settings,actions);

  if(page.route) {
    editor.append(tag('h3','Built-in sections'));
    const originalCount = page.sections.filter(section=>!section.target).length;
    for(const [index,section] of page.sections.entries()){
      if(section.target && !builderReady) continue;
      const card = tag('details'), summary = tag('summary',section.name);
      card.append(summary,field(section,'enabled','Visible',{type:'checkbox'}),field(section,'heading','Heading'),
        field(section,'body','Introduction',{multiline:true}));
      if(!section.target){
        dragHandle(summary,card,page.sections,index,originalCount);
        card.append(orderButtons(page.sections,index,originalCount));
      }
      editor.append(card);
    }
  }
  for(const [group,schema] of Object.entries(catalogues[page.route]||{})){
    const list = ((page.catalogue ||= {})[group] ||= schema.names.map((name,index)=>({name,index,enabled:true})));
    const shelf = tag('details');
    shelf.append(tag('summary','Edit existing '+group.toLowerCase()));
    for(const [position,item] of list.entries()){
      const card = tag('fieldset');
      card.dataset.catalogueIndex=String(item.index);
      card.append(tag('legend',item.name),field(item,'enabled','Visible',{type:'checkbox'}));
      for(const key of Object.keys(schema.fields)) card.append(field(item,key,key[0].toUpperCase()+key.slice(1),{multiline:['description','deliverables','approach'].includes(key)}));
      card.append(orderButtons(list,position));
      shelf.append(card);
    }
    editor.append(shelf);
  }

  editor.append(tag('h3','Content sections'));
  for(const [index,block] of page.blocks.entries()){
    const card = tag('details'), summary = tag('summary',block.title || block.kind);
    card.dataset.blockIndex = index;
    card.append(summary);
    dragHandle(summary,card,page.blocks,index);
    const bar = orderButtons(page.blocks,index);
    if(block.component){
      const source = documentDraft.components.find(item=>item.id===block.component);
      summary.textContent = source?.name || 'Reusable section';
      card.append(tag('p','Changes to the library section appear here at the next publication.','help'),field(block,'enabled','Visible',{type:'checkbox'}));
      if(source) bar.append(action('Detach',()=>{
        const detached = {...source.block,id:block.id,enabled:block.enabled!==false};
        page.blocks[index] = detached;
        mark();draw();
      }));
    } else {
      card.append(blockFields(block,()=>{summary.textContent=block.title||block.kind;drawLayers();}));
      if(builderReady) bar.append(action('Save as reusable',()=>{
        documentDraft.components.push({id:crypto.randomUUID(),name:block.title || block.kind,block:{...block}});
        mark();draw();
      }));
    }
    bar.append(action('Duplicate',()=>{page.blocks.splice(index+1,0,{...block,id:crypto.randomUUID()});mark();draw();}),
      action('Remove',()=>removeItem(page.blocks,block,'Remove this section?')));
    card.append(bar);
    editor.append(card);
  }
  const presets={Blank:{},Hero:{layout:'feature'},Services:{kind:'Service'},Portfolio:{kind:'Project'},Gallery:{kind:'Project',layout:'split'},Pricing:{kind:'Package'},FAQ:{kind:'Story'},'Contact form link':{url:'/#/contact',label:'Open enquiry form'},'Call to action':{label:'Start a project',url:'/#/contact'},'Text and image':{layout:'split'},'Custom content':{kind:'Custom code'}};
  const preset=tag('select');preset.setAttribute('aria-label','Section template');
  for(const name of Object.keys(presets))if(builderReady||name!=='Custom content')preset.add(new Option(name,name));
  editor.append(preset,action('Add section',()=>{
    page.blocks.push({...blockRecord(),...presets[preset.value]});
    mark();draw();
    const last = editor.querySelector('[data-block-index="'+(page.blocks.length-1)+'"]');
    last.open = true;
    last.querySelector('summary').focus();
  }));
  if (builderReady && documentDraft.components.length) {
    const select = tag('select');
    select.setAttribute('aria-label','Reusable section');
    for (const item of documentDraft.components) select.add(new Option(item.name,item.id));
    const row = tag('div',null,'actions');
    row.append(select,action('Insert reusable section',()=>{
      if (!select.value) return;
      page.blocks.push({id:crypto.randomUUID(),component:select.value,enabled:true});
      mark();draw();
    }));
    editor.append(row);
  }
}

function adaptiveEditor(editor,sales){
  const adaptive=tag('details');
  adaptive.append(tag('summary','Adaptive experiences'));
  const variants=sales.adaptive ||= {};
  const actions=Object.entries(destinations).map(([id,[label]])=>[id,label]);
  for(const [id,[name,heading,intro,first,second]] of Object.entries(experiences)){
    const config=variants[id] ||= {},group=tag('fieldset');
    group.append(tag('legend',name),field(config,'heading','Hero heading',{initial:heading,maxLength:80}),
      field(config,'intro','Introduction',{initial:intro,maxLength:240}),
      field(config,'first','First recommendation',{initial:first,values:actions}),
      field(config,'second','Second recommendation',{initial:second,values:actions}));
    adaptive.append(group);
  }
  const rule=variants.industryRule ||= {};
  const conditions=tag('fieldset');
  conditions.append(tag('legend','Business industry recommendation'),
    field(rule,'enabled','Enable industry recommendations',{type:'checkbox'}),
    field(rule,'industry','Apply to industry',{initial:'',values:[['','Every industry'],...Object.keys(industries)]}),
    field(rule,'lead','Lead with',{initial:'study',values:[['study','Matching concept when available'],['plan','Website planner']]}));
  adaptive.append(conditions);
  adaptive.open=view==='adaptive';editor.append(adaptive);
}

function siteEditor(editor){
  const notice = (documentDraft.notice ||= {title:'',body:'',enabled:false});
  editor.append(tag('h2','Site settings'),field(notice,'enabled','Show site notice',{type:'checkbox'}),
    field(notice,'title','Notice heading'),field(notice,'body','Notice text',{multiline:true}));
  if(!builderReady){
    editor.append(tag('p','Apply the Studio Builder migration to enable site settings and navigation.','help'));
    return;
  }
  const site = documentDraft.site;
  const links = (site.links ||= []);
  const typography=tag('select');typography.setAttribute('aria-label','Site typeface');
  for(const [key,label] of [['studio','Studio sans'],['editorial','Editorial serif'],['mono','Monospace']])typography.add(new Option(label,key));
  editor.append(typography,action('Apply typeface to all pages',()=>{
    documentDraft.pages.forEach(p=>p.typeface=typography.value);mark();draw();
  }));
  for(const [position,selector,flag] of [
    ['header','nav.top .links a[href]','replaceNav'],
    ['footer','[data-studio-footer-group] a[href]','replaceFooter']
  ]){
    if(site[flag])continue;
    editor.append(action('Edit existing '+position+' links',()=>{
      const anchors=byId('proof').querySelector('iframe')?.contentDocument?.querySelectorAll(selector);
      if(!anchors?.length){status('Select a built-in page and wait for its preview to load first.');return}
      for(const anchor of anchors){
        const url=anchor.getAttribute('href'),label=anchor.textContent.trim();
        if(!links.some(link=>link.url===url && link.label===label && [position,'both'].includes(link.position)))links.push({label,url,position});
      }
      site[flag]=true;mark();draw();
    }));
  }
  const settings = tag('div',null,'fields');
  settings.append(field(site,'headerLabel','Header wordmark'),field(site,'footerText','Footer description',{multiline:true}),
    field(site,'theme','Site background',{values:[['','Default'],['ink','Ink'],['plum','Plum'],['forest','Forest']]}),
    field(site,'accent','Brand accent',{type:'color',initial:'#ff8750'}),
    action('Use default accent',()=>{delete site.accent;mark();draw();}),
    field(site,'welcome','Show welcome message',{type:'checkbox'}),field(site,'motion','Enable site transitions and motion',{type:'checkbox'}),
    field(site,'webgl','Enable ambient WebGL and Lab shader',{type:'checkbox'}),
    field(site,'transition','Page transition',{values:[['','Studio wipe'],['focus','Focus shift'],['dissolve','Dissolve']]}),
    field(site,'transitionMs','Page transition in milliseconds',{type:'number',initial:500,min:180,max:900}),
    field(site,'replaceNav','Use custom links as primary menu',{type:'checkbox',initial:false}),
    field(site,'replaceFooter','Use custom links in the footer menu',{type:'checkbox',initial:false}));
  editor.append(settings,tag('h3','Navigation links'));
  links.forEach((link,index)=>{
    const card = tag('fieldset');
    card.append(tag('legend',link.label || 'Navigation link'),field(link,'label','Label'),
      field(link,'pageId','Page',{values:[['','Use a URL'],...documentDraft.pages.map(page=>[page.id,page.title])]}),
      field(link,'url','URL for a manual link'),field(link,'position','Show in',{values:[['both','Header and footer'],['header','Header'],['footer','Footer']]}));
    const bar = orderButtons(links,index);
    bar.append(action('Remove',()=>removeItem(links,link,'Remove this navigation link?')));
    card.append(bar);
    editor.append(card);
  });
  editor.append(action('Add navigation link',()=>{links.push({label:'',url:'',pageId:'',position:'both'});mark();draw();}));
  const sales = site.sales ||= {};
  if(salesReady)adaptiveEditor(editor,sales);
  if(!salesReady)editor.append(tag('p','Sales settings can be saved as a draft. Apply Supabase migration 008 before publishing them.','help'));
  const pricing = sales.pricing ||= {enabled:false,base:{},styles:{},features:{}};
  const prices = tag('details');
  prices.append(tag('summary','Website configurator pricing'),tag('p','AUD. The base includes one page. Enter 0 for included items and leave unpriced items blank. Visitors see Request a quote until an enabled rate card covers their full scope.','help'));
  const priceField = (object,key,label)=>{
    const control=field(object,key,label,{type:'number',numeric:true,min:0,max:1000000});
    control.querySelector('input').step='0.01';
    return control;
  };
  prices.append(field(pricing,'enabled','Enable indicative estimates',{type:'checkbox'}),...types.map(key=>priceField(pricing.base,key,key)),priceField(pricing,'page','Additional page'));
  for(const [title,items,group] of [['Design adjustments',styles,pricing.styles],['Optional features',features,pricing.features]]){
    const section=tag('fieldset');section.append(tag('legend',title),...items.map(key=>priceField(group,key,key)));prices.append(section);
  }

  const recommendations = sales.recommendations ||= {};
  const recommendationFields = tag('details');
  recommendationFields.append(tag('summary','Industry recommendations'),tag('p','Choose a published demonstration for each industry. Use the Portfolio demonstrations section below to manage the project itself.','help'));
  for(const [industry,[project]] of Object.entries(industries)){
    const values=[['','No demonstration'],...(site.portfolio||portfolioDefaults).map(item=>[item.id,item.name])];
    recommendationFields.append(field(recommendations,industry,industry,{values,initial:project}));
  }
  const questions = sales.faqs ||= faqs.map(([question,answer])=>({question,answer}));
  const faqEditor = tag('details');
  faqEditor.append(tag('summary','Sales FAQs'));
  for(const question of questions)faqEditor.append(field(question,'question','Question'),field(question,'answer','Answer',{multiline:true}));
  const labels = sales.labels ||= {};
  const optionFields = tag('details');
  optionFields.append(tag('summary','Configurator option labels'),tag('p','Rename customer-facing options while keeping saved briefs and pricing rules tied to their original values.','help'));
  for(const [key,title,items] of [['industry','Industries',Object.keys(industries)],['type','Website types',types],['style','Design directions',styles],['feature','Features',features]]){
    const group=tag('fieldset');group.append(tag('legend',title));
    const values = labels[key] ||= {};
    group.append(...items.map(item=>field(values,item,item,{initial:item,maxLength:80})));
    optionFields.append(group);
  }
  editor.append(prices,recommendationFields,optionFields,faqEditor);
  const portfolio=(site.portfolio ||= structuredClone(portfolioDefaults));
  editor.append(tag('h3','Portfolio demonstrations'),tag('p','These projects appear on the homepage, Work page, project guide and enquiry journey. Upload screenshots in the Media library, then choose them here.','help'));
  if(!portfolioReady)editor.append(tag('p','Portfolio drafts can be prepared here. Apply Supabase migration 007 before publishing portfolio changes.','help'));
  const mediaOptions=()=>[['','None'],...documentDraft.media.filter(media=>/\.(jpg|jpeg|png|webp|avif)$/i.test(media.path)).map(media=>[media.path,media.name])];
  for(const [index,project] of portfolio.entries()){
    const card=tag('details'),summary=tag('summary',project.name||'Untitled project');
    const desktop=[[project.desktopMedia,project.desktopMedia?'Current built-in screenshot':'None'],...mediaOptions()].filter((item,i,list)=>list.findIndex(row=>row[0]===item[0])===i);
    const phone=[[project.phoneMedia,project.phoneMedia?'Current built-in screenshot':'None'],...mediaOptions()].filter((item,i,list)=>list.findIndex(row=>row[0]===item[0])===i);
    card.append(summary,field(project,'enabled','Visible',{type:'checkbox'}),field(project,'featured','Feature on homepage',{type:'checkbox'}),
      field(project,'name','Project name',{refresh:()=>summary.textContent=project.name||'Untitled project'}),field(project,'id','URL name'),
      field(project,'industry','Industry'),field(project,'businessType','Planner business type',{values:['Local business','Creative studio','Professional services','Hospitality','Online store','Community organisation']}),
      field(project,'domain','Live HTTPS website'),field(project,'overview','Project overview',{multiline:true}),field(project,'design','Design explanation',{multiline:true}),
      field(project,'features','Key features (one per line)',{multiline:true}),field(project,'technology','Technology (one per line)',{multiline:true}),
      field(project,'style','Planner style',{values:['Modern','Minimal','Luxury','Bold','Creative','Futuristic']}),
      field(project,'palette','Planner palette',{values:['Signal lime','Ocean blue','Forest green','Warm neutral','Electric violet']}),
      field(project,'tone','Presentation tone',{values:['aqua','verdant','ember','apex','estate','nightline','nova']}),
      field(project,'desktopMedia','Desktop screenshot',{values:desktop}),field(project,'phoneMedia','Mobile screenshot',{values:phone}));
    const bar=orderButtons(portfolio,index);bar.append(action('Remove project',()=>removeItem(portfolio,project,'Remove this portfolio project from the draft?')));card.append(bar);editor.append(card);
  }
  editor.append(action('Add demonstration website',()=>{portfolio.push(portfolioRecord());mark();draw();}));
}

function componentEditor(editor){
  editor.append(tag('h2','Reusable sections'));
  if(!builderReady){
    editor.append(tag('p','Apply the Studio Builder migration to enable reusable sections.','help'));
    return;
  }
  editor.append(tag('p','Insert a section on several pages. Edit it here to update every linked draft.','help'));
  for(const item of documentDraft.components){
    const card = tag('details'), summary = tag('summary',item.name);
    card.append(summary,field(item,'name','Library name',{refresh:()=>{summary.textContent=item.name;drawLayers();}}),
      blockFields(item.block,drawLayers),action('Delete library section',()=>{
        if(documentDraft.pages.some(page=>page.blocks.some(block=>block.component===item.id))) return status('Detach or remove this section from every page first.');
        removeItem(documentDraft.components,item,'Delete the reusable section?');
      }));
    editor.append(card);
  }
  editor.append(action('New reusable section',()=>{
    documentDraft.components.push({id:crypto.randomUUID(),name:'Untitled section',block:blockRecord()});
    mark();draw();
    editor.querySelector('details:last-of-type').open = true;
  }));
  editor.append(tag('h3','Page templates'));
  if(!documentDraft.templates.length) editor.append(tag('p','Save an edition as a template from its page settings.','help'));
  for(const item of documentDraft.templates){
    const card = tag('fieldset');
    card.append(tag('legend',item.name),field(item,'name','Template name'),
      action('Delete template',()=>removeItem(documentDraft.templates,item,'Delete this page template?')));
    editor.append(card);
  }
}

function draw(){
  byId('selection').hidden=true;
  byId('console').dataset.view=view;
  listPages();drawLibrary();drawLayers();
  const editor = byId('editor');
  editor.replaceChildren();
  if(view==='adaptive'){
    editor.append(tag('h2','PAVANP Adaptive'));
    if(salesReady){documentDraft.site ||= {};adaptiveEditor(editor,documentDraft.site.sales ||= {})}
    else editor.append(tag('p','Adaptive publishing requires the existing sales CMS migration 008.'));
  }else if(view==='site') siteEditor(editor);
  else if(view==='components') componentEditor(editor);
  else if(current()) pageEditor(editor,current());
  else editor.append(tag('p','Add a page to begin.'));
  schedulePreview();
}

function schedulePreview(){
  clearTimeout(previewTimer);
  previewTimer = setTimeout(renderPreview,480);
}

function renderPreview(){
  const page = current();
  const proof = byId('proof');
  if(!page){proof.replaceChildren(tag('p','Select or create a page to preview it.','help'));return;}
  byId('layers').querySelector('[data-content-finder]')?.remove();
  byId('selection').hidden=true;
  const frame = tag('iframe');
  frame.title = 'Draft preview · '+page.title;
  const old=proof.querySelector('iframe');
  if(old?.dataset.page===page.id){
    try{frame.dataset.scroll=String(old.contentWindow.scrollY)}catch{}
  }
  frame.dataset.page=page.id;
  const version = ++previewSequence;
  const send = () => {
    if (version!==previewSequence || !frame.isConnected) return;
    frame.contentWindow.postMessage({type:'studio-draft',page:resolvePage(page,documentDraft.components),site:documentDraft.site,pages:documentDraft.pages},location.origin);
  };
  frame.addEventListener('load',send,{once:true});
  frame.src = page.route ? '/?studio-preview=1#/'+(page.route==='home'?'':page.route) : '/edition/?studio-preview=1';
  proof.replaceChildren(frame);
}

for(const button of document.querySelectorAll('[data-viewport]')){
  button.onclick = () => {
    document.querySelectorAll('[data-viewport]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    byId('proof').style.setProperty('--viewport',fitWidths[button.dataset.viewport]);
  };
}
byId('preview').onclick = () => {
  const open = byId('console').classList.toggle('full-preview');
  byId('preview').setAttribute('aria-pressed',String(open));
  byId('preview').textContent = open ? 'Exit full preview' : 'Full preview';
};

async function task(callback){
  if(busy) return;
  busy=true;
  byId('console').inert=true;
  try { await callback(); }
  catch(error) { status(error.message); }
  finally { busy=false;byId('console').inert=false; }
}

async function history(){
  const rows = await api('/rest/v1/studio_versions?select=revision,published_at&order=revision.desc&limit=50');
  byId('history').replaceChildren(...rows.map(row=>action('Restore v'+row.revision,()=>task(async()=>{
    if(!confirm('Load this version into the editor? Publish the restored draft to roll back the live site.')) return;
    const [version] = await api('/rest/v1/studio_versions?select=document&revision=eq.'+row.revision);
    initialise(version.document);mark();draw();
  }))));
}

function validateBlock(block,label){
  if(block.url && !safeLink(block.url)) throw Error('Check button destinations on '+label+'.');
  if(block.kind==='Custom code' && [block.html,block.css,block.js].some(value=>(value?.length || 0)>50000)) throw Error('Limit each code field to 50,000 characters.');
}

async function save(publish){
  if(!builderReady)throw Error('Draft is still in this browser. Apply the Studio Builder migration in Supabase before saving or publishing. Export the draft to keep a backup.');
  const content = structuredClone(documentDraft);
  const savedSnapshot=JSON.stringify(documentDraft);
  const used = new Set();
  for(const page of content.pages){
    if(!page.title.trim()) throw Error('Each page needs a name.');
    if(page.slug){
      page.slug = page.slug.trim().toLowerCase();
      if(page.route || page.slug.length>80 || !slugPattern.test(page.slug) || uuidPattern.test(page.slug)) throw Error('Use a unique URL slug with letters, numbers and hyphens for '+page.title+'.');
      if(used.has(page.slug)) throw Error('Two pages use the URL slug '+page.slug+'.');
      used.add(page.slug);
    }
    for(const block of page.blocks) validateBlock(block,page.title);
  }
  for(const item of content.components) validateBlock(item.block,item.name);
  for(const link of content.site.links || []){
    if(!link.label?.trim() || !(link.pageId ? content.pages.some(page=>page.id===link.pageId) : safeLink(link.url))) {
      throw Error('Each navigation link needs a label and a valid page or URL.');
    }
  }
  const projectIds=new Set();
  for(const project of content.site.portfolio || []){
    project.id=String(project.id||'').trim().toLowerCase();project.name=String(project.name||'').trim();project.domain=String(project.domain||'').trim();
    if(!project.name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project.id) || projectIds.has(project.id))throw Error('Each portfolio project needs a name and unique URL name using letters, numbers and hyphens.');
    projectIds.add(project.id);
    if(project.domain){let url;try{url=new URL(project.domain)}catch{}if(!url||url.protocol!=='https:')throw Error('Use a full HTTPS live website address for '+project.name+'.')}
    for(const key of ['desktopMedia','phoneMedia'])if(project[key]&&!project[key].startsWith('/assets/')&&!content.media.some(media=>media.path===project[key]))throw Error('Choose a valid Media library screenshot for '+project.name+'.');
    if(project.enabled&&(!project.desktopMedia||!project.phoneMedia))throw Error('Choose desktop and mobile screenshots before making '+project.name+' visible.');
  }
  if(publish&&!portfolioReady&&JSON.stringify(content.site.portfolio||[])!==JSON.stringify(portfolioDefaults))throw Error('Apply Supabase migration 007 before publishing portfolio changes. Your draft has not been published.');
  if(!salesReady){
    const settings = content.site.sales;
    if(publish && settings && (settings.pricing?.enabled || Object.values(settings.labels||{}).some(group=>Object.keys(group).length) || Object.keys(settings.recommendations||{}).length || settings.faqs?.some((item,i)=>item.question!==faqs[i]?.[0]||item.answer!==faqs[i]?.[1])))throw Error('Apply Supabase migration 008 before publishing sales settings.');
  }
  status(publish?'Publishing to pavanp.me…':'Saving draft…');
  const next = await api('/rest/v1/rpc/studio_save',{method:'POST',body:JSON.stringify({expected:revision,content,publish_now:publish})});
  revision=confirmedRevision(revision,next);
  if(!publish && JSON.stringify(documentDraft)!==savedSnapshot){
    status('Newer edits awaiting autosave');
    return;
  }
  for(const [index,page] of content.pages.entries()) if(page.slug) documentDraft.pages[index].slug=page.slug;
  dirty=false;
  listPages();
  status((publish?'Published version ':'Saved draft ')+revision);
  if(publish) await history();
}

byId('save').onclick = () => task(()=>save(false));
byId('publish').onclick = () => { if(confirm('Publish this draft to PAVANP at pavanp.me?')) task(()=>save(true)); };
byId('site').onclick = () => openEditorView('site');
byId('components').onclick = () => openEditorView('components');
byId('newPage').onclick = () => {
  const form = byId('page-form');
  form.reset();
  form.elements.template.replaceChildren(new Option('Blank page',''));
  if(builderReady){
    for(const [key,template] of Object.entries(templates)) form.elements.template.add(new Option(template.label,key));
    for(const item of documentDraft.templates) form.elements.template.add(new Option(item.name,'template:'+item.id));
  }
  const routes = Object.keys(native).filter(route=>!documentDraft.pages.some(page=>page.route===route));
  for(const route of routes) form.elements.template.add(new Option('Restore built-in: '+route,'route:'+route));
  byId('page-dialog').showModal();
};
byId('cancel-page').onclick = () => byId('page-dialog').close();
byId('page-form').onsubmit = event => {
  event.preventDefault();
  const values = new FormData(event.currentTarget);
  const title = values.get('title').trim();
  if(!title) return;
  const type = values.get('template');
  const route = type.startsWith('route:') ? type.slice(6) : '';
  const page = pageRecord(title,route);
  if (type==='story') page.category='article';
  else if (type==='project' || type==='service') page.category=type;
  if(builderReady && !route) page.slug = pageSlug(title,documentDraft.pages);
  page.sections = nativeTargets(page);
  for (const [kind,heading] of templates[type]?.blocks || []) page.blocks.push({...blockRecord(kind),title:heading});
  if (type.startsWith('template:')) {
    const item = documentDraft.templates.find(template=>template.id===type.slice(9));
    if(item){
      const design=structuredClone(item.design);
      design.blocks.forEach(block=>block.id=crypto.randomUUID());
      Object.assign(page,design);
    }
  }
  documentDraft.pages.push(page);
  selected=page.id;
  byId('page-dialog').close();
  mark();openEditorView('page');
};

byId('upload').onchange = () => task(async()=>{
  let file = byId('upload').files[0];
  if(!file) return;
  if(byId('optimise').checked && ['image/jpeg','image/png','image/webp'].includes(file.type) && file.size<=20971520){
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,2200/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.84));
    if(blob && blob.type==='image/webp' && blob.size<file.size)file=new File([blob],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:blob.type});
  }
  const ext = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','video/mp4':'mp4','video/webm':'webm','application/pdf':'pdf'}[file.type];
  if(!ext || file.size>20971520) throw Error('Choose a supported file up to 20 MiB.');
  const path = crypto.randomUUID()+'.'+ext;
  await api('/storage/v1/object/studio-library/'+path,{method:'POST',headers:{'Content-Type':file.type},body:file});
  documentDraft.media.push({name:file.name,path,size:file.size});
  byId('upload').value='';
  mark();draw();
  await save(false);
});

async function openBusiness(next, id) {
  if(next==='inbox') await openInbox(byId('editor'),api,task,status,id);
  else await openCrm(byId('editor'),api,task,status,{enquiryId:id});
  view=next;
  byId('selection').hidden=true;
  byId('console').dataset.view=view;
  listPages();
}
function businessRoute() {
  const [key,id] = location.hash.slice(1).split('=');
  if(key==='crm' && !id) return ['crm'];
  if(key==='requests' && !id) return ['inbox'];
  if(['request','customer-for'].includes(key) && uuidPattern.test(id || '')) return [key==='request'?'inbox':'crm',id];
  return null;
}
function businessNavigation(hash, next) {
  if(location.hash!==hash) window.history.pushState(null,'',hash);
  return task(()=>openBusiness(next));
}
byId('inbox').onclick = () => businessNavigation('#requests','inbox');
byId('crm').onclick = () => businessNavigation('#crm','crm');
function openEditorView(next) {
  if(businessRoute()) window.history.pushState(null,'',location.pathname+location.search);
  view=next;draw();
}
byId('return-editor').onclick = () => openEditorView('page');
window.addEventListener('hashchange',()=>{
  const route = businessRoute();
  if(byId('console').hidden) return;
  if(route) task(()=>openBusiness(...route));
  else if(['crm','inbox'].includes(view)) openEditorView('page');
});

window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
async function boot(){
  if(!sessionToken()){byId('login').hidden=false;status('Sign in to open your studio.');return;}
  const initial=studioSession();watchSession(initial);
  const admin=await api('/rest/v1/rpc/studio_is_admin',{method:'POST',body:'{}'})===true;
  if(admin){
    const {mountShell}=await import('./shell.js');
    mountShell(api,initial.id);
  }
  const query=new URLSearchParams(location.search);
  if(query.has('finance')||query.has('setup')){
    if(!admin)throw Error('Administrator access required.');
    if(query.has('finance')) await (await import('./finance.js')).finance(byId('web-directory'),api,status);
    else await (await import('./setup.js')).setup(byId('web-directory'),api,status);
    return;
  }
  if(query.has('crm')){
    if(!admin)throw Error('Administrator access required.');
    const customerId=query.get('customer');
    if(customerId&&!uuidPattern.test(customerId))throw Error('Invalid customer reference.');
    const root=byId('web-directory');root.hidden=false;root.setAttribute('aria-label','Customer relationships');
    await openCrm(root,api,callback=>task(async()=>{root.inert=true;try{await callback()}finally{root.inert=false}}),status,{customerId,createCustomer:query.get('create')==='customer',section:query.get('section')});
    status('Customer relationships');return;
  }
  if(query.has('operations')){
    if(!admin)throw Error('Administrator access required.');
    const {openOperations}=await import('./operations/centre.js');
    await openOperations(byId('web-directory'),api,status,query);return;
  }
  if(query.has('extensions')){
    if(!admin)throw Error('Administrator access required.');
    const {manager}=await import('../connect/manage.js');
    await manager(byId('web-directory'),api,status,query.get('site'));return;
  }
  if(query.has('intelligence')){
    if(!admin)throw Error('Administrator access required.');
    const {history}=await import('../intelligence/history.js');await history(byId('web-directory'),api,status,await api('/rest/v1/studio_websites?select=id,name,domain&order=name'));status('Website intelligence');return;
  }
  if(query.has('today')){
    if(!admin)throw Error('Administrator access required.');
    const {openToday}=await import('./today.js');await openToday(byId('web-directory'),api,status);return;
  }
  if(query.has('care')){
    if(!admin){status('Administrator access required.');return}
    const {openCare}=await import('./care.js');
    await openCare({root:byId('web-directory'),api,status,query});return;
  }
  if(!admin||query.has('websites')||query.has('website')){
    const {directory}=await import('./websites.js?v=management-1');await directory(api,status,admin,query.get('website'));return;
  }
  import('./websites.js?v=management-1').then(m=>m.nativeSwitcher(api)).catch(()=>{});
  const [draft] = await api('/rest/v1/studio_draft?select=revision,document');
  revision=draft.revision;
  if(!revision && !draft.document.pages.length) draft.document.pages=Object.keys(native).map(route=>pageRecord(route[0].toUpperCase()+route.slice(1),route));
  try { const version=await api('/rest/v1/rpc/studio_builder_version',{method:'POST',body:'{}'});builderReady=version>=2;portfolioReady=version>=3;salesReady=version>=4; }
  catch (error) {
    if (error.status !== 404) throw error;
  }
  initialise(draft.document);
  draw();
  snapshot=JSON.stringify(documentDraft);
  await history();
  byId('console').hidden=false;
  status('Draft revision '+revision);
  byId('builder-version').textContent = !builderReady ? 'Saving requires the Studio Builder migration' : salesReady ? 'Builder, portfolio and sales publishing ready' : portfolioReady ? 'Builder and portfolio ready · sales publishing needs migration 008' : 'Builder ready · portfolio publishing needs migration 007';
  const panel=query.get('panel');
  if(panel==='new-page')byId('newPage').click();
  const targets={adaptive:'editor',pages:'pages',content:'editor',design:'site',media:'library',history:'history',backup:'export',publish:'publish'};
  if(Object.hasOwn(targets,panel)){
    byId('console').classList.remove('collapsed');byId('sidebar-toggle').setAttribute('aria-expanded','true');
    if(panel==='design')openEditorView('site');
    if(panel==='adaptive'){selected=documentDraft.pages.find(page=>page.route==='home')?.id||selected;openEditorView('adaptive')}
    const target=byId(targets[panel]);
    const disclosure=target.closest('details');if(disclosure)disclosure.open=true;
    const focus=(panel==='design'?byId('editor'):target);
    focus.tabIndex=focus.tabIndex<0?-1:focus.tabIndex;focus.focus();focus.scrollIntoView({block:'center'});
  }
  const route = businessRoute();
  if(route) await task(()=>openBusiness(...route));
}
boot().catch(error=>status('Studio unavailable. '+error.message)).finally(()=>document.querySelector('.workspace-skeleton')?.remove());

addEventListener('message',event=>{
  const frame=byId('proof').querySelector('iframe');
  if(!frame || event.origin!==location.origin || event.source!==frame.contentWindow || event.data?.type!=='studio-canvas-ready')return;
  const page=current();if(!page)return;
  const doc=frame.contentDocument;
  if(frame.dataset.scroll)frame.contentWindow.scrollTo({top:Number(frame.dataset.scroll),behavior:'instant'});
  for(const article of doc.querySelectorAll('[data-studio-block]')){
    article.addEventListener('click',event=>{
      if(byId('console').classList.contains('full-preview'))return;
      event.preventDefault();
      const i=page.blocks.findIndex(b=>b.id===article.dataset.studioBlock);
      const card=byId('editor').querySelector('[data-block-index="'+i+'"]');if(!card)return;
      card.open=true;
      const node=event.target.closest('h2,h3,p,a,strong');const prop=node && ({H2:'title',H3:'title',P:'body',A:'label',STRONG:'price'})[node.tagName];
      const control=controls.get(page.blocks[i])?.get(prop);
      (control||card.querySelector('summary')).focus();
      if(control)node.ondblclick=()=>{node.contentEditable='plaintext-only';node.focus();node.onblur=()=>{node.removeAttribute('contenteditable');control.value=node.textContent;control.dispatchEvent(new Event('input'))}};
    });
  }
  if(!page.route)return;
  function fill(obj,key,value){
    const input=controls.get(obj)?.get(key);
    if(input && !obj[key] && typeof value==='string' && input!==document.activeElement)input.value=value;
  }
  connectCanvas(frame.contentDocument,page,documentDraft.media,mark,(region,doc)=>{
    const bindings=new Map();
    function bind(node,prop,obj,key){
      if(!node)return;
      if(!bindings.has(node))bindings.set(node,{});
      bindings.get(node)[prop]=value=>{obj[key]=value;const field=controls.get(obj)?.get(key);if(field)field.value=value};
    }
    fill(page,'seoTitle',doc.title);
    fill(page,'description',doc.querySelector('meta[name=description]')?.content);
    for(const section of page.sections){
      const target=section.target?sectionTargets[page.route]?.[section.target]?.[1]:null;
      const node=target?region.querySelector(target):region.querySelector('[data-studio-section="'+section.index+'"]');
      if(!node)continue;
      const heading=node.querySelector('h2,h3') || node.querySelector('h1');
      const intro=node.querySelector('.hero-intro,.lede,p');
      for(const [key,available] of [['heading',heading],['body',intro || section.target==='selected-work']]){
        const label=controls.get(section)?.get(key)?.closest('label');
        if(label)label.hidden=!available;
      }
      bind(heading,'copy',section,'heading');
      fill(section,'heading',heading?.innerText || heading?.textContent);
      if(section.target!=='selected-work'){
        bind(intro,'copy',section,'body');
        fill(section,'body',intro?.textContent);
      }
    }
    for(const [group,schema] of Object.entries(catalogues[page.route]||{})){
      const nodes=[...region.querySelectorAll(schema.selector)];
      for(const [position,item] of (page.catalogue?.[group]||[]).entries()){
        const row=nodes[position];if(!row)continue;
        for(const [key,selector] of Object.entries(schema.fields)){
          const el=selector===':scope'?row:row.querySelector(selector);
          if(key==='heading'&&el){const field=controls.get(item)?.get(key);const legend=field?.closest('fieldset')?.querySelector('legend');if(legend)legend.textContent=el.textContent}
          if(key!=='demo')bind(el,key==='url'?'href':'copy',item,key);
          fill(item,key,key==='url'?el?.getAttribute('href'):key==='demo'?row.querySelector('.studio-demo-link')?.href:el?.textContent);
        }
      }
    }
    fill(documentDraft.site,'headerLabel',doc.querySelector('nav.top .logo')?.textContent);
    fill(documentDraft.site,'footerText',doc.querySelector('[data-studio-footer] > div:first-child p')?.textContent);
    return bindings;
  },sessionToken());
});
function travel(back){
  const source=back?past:future,dest=back?future:past;
  if(!source.length)return;
  dest.push(snapshot);snapshot=source.pop();const previous=selected;
  initialise(JSON.parse(snapshot));if(documentDraft.pages.some(p=>p.id===previous))selected=previous;
  mark();draw();
}
byId('undo').onclick=()=>travel(true);byId('redo').onclick=()=>travel(false);
byId('media-search').oninput=drawLibrary;
byId('sidebar-toggle').onclick=e=>{const off=byId('console').classList.toggle('collapsed');e.target.setAttribute('aria-expanded',String(!off))};
if(matchMedia('(max-width:540px)').matches)byId('sidebar-toggle').click();
function mode(light){document.body.classList.toggle('light',light);byId('appearance').textContent=light?'Dark mode':'Light mode'}
try{mode(localStorage.getItem('pp-editor-mode')==='light')}catch{}
byId('appearance').onclick=()=>{mode(!document.body.classList.contains('light'));try{localStorage.setItem('pp-editor-mode',document.body.classList.contains('light')?'light':'dark')}catch{}};
byId('studio-search').oninput=e=>{
  const q=e.target.value.trim().toLowerCase(),results=byId('search-results');results.replaceChildren();if(!q)return;
  const nodes=document.querySelectorAll('#pages button,.business-nav button,#site,#components,#newPage,.studio-sidebar details > summary,#editor label,#editor summary');
  for(const target of [...nodes].filter(n=>!n.hidden&&n.textContent.toLowerCase().includes(q)).slice(0,15)){
    results.append(action((target.querySelector('span')?.textContent||target.textContent).slice(0,60),()=>{
      for(let n=target;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;
      if(target.tagName==='BUTTON')target.click();else if(target.tagName==='SUMMARY'){target.parentElement.open=true;target.focus()}else (target.querySelector('input,textarea,select')||target).focus();
    }));
  }
};
byId('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(documentDraft,null,2)],{type:'application/json'}));const a=tag('a');a.href=url;a.download='pavanp-studio-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)};
byId('import').onchange=e=>task(async()=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  if(file.size>2000000)throw Error('Choose a Studio content backup under 2 MB.');
  const parsed=JSON.parse(await file.text());
  const data=parsed?.format?readBackup(parsed,{id:'00000000-0000-0000-0000-000000000001',adapter:'native',name:'PAVANP'}):parsed;
  if(!Array.isArray(data?.pages)||!Array.isArray(data.media)||data.pages.some(p=>!p.id||typeof p.title!=='string'||!Array.isArray(p.blocks)))throw Error('Choose a Studio draft export.');
  if(!confirm('Replace the current draft with this backup? The live site changes only when you publish.'))return;
  const prior=snapshot;
  try{initialise(data);draw();mark()}catch(error){initialise(JSON.parse(prior));draw();throw error}
});
