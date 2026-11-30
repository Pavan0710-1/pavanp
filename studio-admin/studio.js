import {catalogues, request, native, pageRecord, blockRecord, kinds, tag, renderPage, safeLink} from '../assets/studio/model.js';

const byId=id=>document.getElementById(id);
const status=message=>{byId('status').textContent=message};
let documentDraft, revision, selected, dirty=false, busy=false, token;
const current=()=>documentDraft.pages.find(page=>page.id===selected);
const mark=()=>{dirty=true;status('Unsaved changes')};
function sessionToken(){
  const raw=localStorage.getItem('pp-session')||sessionStorage.getItem('pp-session');
  if(!raw)return '';
  const session=JSON.parse(raw);
  return session.exp>Date.now() ? session.access : '';
}
async function api(path, options){
  token=sessionToken();
  if(!token)throw Error('Your session expired. Sign in through Account and reopen the studio.');
  return request(path,options,token);
}
function action(text, callback){
  const button=tag('button',text);button.type='button';button.onclick=callback;return button;
}
function field(object,key,title,options={}){
  const label=tag('label',title);
  const input=tag(options.values?'select':options.multiline?'textarea':'input');
  if(options.values){
    for(const [value,name] of options.values.map(item=>Array.isArray(item)?item:[item,item]))input.add(new Option(name,value));
  }else if(!options.multiline)input.type=options.type||'text';
  if(input.type==='checkbox')input.checked=object[key]!==false;
  else input.value=object[key]??'';
  input.oninput=()=>{
    object[key]=input.type==='checkbox'?input.checked:input.value;
    mark();
    if(options.refresh)options.refresh();
  };
  label.append(input);return label;
}
function move(list,from,to){
  if(from<0||to<0||to>=list.length||from===to)return;
  list.splice(to,0,list.splice(from,1)[0]);mark();draw();
}
function orderButtons(list,index){
  const row=tag('div',null,'actions');
  const up=action('Move up',()=>move(list,index,index-1));
  const down=action('Move down',()=>move(list,index,index+1));
  up.disabled=index===0;down.disabled=index===list.length-1;row.append(up,down);return row;
}
function dragHandle(handle,card,list,index){
  handle.draggable=true;
  handle.addEventListener('dragstart',event=>event.dataTransfer.setData('text/studio-order',JSON.stringify([selected,list===current().blocks?'blocks':'sections',index])));
  card.ondragover=event=>event.preventDefault();
  card.ondrop=event=>{
    event.preventDefault();
    try{const [id,type,from]=JSON.parse(event.dataTransfer.getData('text/studio-order'));
      if(id===selected && list===current()[type] && Number.isInteger(from))move(list,from,index);
    }catch{}
  };
}
function removeItem(list,item,question){
  if(!confirm(question))return;
  list.splice(list.indexOf(item),1);mark();draw();
}
function duplicate(page){
  const copy=structuredClone(page);copy.id=crypto.randomUUID();copy.title+=' copy';copy.route='';copy.sections=[];
  copy.blocks.forEach(b=>b.id=crypto.randomUUID());documentDraft.pages.push(copy);selected=copy.id;mark();draw();
}
function listPages(){
  byId('pages').replaceChildren(...documentDraft.pages.map(page=>{
    const button=action(page.title||'Untitled',()=>{selected=page.id;draw()});
    button.setAttribute('aria-current',String(selected===page.id));return button;
  }));
}
function draw(){
  listPages();
  const notice=(documentDraft.notice ||= {title:'',body:'',enabled:false});
  byId('notice').replaceChildren(field(notice,'enabled','Show site notice',{type:'checkbox'}),field(notice,'title','Notice heading'),field(notice,'body','Notice text',{multiline:true}));
  const page=current(), editor=byId('editor');editor.replaceChildren();
  byId('library').replaceChildren(...documentDraft.media.map(media=>{
    const line=tag('p',media.name+' ');
    line.append(action('Remove',()=>{
      if(documentDraft.pages.some(page=>page.blocks.some(b=>b.media===media.path)))return status('Remove the media from its sections first.');
      removeItem(documentDraft.media,media,'Remove this file from the library? Published versions keep their files.');
    }));return line;
  }));
  if(!page){editor.append(tag('p','Add a page to begin.'));return}
  const settings=tag('div',null,'fields');
  settings.append(field(page,'title','Page name',{refresh:listPages}),field(page,'heading','Display heading'),
    field(page,'intro','Introduction',{multiline:true}),field(page,'description','Search description',{multiline:true}),
    field(page,'seoTitle','Search title'),field(page,'accent','Accent colour',{type:'color'}),
    field(page,'typeface','Typography',{values:['studio','editorial','mono']}),field(page,'layout','Composition',{values:['spread','column']}),
    field(page,'motion','Section transition',{values:['slide','reveal','still']}),field(page,'intensity','Motion intensity',{values:[['0','None'],['0.5','Subtle'],['1','Standard'],['2','Strong']]}),
    field(page,'enabled',page.route?'Publish customisations':'Include page in release',{type:'checkbox'}));
  const actions=orderButtons(documentDraft.pages,documentDraft.pages.indexOf(page));actions.append(action('Duplicate as edition',()=>duplicate(page)));
  actions.append(action(page.route?'Remove customisations':'Delete page',()=>{
    if(!confirm('Remove this page from the draft?'))return;
    documentDraft.pages.splice(documentDraft.pages.indexOf(page),1);
    selected=documentDraft.pages[0]?.id;mark();draw();
  }));
  editor.append(tag('h2',page.route?'Site page · '+page.route:'Edition'),settings,actions);
  if(page.route){
    editor.append(tag('h2','Existing sections'));
    for(const [index,section] of page.sections.entries()){
      const card=tag('details'),summary=tag('summary',section.name);
      dragHandle(summary,card,page.sections,index);card.append(summary,field(section,'enabled','Visible',{type:'checkbox'}),
        field(section,'heading','Replace section heading'),field(section,'body','Replace introduction',{multiline:true}),orderButtons(page.sections,index));editor.append(card);
    }
  }
  for(const [group, schema] of Object.entries(catalogues[page.route]||{})){
    const list=((page.catalogue ||= {})[group] ||= schema.names.map((name,index)=>({name,index,enabled:true})));
    const shelf=tag('details');shelf.append(tag('summary','Edit existing '+group.toLowerCase()));
    for(const [position,item] of list.entries()){
      const card=tag('fieldset');card.append(tag('legend',item.name),field(item,'enabled','Visible',{type:'checkbox'}));
      for(const key of Object.keys(schema.fields))card.append(field(item,key,'Override '+key,{multiline:key==='description'}));
      card.append(orderButtons(list,position));shelf.append(card);
    }
    editor.append(shelf);
  }
  editor.append(tag('h2','Content sections'));
  for(const [index,block] of page.blocks.entries()){
    const card=tag('details'),summary=tag('summary',block.title || block.kind);card.append(summary);dragHandle(summary,card,page.blocks,index);
    const fields=tag('div',null,'fields');fields.append(field(block,'kind','Content type',{values:kinds}),
      field(block,'title','Heading',{refresh:()=>summary.textContent=block.title||block.kind}),field(block,'body','Copy',{multiline:true}),
      field(block,'price','Price or scope'),field(block,'label','Button text'),field(block,'url','Button destination'),
      field(block,'media','Media',{values:[['','None'],...documentDraft.media.map(m=>[m.path,m.name])]}),
      field(block,'alt','Image description or media label'),field(block,'enabled','Visible',{type:'checkbox'}));
    const bar=orderButtons(page.blocks,index);bar.append(action('Duplicate',()=>{page.blocks.splice(index+1,0,{...block,id:crypto.randomUUID()});mark();draw()}),
      action('Remove',()=>removeItem(page.blocks,block,'Remove this section?')));
    card.append(fields,bar);editor.append(card);
  }
  editor.append(action('Add section',()=>{page.blocks.push(blockRecord());mark();draw();const last=editor.querySelector('details:last-of-type');last.open=true;last.querySelector('input')?.focus()}));
}
async function task(callback){
  if(busy)return;busy=true;byId('console').inert=true;
  try{await callback()}catch(error){status(error.message)}finally{busy=false;byId('console').inert=false}
}
async function history(){
  const rows=await api('/rest/v1/studio_versions?select=revision,published_at&order=revision.desc&limit=50');
  byId('history').replaceChildren(...rows.map(row=>action('Restore v'+row.revision,()=>task(async()=>{
    if(!confirm('Replace the editor with this version? Save or publish to keep it.'))return;
    const [version]=await api('/rest/v1/studio_versions?select=document&revision=eq.'+row.revision);
    documentDraft=version.document;selected=documentDraft.pages[0]?.id;mark();draw();
  }))));
}
async function save(publish){
  for(const p of documentDraft.pages){
    if(!p.title.trim())throw Error('Each page needs a name.');
    if(p.blocks.some(b=>b.url&&!safeLink(b.url)))throw Error('Check button destinations on '+p.title);
  }
  const next=await api('/rest/v1/rpc/studio_save',{method:'POST',body:JSON.stringify({expected:revision,content:documentDraft,publish_now:publish})});
  revision=next;dirty=false;status((publish?'Published version ':'Saved draft ')+revision);if(publish)await history();
}
byId('save').onclick=()=>task(()=>save(false));
byId('publish').onclick=()=>{if(confirm('Publish this draft to the website?'))task(()=>save(true))};
byId('newPage').onclick=()=>{
  const name=prompt('Page name');if(!name?.trim())return;
  const route=Object.keys(native).includes(name.toLowerCase())&&!documentDraft.pages.some(p=>p.route===name.toLowerCase())?name.toLowerCase():'';
  const page=pageRecord(name.trim(),route);documentDraft.pages.push(page);selected=page.id;mark();draw();
};
byId('preview').onclick=()=>{
  const page=current();if(!page)return;
  const proof=byId('proof');proof.replaceChildren();
  if(page.route){
    const frame=tag('iframe');frame.title='Draft page preview';frame.src='/?studio-preview=1#/'+(page.route==='home'?'':page.route);
    frame.style.cssText='width:100%;height:70vh;border:0';
    frame.onload=()=>frame.contentWindow.postMessage({type:'studio-draft',page},location.origin);
    proof.append(frame);
  }else proof.append(renderPage(page,token));
  byId('review').showModal();
};
byId('close').onclick=()=>{byId('review').close();byId('proof').replaceChildren()};
byId('upload').onchange=()=>task(async()=>{
  const file=byId('upload').files[0];if(!file)return;
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','video/mp4':'mp4','video/webm':'webm','application/pdf':'pdf'}[file.type];
  if(!ext||file.size>20971520)throw Error('Choose a supported file up to 20 MiB.');
  const path=crypto.randomUUID()+'.'+ext;
  await api('/storage/v1/object/studio-library/'+path,{method:'POST',headers:{'Content-Type':file.type},body:file});
  documentDraft.media.push({name:file.name,path});mark();draw();await save(false);byId('upload').value='';
});
byId('inbox').onclick=()=>task(async()=>{
  const rows=await api('/rest/v1/studio_enquiries?select=*&order=created_at.desc&limit=100');
  const editor=byId('editor');editor.replaceChildren(tag('h2','Recent enquiries'));
  if(!rows.length)editor.append(tag('p','No enquiries yet.'));
  for(const row of rows){
    const card=tag('article',null,'inquiry');card.append(tag('strong',row.contact),tag('p',row.brief));
    const label=tag('label','Request status'),select=tag('select');
    for(const name of ['New','In progress','Closed'])select.add(new Option(name,name,false,name===row.status));
    select.onchange=()=>task(async()=>{try{await api('/rest/v1/studio_enquiries?id=eq.'+row.id,{method:'PATCH',body:JSON.stringify({status:select.value})});row.status=select.value;status('Request updated')}catch(e){select.value=row.status;throw e}});
    label.append(select);card.append(label);editor.append(card);
  }
});
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=''}});
async function boot(){
  if(!sessionToken()){byId('login').hidden=false;status('Sign in to open your studio.');return}
  if(await api('/rest/v1/rpc/studio_is_admin',{method:'POST',body:'{}'})!==true)throw Error('Administrator access is required.');
  const [draft]=await api('/rest/v1/studio_draft?select=revision,document');
  revision=draft.revision;documentDraft=draft.document;
  if(!revision&&!documentDraft.pages.length)documentDraft.pages=Object.keys(native).map(route=>pageRecord(route[0].toUpperCase()+route.slice(1),route));
  selected=documentDraft.pages[0]?.id;draw();await history();
  byId('console').hidden=false;status('Draft revision '+revision);
}
boot().catch(error=>status('Studio unavailable. '+error.message));
