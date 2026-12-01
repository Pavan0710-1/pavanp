import {request} from './studio/model.js';
import {goals,installStudies} from './composer.js';

const form = document.getElementById('cform');
const work = document.getElementById('workRest');
const byId = id => document.getElementById(id);
const draftKey = 'pp-project-draft-v1';
function readDraft() {
  try {
    const value = JSON.parse(localStorage.getItem(draftKey) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch { return {}; }
}
const savedDraft = readDraft();
let currentPlan = savedDraft.plan, attachment = savedDraft.attachment || {}, attempt, autoInterests = [];
let plannerTouched = Boolean(savedDraft.plannerTouched), restoring = false, saveTimer;

function plannerState() {
  const fields = {};
  for (const id of ['cfgGoal','plPages','cfgProjectType','cfgIndustry','cfgStyle','cfgPalette','cfgBudget','cfgWhen','cfgRequirements']) {
    const input = byId(id);
    if (input) fields[id] = input.value;
  }
  return {
    fields,
    options:[...document.querySelectorAll('#plOpts input:checked')].map(input=>input.dataset.i),
    pages:[...document.querySelectorAll('#cfgPages input:checked')].map(input=>input.value)
  };
}

function formState() {
  if (!form) return {};
  const values = {};
  for (const name of ['kind','preferredDate','preferredWindow','timezone','name','email','business','website','budget','message']) {
    if (form.elements[name]) values[name] = form.elements[name].value;
  }
  values.interests = [...form.querySelectorAll('.chips input:checked')].map(input=>input.id);
  return values;
}

function meaningfulDraft() {
  const values = formState();
  return plannerTouched || Object.keys(attachment).length || Object.entries(values).some(([key,value]) => key !== 'kind' && key !== 'timezone' && key !== 'preferredWindow' && (Array.isArray(value) ? value.length : String(value || '').trim()));
}

function updateDraftNote() {
  const note = byId('sales-draft-note');
  if (note) note.hidden = !meaningfulDraft();
}

function writeDraft() {
  if (restoring) return;
  try {
    if (meaningfulDraft()) localStorage.setItem(draftKey,JSON.stringify({plan:currentPlan,attachment,form:formState(),planner:plannerState(),plannerTouched}));
    else localStorage.removeItem(draftKey);
  } catch {}
  updateDraftNote();
}

function persistDraft() {
  if (restoring) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeDraft,120);
}
window.addEventListener('pagehide',writeDraft);

window.addEventListener('sales:plan', event => {
  currentPlan = {...event.detail, goal:byId('cfgGoal')?.value || ''};
  if (plannerTouched) persistDraft();
});

function restorePlanner() {
  const optionInputs = document.querySelectorAll('#plOpts input');
  if (!optionInputs.length) return setTimeout(restorePlanner,80);
  const planner = savedDraft.planner;
  restoring = true;
  if (planner) {
    for (const [id,value] of Object.entries(planner.fields || {})) if (byId(id)) byId(id).value = value;
    optionInputs.forEach(input => { input.checked = (planner.options || []).includes(input.dataset.i); });
    document.querySelectorAll('#cfgPages input').forEach(input => { input.checked = (planner.pages || []).includes(input.value); });
  }
  byId('plPages').dispatchEvent(new Event('input',{bubbles:true}));
  restoring = false;
  const plannerPage = document.querySelector('.page[data-p="plan"]');
  const touch = () => { plannerTouched = true; persistDraft(); };
  plannerPage.addEventListener('input',touch);
  plannerPage.addEventListener('change',touch);
}
const goalLabel=document.createElement('label');
goalLabel.className='plan-goal';
goalLabel.innerHTML='<span>What should your website do?</span><select class="fi" id="cfgGoal"><option value="">Choose a business goal</option>'+goals.map(goal=>'<option>'+goal+'</option>').join('')+'</select>';
document.querySelector('.pl-grid > div').prepend(goalLabel);
const contextLine=document.createElement('p');
contextLine.className='plan-context';
goalLabel.after(contextLine);
function showContext(){
  contextLine.textContent=[attachment.service,attachment.study].filter(Boolean).join(' · ');
}
function suggest(goal){
  byId('cfgGoal').value=goal;
  if(!plannerTouched){
    const named=goal===goals[2]?['Home','Portfolio','Contact']:goal===goals[1]?['Services','Bookings','Contact']:['Home','Services','Contact'];
    document.querySelectorAll('#cfgPages input').forEach(input=>{if(named.includes(input.value))input.checked=true});
    const feature=document.querySelector('#plOpts input[data-i="'+(goal===goals[2]?'0':'2')+'"]');
    if(feature)feature.checked=true;
  }
  plannerTouched=true;
  showContext();
  byId('plPages').dispatchEvent(new Event('input',{bubbles:true}));
  persistDraft();
}
byId('cfgGoal').addEventListener('change',event=>suggest(event.target.value));
restorePlanner();showContext();

if (work) {
  const cases = document.createElement('section');
  cases.id = 'sales-cases';
  cases.className = 'sales-cases';
  cases.innerHTML = `<p class="cinema-label">Design case studies</p><h2>Three briefs. Three approaches.</h2>
  <p>These concept studies show design decisions you can try in the portfolio or adapt in the configurator.</p>
  <div class="sales-cases-list">
    <details class="sales-case"><summary><b>AquaFlow Plumbing</b><span>Service-led design</span></summary><div>
     <p class="case-challenge">Help a homeowner find the right service and request a callback quickly.</p>
     <p class="case-design">A short service index, prominent enquiry action and simple language give urgent visitors a clear next step.</p>
     <a class="cta" href="#/plan" data-case="AquaFlow Plumbing" data-case-industry="Local business" data-case-style="Modern" data-case-palette="Ocean blue">Start with this design ↗</a>
     <button type="button" class="cta" data-case-preview="aqua">Preview AquaFlow</button></div></details>
    <details class="sales-case"><summary><b>Verdant Landscaping</b><span>Editorial portfolio</span></summary><div>
     <p class="case-challenge">Show the quality of outdoor projects and guide visitors towards a design enquiry.</p>
     <p class="case-design">An image-led layout, calm palette and dedicated project stories give visitors room to explore the work.</p>
     <a class="cta" href="#/plan" data-case="Verdant Landscaping" data-case-industry="Local business" data-case-style="Minimal" data-case-palette="Forest green">Start with this design ↗</a>
     <button type="button" class="cta" data-case-preview="verdant">Preview Verdant</button></div></details>
    <details class="sales-case"><summary><b>VYRA</b><span>Drink concept</span></summary><div>
     <p class="case-challenge">Help visitors recognise a new drink and explore its flavours.</p>
     <p class="case-design">The bottle sits beside an oversized headline on desktop. A restrained dark background keeps the lime packaging in focus as the visitor moves into the flavour collection.</p>
     <a class="cta" href="#/plan" data-case="VYRA" data-case-industry="Creative studio" data-case-style="Bold" data-case-palette="Electric violet">Start with this design ↗</a>
     <button type="button" class="cta" data-case-preview="vyra">Preview VYRA</button></div></details>
  </div>`;
  work.append(cases);
  installStudies();
}

const caseDialog = document.createElement('dialog');
caseDialog.className = 'sales-demo-dialog';
caseDialog.setAttribute('aria-labelledby','sales-demo-title');
caseDialog.innerHTML = `<header><p>Interactive website concept</p><button type="button" class="cta" data-demo-close>Close preview</button></header>
  <div class="sales-demo-site"><nav aria-label="Concept pages"><button type="button" data-demo-page="home" aria-pressed="true">Home</button><button type="button" data-demo-page="details" aria-pressed="false">Explore the offer</button></nav>
  <section><h2 id="sales-demo-title"></h2><p></p><ul hidden></ul><button type="button" class="cta" data-demo-page="details">Explore the offer</button><a class="cta" href="#/contact" data-case-enquiry>Enquire about this style ↗</a></section></div>`;
document.body.append(caseDialog);
const sampleSites = {
  aqua:{brand:'AquaFlow Plumbing',headline:'Get it flowing again.',intro:'Find a service and request a callback from a clean, mobile-first home page.',details:['Urgent plumbing','Blocked drains','Maintenance and repairs']},
  verdant:{brand:'Verdant Landscaping',headline:'Make room to grow.',intro:'An editorial portfolio for gardens, outdoor rooms and landscape design.',details:['Garden design','Outdoor living','Planting plans']},
  vyra:{brand:'VYRA',headline:'Build a bolder identity.',intro:'A creative studio concept that leads with a distinct brand voice and a clear project enquiry path.',details:['Brand direction','Digital experiences','Campaign design']}
};
let activePreview;
function renderSample(page) {
  const sample = sampleSites[activePreview];
  const details = page==='details';
  caseDialog.dataset.concept = activePreview;
  caseDialog.querySelector('h2').textContent = details ? sample.brand + ' · What we do' : sample.headline;
  caseDialog.querySelector('section p').textContent = details ? 'A sample offer page with clear choices and one enquiry path.' : sample.intro;
  const list = caseDialog.querySelector('ul');
  list.hidden = !details;
  list.replaceChildren(...sample.details.map(text=>{
    const item = document.createElement('li');
    item.textContent = text;
    return item;
  }));
  caseDialog.querySelector('section button').hidden = details;
  for (const button of caseDialog.querySelectorAll('nav button')) button.setAttribute('aria-pressed',String(button.dataset.demoPage===page));
}
caseDialog.addEventListener('click',event=>{
  const button = event.target.closest('button');
  if(button?.matches('[data-demo-close]')) caseDialog.close();
  if(button?.matches('[data-demo-page]')) renderSample(button.dataset.demoPage);
});

for (const button of document.querySelectorAll('[data-sales-viewport]')) {
  button.addEventListener('click', () => {
    byId('cfgPreview').dataset.viewport = button.dataset.salesViewport;
    for (const item of document.querySelectorAll('[data-sales-viewport]')) {
      item.setAttribute('aria-pressed', String(item === button));
    }
  });
}

if (form) {
  const kind = form.elements.kind;
  const callFields = byId('sales-call');
  const date = form.elements.preferredDate;
  const zone = form.elements.timezone;
  const attached = byId('sales-attached');
  const review=document.createElement('details');
  review.innerHTML='<summary>Review attached scope</summary><p style="white-space:pre-line"></p><a href="#/plan">Edit in planner →</a>';
  attached.append(review);
  const email = byId('sales-email');
  const note = byId('cnote');
  const send = form.querySelector('button[type=submit]');
  Object.entries({name:120,email:320,business:200,website:1000,budget:400,message:3500}).forEach(([field,limit])=>{
    form.elements[field].maxLength = limit;
  });
  const draftNote = document.createElement('aside');
  draftNote.id = 'sales-draft-note';
  draftNote.className = 'sales-draft-note';
  draftNote.hidden = true;
  draftNote.innerHTML = '<span>Your unfinished brief is saved on this device.</span><button type="button">Clear draft</button>';
  form.insertBefore(draftNote,form.children[1]);

  function renderRequestType() {
    const call = kind.value === 'call';
    callFields.hidden = !call;
    callFields.disabled = !call;
    send.textContent = call ? 'Request a discovery call →' : 'Send project enquiry →';
    date.min = new Intl.DateTimeFormat('sv-SE', { timeZone:zone.value,year:'numeric',month:'2-digit',day:'2-digit' }).format();
  }

  function renderAttachment() {
    const {plan,package:offering,study,service} = attachment;
    const parts = [plan?.goal,plan && plan.scope + ' · ' + plan.pageCount + ' pages',offering,service,study].filter(Boolean);
    attached.hidden = !parts.length;
    attached.querySelector('p').textContent = parts.length ? 'Attached to your enquiry: ' + parts.join(' / ') : '';
    review.hidden=!plan;
    if(plan)review.querySelector('p').textContent=[plan.projectType,plan.pages.join(', '),plan.features.join(', '),[plan.style,plan.palette].join(' · '),plan.budget,plan.timeframe,plan.requirements].filter(Boolean).join('\n');
  }

  kind.addEventListener('change', renderRequestType);
  zone.addEventListener('change', renderRequestType);
  form.addEventListener('input', () => { email.hidden = true; persistDraft(); });
  form.addEventListener('change', persistDraft);
  function clearAutoInterests() {
    for (const id of autoInterests) byId(id).checked = false;
    autoInterests = [];
  }
  byId('sales-detach').addEventListener('click', () => {
    clearAutoInterests();
    attachment = {};
    renderAttachment();
    email.hidden = true;
    persistDraft();
  });

  draftNote.querySelector('button').addEventListener('click', () => {
    try { localStorage.removeItem(draftKey); } catch {}
    form.reset();
    attachment = {};
    autoInterests = [];
    for(const field of document.querySelectorAll('.pl-grid input,.pl-grid select,.pl-grid textarea')){
      if(field.type==='checkbox')field.checked=field.defaultChecked;
      else if(field.tagName==='SELECT')field.selectedIndex=0;
      else field.value=field.defaultValue;
    }
    showContext();
    byId('plPages').dispatchEvent(new Event('input'));
    email.hidden=true;
    plannerTouched = false;
    renderRequestType();
    renderAttachment();
    updateDraftNote();
    note.textContent = 'Saved draft cleared.';
  });

  document.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const click = event.target.closest('button,a');
    if (!click) return;
    if(click.matches('[data-build-goal]')){
      suggest(click.dataset.buildGoal);
    }else if(click.matches('[data-build-study]')){
      attachment.study=click.closest('.study-sheet').querySelector('h2').textContent;
      if(!plannerTouched){
        const preset=work.querySelector('[data-case="'+attachment.study+'"]');
        if(preset){
          byId('cfgStyle').value=preset.dataset.caseStyle;
          byId('cfgPalette').value=preset.dataset.casePalette;
        }
      }
      suggest(byId('cfgGoal').value || goals[click.dataset.buildStudy==='aquaflow'?0:2]);
    }else if(click.matches('[data-service-path]')){
      attachment.service=click.dataset.servicePath;
      byId('cfgProjectType').value=attachment.service;
      showContext();
      byId('cfgProjectType').dispatchEvent(new Event('change'));
    }else if (click.matches('#plSend,[data-send-plan]')) {
      if (!currentPlan) return;
      clearAutoInterests();
      attachment.plan = currentPlan;
      autoInterests = currentPlan.interests.filter(id=>!byId(id).checked);
      for (const id of autoInterests) byId(id).checked = true;
    } else if (click.matches('[data-package]') && click.getAttribute('href') === '#/contact') {
      attachment.package = click.closest('.package').querySelector('.lab').textContent.replace(/^\d+\s*\/\s*/,'');
      kind.value = 'quote';
    } else if (click.matches('[data-service]')) {
      attachment.service = click.dataset.service;
      kind.value = 'quote';
    } else if (click.matches('[data-project][href="#/contact"]')) {
      attachment.study = click.dataset.project;
      kind.value = 'quote';
    } else if (click.matches('[data-book-request]')) {
      kind.value = 'call';
    } else if (click.matches('[data-case]')) {
      attachment.study = click.closest('details').querySelector('summary b').textContent;
      if(!plannerTouched)for (const [id,field] of [['cfgIndustry','caseIndustry'],['cfgStyle','caseStyle'],['cfgPalette','casePalette']]) byId(id).value = click.dataset[field];
      suggest(byId('cfgGoal').value||goals[click.dataset.case==='AquaFlow Plumbing'?0:2]);
      byId('cfgStyle').dispatchEvent(new Event('change'));
    } else if (click.matches('[data-case-preview]')) {
      activePreview = click.dataset.casePreview;
      renderSample('home');
      caseDialog.showModal();
    } else if (click.matches('[data-case-enquiry]')) {
      attachment.study = sampleSites[activePreview].brand;
      caseDialog.close();
    } else return;
    renderAttachment();
    renderRequestType();
    email.hidden = true;
    persistDraft();
  });

  function buildBrief(details, contact) {
    const lines = [
      ['Request',details.kind === 'call' ? 'Discovery call' : 'Project quote'],
      ['Name',details.name],['Email',contact],['Business',details.business],['Existing website',details.website],
      ['Package',details.package],['Service',details.service],['Design study',details.study],['Interests',details.interests.join(', ')],
      ['Budget or timing note',details.budgetNote],
      ['Preferred call',details.booking && [details.booking.date,details.booking.window,details.booking.timezone].join(' · ')]
    ];
    if (details.plan) {
      const p = details.plan;
      lines.push(['Business goal',p.goal],['Suggested scope',p.scope],['Project type',p.projectType],['Business type',p.industry],['Style',p.style],['Palette',p.palette],
        ['Page count',p.pageCount],['Named pages',p.pages.join(', ')],['Features',p.features.join(', ')],
        ['Budget (AUD)',p.budget],['Timeframe',p.timeframe],['Requirements',p.requirements]);
    }
    return lines.filter(([,value])=>value).map(([label,value])=>label + ': ' + value).join('\n') + '\n\nProject description\n' + details.message;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (send.disabled) return;
    renderRequestType();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const get = name => String(data.get(name) || '').trim();
    const name = get('name');
    const contact = get('email').toLowerCase();
    const message = get('message');
    if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
      note.textContent = 'Add your name, a valid email and a short project description.';
      return;
    }
    const website = get('website');
    if (website && !/^https?:\/\//i.test(website)) {
      note.textContent = 'Enter a website address starting with https:// or http://.';
      return;
    }
    const {plan,package:offering,study,service} = attachment;
    const details = {
      kind:kind.value,name,message,website,business:get('business'),budgetNote:get('budget'),
      interests:[...form.querySelectorAll('.chips input:checked')].map(input=>input.value)
    };
    if (plan) {
      const {interests,...scope} = plan;
      details.plan = scope;
    }
    if (offering) details.package = offering;
    if (service) details.service = service;
    if (study) details.study = study;
    if (details.kind === 'call') details.booking = {date:get('preferredDate'),window:get('preferredWindow'),timezone:get('timezone')};
    const brief = buildBrief(details,contact);
    if (brief.length > 10000 || new TextEncoder().encode(JSON.stringify(details)).length > 12000 || message.length > 3500 || name.length > 120) {
      note.textContent = 'Please shorten the project description or requirements before sending.';
      return;
    }
    const signature = JSON.stringify([contact,details]);
    if (attempt?.signature !== signature) attempt = {signature,id:crypto.randomUUID()};
    send.disabled = true;
    email.hidden = true;
    note.textContent = 'Sending your request…';
    try {
      let reference;
      try {
        reference = await request('/rest/v1/rpc/studio_submit_project',{
          method:'POST',signal:AbortSignal.timeout?.(15000),
          body:JSON.stringify({request_id:attempt.id,contact_text:contact,brief_text:brief,project:details})
        });
      } catch (error) {
        if (error.code !== 'PGRST202') throw error;
        await request('/rest/v1/rpc/studio_submit',{method:'POST',signal:AbortSignal.timeout?.(15000),body:JSON.stringify({contact_text:contact,brief_text:brief})});
      }
      note.textContent = (details.kind === 'call'
        ? 'Call request received. Your time will be confirmed by email.'
        : 'Project enquiry received. I’ll reply by email.') + (reference ? ' Reference: ' + reference.slice(0,8) + '.' : '');
      form.reset();
      attachment = {};
      autoInterests = [];
      attempt = null;
      plannerTouched = false;
      try { localStorage.removeItem(draftKey); } catch {}
      renderRequestType();
      renderAttachment();
      updateDraftNote();
    } catch (error) {
      const limited = error.code === 'PT429' || error.status === 429;
      note.textContent = limited ? 'Please wait a minute before sending another enquiry.' : 'I couldn’t confirm delivery. Retry here or open an email draft with your brief.';
      if (!limited) {
        email.href = 'mailto:hello@pavanp.me?subject='+encodeURIComponent(details.kind === 'call' ? 'Discovery call request' : 'Website project enquiry')+'&body='+encodeURIComponent(brief);
        email.hidden = false;
      }
    } finally {
      send.disabled = false;
    }
  });
  restoring = true;
  for (const [name,value] of Object.entries(savedDraft.form || {})) {
    if (name === 'interests') continue;
    if (form.elements[name] && typeof value === 'string') form.elements[name].value = value;
  }
  for (const id of savedDraft.form?.interests || []) if (byId(id)) byId(id).checked = true;
  restoring = false;
  renderRequestType();
  renderAttachment();
  updateDraftNote();
}
