import {tag} from '../assets/studio/model.js';

const legacyStatuses = ['New','In progress','Closed'];
const statuses = ['New','In progress','Contacted','Call proposed','Call booked','Quoted','Closed'];
const formatTime = new Intl.DateTimeFormat('en-AU',{dateStyle:'medium',timeStyle:'short',timeZone:'Australia/Sydney'});

function button(text,action) {
  const control = tag('button',text);
  control.type = 'button';
  control.onclick = action;
  return control;
}

function field(text,input) {
  const label = tag('label',text);
  input.setAttribute('aria-label',text);
  label.append(input);
  return label;
}

function cardFor(row, api, task, status, redraw) {
  const modern = Object.hasOwn(row,'updated_at');
  const project = row.project || {};
  const owner = project.name || row.contact;
  const card = tag('details',null,'inquiry');
  const summary = tag('summary',owner + ' · ' + (project.kind==='call'?'Discovery call':project.kind==='quote'?'Project quote':'Enquiry') + ' · ' + row.status);
  card.append(summary,tag('p',row.contact + ' · ' + formatTime.format(new Date(row.created_at)) + ' Sydney time'));
  if (project.booking) card.append(tag('p','Requested: ' + [project.booking.date,project.booking.window,project.booking.timezone].join(' · ')));
  card.append(tag('pre',row.brief,'inquiry-brief'));
  const panel = tag('div',null,'fields');
  const state = tag('select');
  for (const option of modern ? statuses : legacyStatuses) state.add(new Option(option,option,false,row.status===option));
  panel.append(field('Status',state));

  const follow = tag('input');
  follow.type = 'date';
  follow.value = row.follow_up_on || '';
  const confirmed = tag('input');
  confirmed.maxLength = 180;
  confirmed.value = row.confirmed_call || '';
  confirmed.placeholder = 'e.g. 12 Jan, 2 pm Sydney time';
  const notes = tag('textarea');
  notes.maxLength = 4000;
  notes.value = row.internal_note || '';
  if (modern) {
    panel.append(field('Follow up on',follow),field('Confirmed call time and timezone',confirmed),field('Private notes',notes));
    if(row.last_contacted_at) panel.append(tag('p','Last contacted: ' + formatTime.format(new Date(row.last_contacted_at)) + ' Sydney time','help'));
  }
  card.append(panel);

  function save(contacted) {
    return task(async () => {
      const next = contacted && ['New','In progress'].includes(state.value) ? 'Contacted' : state.value;
      if(next==='Call booked' && !confirmed.value.trim()) throw Error('Enter the confirmed call time and timezone before marking it booked.');
      const body = {status:next};
      if(modern) {
        Object.assign(body,{follow_up_on:follow.value || null,internal_note:notes.value.trim(),confirmed_call:confirmed.value.trim() || null});
        if(contacted) body.last_contacted_at = new Date().toISOString();
      }
      const filters = new URLSearchParams({id:'eq.'+row.id});
      if(modern) filters.set('updated_at','eq.'+row.updated_at);
      const saved = await api('/rest/v1/studio_enquiries?'+filters,{
        method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(body)
      });
      if (!Array.isArray(saved) || saved.length !== 1) throw Error('This request changed in another session. Refresh it before saving.');
      Object.assign(row,saved[0]);
      status('Enquiry updated.');
      redraw(row.id);
    });
  }

  const actions = tag('div',null,'actions');
  actions.append(button('Save changes',()=>save(false)));
  if(modern) {
    const customer = tag('a','Open CRM customer');
    customer.href = '#customer-for='+encodeURIComponent(row.id);
    actions.append(customer);
  }
  if(modern) actions.append(button('Mark contacted',()=>save(true)));
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.contact)) {
    const reply = tag('a','Open email reply');
    function setReply() {
      const slot = confirmed.value.trim();
      const lines = ['Hi ' + (project.name || 'there') + ',', '',
        'Thanks for getting in touch about your website.'];
      if (slot) lines.push('',state.value==='Call booked' ? 'Confirming our discovery call for ' + slot + '.' : 'Would ' + slot + ' work for a discovery call?');
      lines.push('','Pavan');
      reply.href = 'mailto:'+encodeURIComponent(row.contact).replace('%40','@')+'?subject='+encodeURIComponent('Your PAVANP '+(project.kind==='call'?'discovery call':'website enquiry'))+'&body='+encodeURIComponent(lines.join('\n'));
    }
    confirmed.addEventListener('input',setReply);
    state.addEventListener('change',setReply);
    setReply();
    actions.append(reply);
  }
  card.append(actions);
  return card;
}

export async function openInbox(editor,api,task,status,requestId) {
  const conversion = tag('details');
  conversion.append(tag('summary','Sales activity · last 30 days'));
  conversion.addEventListener('toggle',async()=>{
    if (!conversion.open || conversion.dataset.loaded) return;
    const note = tag('p','Loading activity…');
    conversion.append(note);
    try {
      const rows = await api('/rest/v1/rpc/studio_sales_summary',{method:'POST',body:'{}'});
      conversion.dataset.loaded='true';
      note.textContent=rows.length?'Counts represent recorded actions, and stored enquiries are counted separately.':'No sales activity recorded yet.';
      const labels={demo_selected:'Demonstration selections',configurator_started:'Configurator starts',configurator_completed:'Configurator completions',feature_selected:'Selected feature',enquiry_started:'Enquiry starts',enquiry_succeeded:'Stored enquiries'};
      const list=tag('ul');
      for(const row of rows)list.append(tag('li',(row.option||labels[row.event]||row.event)+' · '+row.total));
      conversion.append(list);
    } catch(error) {
      note.textContent=error.code==='PGRST202'?'Apply Supabase migration 008 to enable sales activity.':'Sales activity is temporarily unavailable.';
      conversion.addEventListener('toggle',()=>note.remove(),{once:true});
    }
  });
  const filters = tag('div',null,'inbox-filters');
  const state = tag('select');
  state.add(new Option('All statuses',''));
  statuses.forEach(item=>state.add(new Option(item,item)));
  const list = tag('div');
  const next = button('Next page',()=>task(()=>load(offset+25)));
  const previous = button('Previous page',()=>task(()=>load(Math.max(0,offset-25))));
  let rows, offset = 0;
  function redraw(openId) {
    list.replaceChildren(...rows.slice(0,25).map(row=>{
      const card = cardFor(row,api,task,status,redraw);
      card.open = row.id===openId;
      return card;
    }));
    if(!rows.length) list.append(tag('p','No enquiries match this view.'));
    if(requestId) return;
    next.disabled = rows.length<=25;
    previous.disabled = offset===0;
  }
  async function load(from) {
    const query = new URLSearchParams({select:'*',order:'created_at.desc,id.desc',limit:'26',offset:String(from)});
    if(requestId) query.set('id','eq.'+requestId);
    else if(state.value) query.set('status','eq.'+state.value);
    rows = await api('/rest/v1/studio_enquiries?'+query);
    offset = from;
    redraw(requestId);
  }
  state.onchange = () => task(()=>load(0));
  filters.append(field('Filter by status',state),button('Refresh',()=>task(()=>load(0))));
  await load(0);
  editor.replaceChildren(tag('h2','Project enquiries'),tag('p','Confirm call times by email, then record the agreed time and mark the enquiry as booked.','help'),...(requestId?[list]:[conversion,filters,list,previous,next]));
}
