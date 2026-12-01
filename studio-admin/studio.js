import {openInbox} from './inbox.js';
import {openCrm} from './crm.js';
import {catalogues, request, native, pageRecord, blockRecord, nativeTargets, kinds, tag, safeLink, signedMedia, destination} from '../assets/studio/model.js';
import {fitWidths, spacing, blockLayouts, effects, triggers, templates, pageSlug, slugPattern, uuidPattern, resolvePage} from '../assets/studio/builder.js';

const byId = id => document.getElementById(id);
const status = message => { byId('status').textContent = message; };
let documentDraft, revision, selected, previewTimer, previewSequence = 0, fieldSequence = 0;
let view = 'page', dirty = false, busy = false, builderReady = false;
const current = () => documentDraft.pages.find(page => page.id === selected);

function mark(){
  dirty = true;
  status('Unsaved changes');
  schedulePreview();
}

function sessionToken(){
  try {
    const session = JSON.parse(localStorage.getItem('pp-session') || sessionStorage.getItem('pp-session') || 'null');
    return session?.exp > Date.now() ? session.access : '';
  } catch { return ''; }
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
  if(input.type === 'checkbox') input.checked = object[key] ?? options.initial ?? true;
  else input.value = object[key] ?? options.initial ?? '';
  input.oninput = () => {
    object[key] = input.type === 'checkbox' ? input.checked : input.value;
    mark();
    options.refresh?.();
  };
  label.append(caption,input);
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
  documentDraft.components ||= [];
  documentDraft.templates ||= [];
  for(const page of documentDraft.pages){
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
  byId('selected-title').textContent = view==='crm' ? 'CRM' : view==='inbox' ? 'Project requests' : page?.title || 'Pages';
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
    strip.append(tag('p','Add sections from the inspector.','help'));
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
  byId('library').replaceChildren(...documentDraft.media.map(media=>{
    const line = tag('div');
    line.append(tag('p',media.name),action('Open',()=>task(async()=>{
      const tab = window.open('about:blank','_blank');
      if(!tab) throw Error('Allow a new tab to open the media.');
      tab.opener = null;
      try { tab.location = await signedMedia(media.path,sessionToken()); }
      catch(error) { tab.close(); throw error; }
    })),action('Remove',()=>{
      const inUse = documentDraft.pages.some(page=>page.blocks.some(block=>block.media===media.path)) ||
        documentDraft.components.some(item=>item.block.media===media.path) ||
        documentDraft.templates.some(item=>item.design.blocks.some(block=>block.media===media.path));
      if(inUse) return status('Remove this media from its sections before removing it from the library.');
      removeItem(documentDraft.media,media,'Remove the file from the library? Published versions keep their files.');
    }));
    return line;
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
  editor.append(settings,actions);

  if(page.route) {
    editor.append(tag('h3','Built-in sections'));
    const originalCount = page.sections.filter(section=>!section.target).length;
    for(const [index,section] of page.sections.entries()){
      if(section.target && !builderReady) continue;
      const card = tag('details'), summary = tag('summary',section.name);
      card.append(summary,field(section,'enabled','Visible',{type:'checkbox'}),field(section,'heading','Replace heading'),
        field(section,'body','Replace introduction',{multiline:true}));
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
      card.append(tag('legend',item.name),field(item,'enabled','Visible',{type:'checkbox'}));
      for(const key of Object.keys(schema.fields)) card.append(field(item,key,'Override '+key,{multiline:['description','deliverables','approach'].includes(key)}));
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
  editor.append(action('Add section',()=>{
    page.blocks.push(blockRecord());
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
  byId('console').dataset.view=view;
  listPages();drawLibrary();drawLayers();
  const editor = byId('editor');
  editor.replaceChildren();
  if(view==='site') siteEditor(editor);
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
  const frame = tag('iframe');
  frame.title = 'Draft preview · '+page.title;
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
  const content = structuredClone(documentDraft);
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
    if(!builderReady) page.sections = page.sections.filter(section=>!section.target);
  }
  for(const item of content.components) validateBlock(item.block,item.name);
  for(const link of content.site.links || []){
    if(!link.label?.trim() || !(link.pageId ? content.pages.some(page=>page.id===link.pageId) : safeLink(link.url))) {
      throw Error('Each navigation link needs a label and a valid page or URL.');
    }
  }
  if(!builderReady){ delete content.components;delete content.site;delete content.templates; }
  const next = await api('/rest/v1/rpc/studio_save',{method:'POST',body:JSON.stringify({expected:revision,content,publish_now:publish})});
  revision=next;
  for(const [index,page] of content.pages.entries()) if(page.slug) documentDraft.pages[index].slug=page.slug;
  dirty=false;
  listPages();
  status((publish?'Published version ':'Saved draft ')+revision);
  if(publish) await history();
}

byId('save').onclick = () => task(()=>save(false));
byId('publish').onclick = () => { if(confirm('Publish this draft to the website?')) task(()=>save(true)); };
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
  const file = byId('upload').files[0];
  if(!file) return;
  const ext = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','video/mp4':'mp4','video/webm':'webm','application/pdf':'pdf'}[file.type];
  if(!ext || file.size>20971520) throw Error('Choose a supported file up to 20 MiB.');
  const path = crypto.randomUUID()+'.'+ext;
  await api('/storage/v1/object/studio-library/'+path,{method:'POST',headers:{'Content-Type':file.type},body:file});
  documentDraft.media.push({name:file.name,path});
  byId('upload').value='';
  mark();draw();
  await save(false);
});

async function openBusiness(next, id) {
  if(next==='inbox') await openInbox(byId('editor'),api,task,status,id);
  else await openCrm(byId('editor'),api,task,status,{enquiryId:id});
  view=next;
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
  if(await api('/rest/v1/rpc/studio_is_admin',{method:'POST',body:'{}'})!==true) throw Error('Administrator access is required.');
  const [draft] = await api('/rest/v1/studio_draft?select=revision,document');
  revision=draft.revision;
  if(!revision && !draft.document.pages.length) draft.document.pages=Object.keys(native).map(route=>pageRecord(route[0].toUpperCase()+route.slice(1),route));
  try { builderReady = await api('/rest/v1/rpc/studio_builder_version',{method:'POST',body:'{}'})>=2; }
  catch (error) {
    if (error.status !== 404) throw error;
  }
  initialise(draft.document);
  draw();
  await history();
  byId('console').hidden=false;
  status('Draft revision '+revision);
  byId('builder-version').textContent = builderReady ? 'Builder ready' : 'Advanced builder needs the Studio Builder migration';
  const route = businessRoute();
  if(route) await task(()=>openBusiness(...route));
}
boot().catch(error=>status('Studio unavailable. '+error.message));
