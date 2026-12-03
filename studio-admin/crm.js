import {tag} from '../assets/studio/model.js';

const pageSize = 25;
const sections = [['overview','Overview'],['customers','Customers'],['pipeline','Pipeline'],['followups','Follow-ups'],['settings','Pipeline settings']];
const phases = [['lead','Open lead'],['client','Paying client'],['closed','Closed']];
const day = new Intl.DateTimeFormat('en-AU',{dateStyle:'medium',timeZone:'Australia/Sydney'});
const timestamp = new Intl.DateTimeFormat('en-AU',{dateStyle:'medium',timeStyle:'short',timeZone:'Australia/Sydney'});
const heading = (title, copy) => {
  const block = tag('div',null,'crm-heading');
  block.append(tag('h2',title),tag('p',copy));
  return block;
};
function button(label, callback, primary = false) {
  const control = tag('button',label,primary ? 'crm-primary' : '');
  control.type = 'button';
  control.onclick = callback;
  return control;
}
function input(name, value = '', options = {}) {
  const control = tag(options.rows ? 'textarea' : 'input');
  if (options.rows) control.rows = options.rows;
  else control.type = options.type || 'text';
  control.name = name;
  control.value = value ?? '';
  if (options.max) control.maxLength = options.max;
  control.required = Boolean(options.required);
  return control;
}
function select(name, choices, value) {
  const control = tag('select');
  control.name = name;
  for (const [key, label] of choices) control.add(new Option(label,key,false,key===value));
  return control;
}
function field(label, control) {
  const wrap = tag('label',label);
  control.setAttribute('aria-label',label);
  wrap.append(control);
  return wrap;
}
function actions(...items) {
  const line = tag('div',null,'crm-actions');
  line.append(...items);
  return line;
}
function panel(title, ...items) {
  const block = tag('section',null,'crm-panel');
  block.append(tag('h3',title),...items);
  return block;
}
function details(title, ...items) {
  const block = tag('details');
  block.append(tag('summary',title),...items);
  return block;
}
function record(title, copy, ...controls) {
  const row = tag('li',null,'crm-record');
  const body = tag('div');
  body.append(tag('strong',title));
  if (copy) body.append(tag('small',copy));
  row.append(body,actions(...controls));
  return row;
}
function list(rows, empty) {
  if (!rows.length) return tag('p',empty,'help');
  const node = tag('ul',null,'crm-list');
  node.append(...rows);
  return node;
}
function link(label, href) {
  const node = tag('a',label);
  node.href = href;
  return node;
}
function download(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const anchor = link('',url);
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export async function openCrm(editor, api, task, status, {customerId, enquiryId, createCustomer, section} = {}) {
  const root = tag('div',null,'crm');
  const nav = tag('nav',null,'crm-tabs');
  nav.setAttribute('aria-label','CRM sections');
  const screen = tag('div',null,'crm-screen');
  root.append(nav,screen);
  let active = 'overview';
  let stages;
  const customerFilters = {term:'',include_archived:false,sort_by:'newest'};
  let boardView=true;
  const pipelineFilters = {stage:'',order:'created_at.desc',includeArchived:false};
  const reminderFilters = {state:'open',order:'due_on.asc'};
  const rpc = (name, values = {}) => api('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(values)});
  const read = (table, query = {}) => api('/rest/v1/'+table+'?'+new URLSearchParams(query));
  async function write(table, values, id, expected) {
    const filters = new URLSearchParams();
    if (id) filters.set('id','eq.'+id);
    if (expected) filters.set('updated_at','eq.'+expected);
    const rows = await api('/rest/v1/'+table+(id?'?'+filters:''),{
      method:id?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(values)
    });
    if (!Array.isArray(rows) || rows.length !== 1) throw Error('This record changed in another session. Reload and try again.');
    return rows[0];
  }
  const run = callback => task(callback);
  function form(label, fields, save) {
    const wrap = tag('form',null,'crm-form');
    const submit = tag('button',label,'crm-primary');
    submit.type = 'submit';
    wrap.append(...fields,actions(submit));
    wrap.onsubmit = event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(wrap));
      run(()=>save(data));
    };
    return wrap;
  }
  function go(name, load, focus = true) {
    return run(async()=>show(name,await load(),focus));
  }
  function show(name, content, focus = true) {
    active = name;
    if(new URLSearchParams(location.search).has('crm')){
      const url=new URL(location.href);url.searchParams.delete('create');
      if(content.dataset.customer){url.searchParams.set('customer',content.dataset.customer);url.searchParams.delete('section')}
      else{url.searchParams.delete('customer');url.searchParams.set('section',name)}
      window.history.replaceState(null,'',url);
      dispatchEvent(new CustomEvent('studio-context',{detail:{label:content.querySelector('h2')?.textContent,path:content.dataset.customer?'?crm&customer='+content.dataset.customer:''}}));
    }
    for (const item of nav.children) item.setAttribute('aria-current',String(item.dataset.section===active));
    screen.replaceChildren(content);
    if (focus) {
      const title = screen.querySelector('h2');
      title.tabIndex = -1;
      // Studio releases its inert state after the request finishes.
      requestAnimationFrame(()=>{ if (title.isConnected) title.focus(); });
    }
  }
  function pageQuery(offset) {return {limit:String(pageSize+1),offset:String(offset)};}
  function pager(rows, offset, load) {
    const previous = button('Previous page',()=>load(Math.max(0,offset-pageSize)));
    previous.disabled = offset===0;
    const next = button('Next page',()=>load(offset+pageSize));
    next.disabled = rows.length<=pageSize;
    return actions(previous,tag('small','Page '+(offset/pageSize+1)),next);
  }
  async function loadStages() {
    stages = await read('crm_stages',{order:'position.asc,name.asc',limit:'1001'});
  }
  function stageChoices(current) {
    return stages.filter(stage=>!stage.archived || stage.id===current).map(stage=>[stage.id,stage.name+(stage.archived?' (archived)':'')]);
  }
  function customerButton(id) {return button('Open customer',()=>go('customers',()=>profile(id)));}
  function requestLink(id) {return link('Open project request','./#request='+id);}
  function enquiryLabel(row) {return row.project?.kind==='call'?'Discovery call':'Project enquiry';}
  function reminderRow(row, reload, showCustomer = false) {
    const controls = [];
    if (showCustomer) controls.push(customerButton(row.customer_id));
    if (row.enquiry_id) controls.push(requestLink(row.enquiry_id));
    controls.push(button(row.done?'Reopen':'Complete',()=>run(async()=>{
      if (row.enquiry_id) {
        await write('studio_enquiries',{follow_up_on:row.done ? row.due_on : null},row.enquiry_id);
      } else await write('crm_reminders',{done:!row.done},row.id);
      await reload();
      status(row.done?'Follow-up reopened.':'Follow-up completed.');
    })));
    return record(row.title,[row.due_on,row.crm_customers?.name,row.done?'Completed':''].filter(Boolean).join(' · '),...controls);
  }
  async function overview() {
    const [counts, due, history] = await Promise.all([
      rpc('crm_overview'),
      read('crm_reminders',{select:'*,crm_customers!inner(name,archived)','crm_customers.archived':'eq.false',done:'eq.false',order:'due_on.asc,id.asc',limit:'6'}),
      read('crm_activity',{select:'*,crm_customers(name)',order:'created_at.desc,id.desc',limit:'8'})
    ]);
    const content = heading('Customer relationships','Track enquiries, follow-ups and clients from one place.');
    const cards = tag('div',null,'crm-metrics');
    for (const [label,key] of [['Active customers','customers'],['Open leads','leads'],['Paying clients','clients'],['Follow-ups due','due']]) {
      const item = tag('div');
      item.append(tag('strong',String(counts[key])),tag('span',label));
      cards.append(item);
    }
    const columns = tag('div',null,'crm-columns');
    const reload = async()=>show('overview',await overview(),false);
    columns.append(panel('Next follow-ups',list(due.map(row=>reminderRow(row,reload,true)),'No open follow-ups.'),
      button('View all follow-ups',()=>go('followups',()=>followups()))),
    panel('Recent activity',list(history.map(row=>record(row.title,[row.crm_customers?.name,day.format(new Date(row.created_at))].filter(Boolean).join(' · '),customerButton(row.customer_id))),'Activity will appear as requests arrive.')));
    content.append(cards,columns);
    return content;
  }
  function profileForm(row = {}) {
    return form(row.id?'Save contact':'Create customer',[
      field('Name',input('name',row.name,{required:true,max:160})),
      field('Email',input('email',row.email,{type:'email',max:320})),
      field('Business',input('business',row.business,{max:200})),
      field('Phone',input('phone',row.phone,{type:'tel',max:80})),
      field('Website',input('website',row.website,{max:1000}))
    ],async data=>{
      const values = Object.fromEntries(Object.entries(data).map(([key,value])=>[key,value.trim()]));
      values.email = values.email.toLowerCase() || null;
      if (!values.name) throw Error('Enter a customer name.');
      const saved = await write('crm_customers',values,row.id,row.updated_at);
      show('customers',await profile(saved.id),false);
      status(row.id?'Contact saved.':'Customer created.');
    });
  }
  async function customers(offset = 0) {
    const rows = await rpc('crm_find_customers',{...customerFilters,page_offset:offset});
    const content = heading('Customers','Search and manage contact details and customer records.');
    const filters = form('Search',[
      field('Name, email, business or phone',input('term',customerFilters.term,{type:'search',max:160})),
      field('Show',select('archive',[['active','Active customers'],['all','All customers']],customerFilters.include_archived?'all':'active')),
      field('Sort by',select('sort',[['newest','Newest'],['name','Name A–Z']],customerFilters.sort_by))
    ],async values=>{
      Object.assign(customerFilters,{term:values.term,include_archived:values.archive==='all',sort_by:values.sort});
      show('customers',await customers());
    });
    content.append(filters,details('Add customer',profileForm()),list(rows.slice(0,pageSize).map(row=>record(row.name,[row.business,row.email,row.archived?'Archived':''].filter(Boolean).join(' · '),customerButton(row.id))),'No customers match this view.'),
      pager(rows,offset,next=>go('customers',()=>customers(next))));
    return content;
  }
  function leadForm(row, reload) {
    return form(row.id?'Save lead':'Add lead',[
      field('Lead title',input('title',row.title,{required:true,max:160})),
      field('Pipeline status',select('stage_id',stageChoices(row.stage_id),row.stage_id || stages.find(stage=>stage.intake)?.id))
    ],async data=>{
      const values = {title:data.title.trim(),stage_id:data.stage_id};
      if (!row.id) values.customer_id = row.customer_id;
      await write('crm_leads',values,row.id);
      await reload();
      status('Pipeline updated.');
    });
  }
  function leadAssessment(lead,customer){
    const box=details('Website opportunity assessment');
    box.addEventListener('toggle',async()=>{
      if(!box.open||box.dataset.loaded)return;
      box.dataset.loaded='yes';
      const message=tag('p','Loading assessment…');box.append(message);
      try{await (await import('./assessment.js')).assessment(box,{lead,customer,read,rpc});message.remove()}
      catch(e){
        message.textContent=['PGRST205','42P01'].includes(e.code)?'Opportunity assessments require database migration 020.':e.message;
        if(!['PGRST205','42P01'].includes(e.code)){delete box.dataset.loaded;box.addEventListener('toggle',()=>message.remove(),{once:true})}
      }
    });
    return box;
  }
  function convertButton(lead){
    return button('Convert to project',()=>run(async()=>{
      if(!confirm('Create or open the project for '+lead.title+'?'))return;
      const project=await rpc('ops_convert',{lead:lead.id});
      location.href='client-space.html?customer='+lead.customer_id+'&project='+project;
    }));
  }
  async function pipeline(offset = 0) {
    const query = {select:'*,crm_customers!inner(name,business,archived)',order:pipelineFilters.order+',id.desc',...pageQuery(offset)};
    if (pipelineFilters.stage) query.stage_id = 'eq.'+pipelineFilters.stage;
    if (!pipelineFilters.includeArchived) query['crm_customers.archived'] = 'eq.false';
    const rows = await read('crm_leads',query);
    const content = heading('Sales pipeline','Move each opportunity from first enquiry to paying client or closed.');
    content.append(form('Apply filters',[
      field('Status',select('stage',[['','All statuses'],...stages.map(stage=>[stage.id,stage.name])],pipelineFilters.stage)),
      field('Sort by',select('order',[['created_at.desc','Newest first'],['created_at.asc','Oldest first']],pipelineFilters.order)),
      field('Customers',select('archive',[['active','Active customers'],['all','All customers']],pipelineFilters.includeArchived?'all':'active'))
    ],async data=>{
      Object.assign(pipelineFilters,{stage:data.stage,order:data.order,includeArchived:data.archive==='all'});
      show('pipeline',await pipeline());
    }));
    const reload = async()=>show('pipeline',await pipeline(offset),false);
    const switcher=actions(), results=tag('div');
    const board=button('Board',()=>{boardView=true;drawLeads()});
    const table=button('List',()=>{boardView=false;drawLeads()});
    switcher.append(board,table);content.append(switcher,results);
    function drawLeads(){
      results.replaceChildren();results.className=boardView?'lead-board':'lead-list';
      board.setAttribute('aria-pressed',String(boardView));table.setAttribute('aria-pressed',String(!boardView));
      const lanes=new Map();
      for(const row of rows.slice(0,pageSize)){
        const stage=stages.find(s=>s.id===row.stage_id),name=stage?.name||'Status unavailable';
        if(boardView&&!lanes.has(name)){
          const lane=tag('section');lane.append(tag('h3',name));lanes.set(name,lane);results.append(lane);
        }
        const card=details(row.title,tag('p',row.crm_customers.name+' · '+name+' · '+day.format(new Date(row.created_at))),leadForm(row,reload),leadAssessment(row,row.crm_customers.business||row.crm_customers.name),
          actions(customerButton(row.customer_id),...(row.enquiry_id?[requestLink(row.enquiry_id)]:[]),
            convertButton(row)));
        (boardView?lanes.get(name):results).append(card);
      }
    }
    drawLeads();
    if (!rows.length) content.append(tag('p','No leads match this view.','help'));
    content.append(pager(rows,offset,next=>go('pipeline',()=>pipeline(next))));
    return content;
  }
  async function followups(offset = 0) {
    const query = {select:'*,crm_customers!inner(name,archived)','crm_customers.archived':'eq.false',order:reminderFilters.order+',id.asc',...pageQuery(offset)};
    if (reminderFilters.state!=='all') query.done = 'eq.'+(reminderFilters.state==='done');
    const rows = await read('crm_reminders',query);
    const content = heading('Follow-ups','See what is due and keep a record of completed reminders. Dates use Sydney time.');
    content.append(form('Apply filters',[
      field('Show',select('state',[['open','Open reminders'],['done','Completed reminders'],['all','All reminders']],reminderFilters.state)),
      field('Sort by',select('order',[['due_on.asc','Earliest due'],['due_on.desc','Latest due']],reminderFilters.order))
    ],async data=>{
      Object.assign(reminderFilters,data);
      show('followups',await followups());
    }));
    const reload = async()=>show('followups',await followups(offset),false);
    content.append(list(rows.slice(0,pageSize).map(row=>reminderRow(row,reload,true)),'No follow-ups match this view.'),
      pager(rows,offset,next=>go('followups',()=>followups(next))));
    return content;
  }
  async function settings() {
    await loadStages();
    const content = heading('Pipeline settings','Name and order your statuses. Website enquiries start in the first intake status below.');
    function stageForm(stage = {}) {
      const order = input('position',stage.position ?? 100,{type:'number',required:true});
      order.min = 0;
      order.max = 10000;
      return form(stage.id?'Save status':'Add status',[
        field('Status name',input('name',stage.name,{max:80,required:true})),
        field('Type',select('phase',stage.intake?phases.slice(0,1):phases,stage.phase)),field('Display order',order)
      ],async data=>{
        await write('crm_stages',{name:data.name.trim(),phase:data.phase,position:Number(data.position)},stage.id);
        show('settings',await settings(),false);
        status('Pipeline status saved.');
      });
    }
    content.append(details('Add pipeline status',stageForm()));
    for (const stage of stages) {
      const block = details(stage.name+' · '+(stage.intake?'Website intake':stage.archived?'Archived':phases.find(([name])=>name===stage.phase)[1]),stageForm(stage));
      if (!stage.intake) block.append(button(stage.archived?'Restore status':'Archive status',()=>run(async()=>{
        await write('crm_stages',{archived:!stage.archived},stage.id);
        show('settings',await settings(),false);
        status('Pipeline status updated.');
      })));
      content.append(block);
    }
    return content;
  }
  async function activity(profileId, kind = '', offset = 0) {
    const query = {customer_id:'eq.'+profileId,order:'created_at.desc,id.desc',...pageQuery(offset)};
    if (kind) query.kind = 'eq.'+kind;
    const rows = await read('crm_activity',query);
    const block = tag('div');
    const choices = [['','All activity'],['Note','Private notes'],['Communication','Communication'],['Notification','Notifications'],['Account','Account changes'],['Reminder','Follow-ups'],['Lead','Pipeline changes'],['Enquiry','Project requests'],['Profile','Profile changes']];
    async function replace(nextKind, nextPage) {block.replaceWith(await activity(profileId,nextKind,nextPage));}
    const filter = select('kind',choices,kind);
    filter.onchange = ()=>run(()=>replace(filter.value,0));
    block.append(field('Activity type',filter),list(rows.slice(0,pageSize).map(row=>{
      const item = record(row.title,row.kind+' · '+timestamp.format(new Date(row.created_at)));
      if (row.detail) item.firstChild.append(tag('p',row.detail,'crm-text'));
      return item;
    }),'No activity matches this view.'),pager(rows,offset,next=>run(()=>replace(kind,next))));
    return block;
  }
  function profileRecords(table, customer, title, query, makeRow, empty) {
    async function load(offset) {
      const rows = await read(table,{...query,customer_id:'eq.'+customer,...pageQuery(offset)});
      const block = tag('div');
      block.append(list(rows.slice(0,pageSize).map(makeRow),empty),pager(rows,offset,next=>run(async()=>block.replaceWith(await load(next)))));
      return block;
    }
    return load(0).then(node=>panel(title,node));
  }
  async function profile(id) {
    const [row] = await read('crm_customers',{id:'eq.'+id});
    if (!row) throw Error('Customer record is no longer available.');
    const reload = async()=>show('customers',await profile(id),false);
    const content = heading(row.name,[row.business,row.email,row.archived?'Archived customer':null].filter(Boolean).join(' · ') || 'Customer record');
    content.dataset.customer=id;
    const top = actions(button('All customers',()=>go('customers',()=>customers())),button('Export customer JSON',()=>run(async()=>{
      download('pavanp-customer-'+id+'.json',await rpc('crm_export_customer',{customer:id}));
      status('Customer record exported. It contains private information.');
    })),button(row.archived?'Restore customer':'Archive customer',()=>run(async()=>{
      await write('crm_customers',{archived:!row.archived},id,row.updated_at);
      await reload();
      status(row.archived?'Customer restored.':'Customer archived.');
    })));
    top.append(link('Manage Client Space','/studio-admin/client-space.html?customer='+id));
    if(!row.archived)top.append(link('Create project','client-space.html?customer='+id+'&create=project'));
    if (row.email) top.append(link('Open email','mailto:'+encodeURIComponent(row.email).replace('%40','@')));
    const contact = panel('Contact information',profileForm(row));
    const account = panel('PAVANP account',tag('p',row.account_id?'A verified PAVANP account is linked.':'Link the verified PAVANP account with this contact email to send in-account updates.','help'));
    if (row.email) account.append(button(row.account_id?'Unlink account':'Find and link verified account',()=>run(async()=>{
      await rpc('crm_link_account',{customer:id,link:!row.account_id});
      await reload();
      status(row.account_id?'Account unlinked.':'Verified account linked.');
    })));
    if (row.account_id && !row.archived) account.append(details('Send customer notification',tag('p','The customer will see this message under Account → Project updates.','help'),form('Send notification',[
      field('Notification subject',input('subject','',{max:120,required:true})),field('Message to customer',input('message','',{rows:4,max:1600,required:true}))
    ],async data=>{
      await rpc('crm_send_notice',{customer:id,subject:data.subject,message:data.message});
      await reload();
      status('Notification sent to the customer’s PAVANP account.');
    })));
    const [leads, reminders, history] = await Promise.all([
      profileRecords('crm_leads',id,'Customer leads',{select:'*,studio_enquiries(id,brief,internal_note,status,project,confirmed_call)',order:'created_at.desc,id.desc'},lead=>{
        const item = tag('li');
        const request = lead.studio_enquiries;
        const label = lead.title+' · '+(stages.find(stage=>stage.id===lead.stage_id)?.name || 'Status unavailable');
        const block = details(label,leadForm(lead,reload),leadAssessment(lead,row.business||row.name),convertButton({...lead,customer_id:id}));
        if (request) {
          block.append(details(enquiryLabel(request)+' · '+request.status,tag('p',request.brief,'crm-text'),...(request.confirmed_call?[tag('p','Confirmed call · '+request.confirmed_call)]:[]),
            ...(request.internal_note?[tag('strong','Private Project requests note'),tag('p',request.internal_note,'crm-text')]:[])),requestLink(request.id));
        }
        item.append(block);
        return item;
      },'No leads for this customer.'),
      profileRecords('crm_reminders',id,'Follow-up reminders',{order:'done.asc,due_on.asc,id.asc'},reminder=>{
        const item = reminderRow(reminder,reload);
        if (!reminder.enquiry_id) item.firstChild.append(details('Edit reminder',reminderForm(reminder,reload)));
        return item;
      },'No reminders for this customer.'),
      activity(id)
    ]);
    function reminderForm(reminder, refresh) {
      return form(reminder.id?'Save reminder':'Schedule follow-up',[
        field('Reminder',input('title',reminder.title,{required:true,max:160})),field('Due date',input('due_on',reminder.due_on,{type:'date',required:true}))
      ],async data=>{
        if (!reminder.id) data.customer_id = id;
        data.title = data.title.trim();
        await write('crm_reminders',data,reminder.id);
        await refresh();
        status('Follow-up saved.');
      });
    }
    function addActivity(kind) {
      return form(kind==='Note'?'Save private note':'Log communication',[
        field(kind==='Note'?'Note subject':'Conversation subject',input('title','',{required:true,max:180})),
        ...(kind==='Communication'?[field('Channel',select('channel',[['Email','Email'],['Phone','Phone'],['Meeting','Meeting'],['Chat','Chat'],['Other','Other']]))]:[]),
        field(kind==='Note'?'Private note':'Conversation summary',input('detail','',{rows:4,max:10000,required:true}))
      ],async data=>{
        if (!data.title.trim() || !data.detail.trim()) throw Error('Enter a subject and a message.');
        await write('crm_activity',{customer_id:id,kind,title:[data.channel,data.title.trim()].filter(Boolean).join(' · '),detail:data.detail.trim()});
        await reload();
        status(kind==='Note'?'Private note saved.':'Communication logged.');
      });
    }
    leads.append(details('Add manual lead',leadForm({customer_id:id},reload)));
    reminders.append(details('Add follow-up',reminderForm({},reload)));
    if (!row.archived) {
      const outreach=details('Prepare outreach draft');
      outreach.addEventListener('toggle',async()=>{
        if(!outreach.open||outreach.dataset.loaded)return;
        outreach.dataset.loaded='true';
        try {
          const {outreachForm}=await import('./outreach.js');
          const [saved]=await read('crm_activity',{select:'detail',customer_id:'eq.'+id,kind:'eq.Note',title:'eq.Outreach draft',order:'created_at.desc,id.desc',limit:1});
          outreach.append(await outreachForm(row,saved?.detail,api,async detail=>{
            await write('crm_activity',{customer_id:id,kind:'Note',title:'Outreach draft',detail});
          }));
        } catch(error){delete outreach.dataset.loaded;status(error.message)}
      });
      leads.append(outreach);
    }
    const columns = tag('div',null,'crm-columns');
    const log=panel('Customer activity',actions(details('Add private note',addActivity('Note')),details('Log a conversation',addActivity('Communication'))),history);
    const sections=[['Summary',[leads,reminders]],['Contact & access',[contact,account]],['Activity',[log]]];
    const nav=actions();nav.classList.add('profile-switch');nav.setAttribute('aria-label','Customer profile sections');
    for(const [label,items] of sections){
      const tab=button(label,()=>{for(const b of nav.children)b.setAttribute('aria-pressed',String(b===tab));columns.replaceChildren(...items)});
      nav.append(tab);
    }
    nav.firstElementChild.click();content.append(top,nav,columns);
    return content;
  }
  const pages = {overview,customers,pipeline,followups,settings};
  for (const [key,label] of sections) {
    const control = button(label,()=>go(key,pages[key]));
    control.dataset.section = key;
    nav.append(control);
  }
  try { await loadStages(); }
  catch (error) {
    if (error.status===404 || error.code==='42P01' || error.code==='PGRST205') {
      editor.replaceChildren(heading('Customer relationships','Apply the Studio CRM database migration to enable this workspace.'));
      return;
    }
    throw error;
  }
  if (enquiryId) {
    const [lead] = await read('crm_leads',{select:'customer_id',enquiry_id:'eq.'+enquiryId});
    if (!lead) throw Error('No CRM customer was found for this enquiry.');
    customerId = lead.customer_id;
  }
  if (customerId) show('customers',await profile(customerId),false);
  else if(createCustomer||Object.hasOwn(pages,section)){
    const target=createCustomer?'customers':section;
    show(target,await pages[target](),false);
    if(createCustomer)screen.querySelector('details').open=true;
  } else show('overview',await overview(),false);
  editor.replaceChildren(root);
}
