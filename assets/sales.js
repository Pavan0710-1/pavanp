import {installConfigurator,salesEvent} from './configurator.js?v=audit-1';
import {request,safeLink,tag} from './studio/model.js';
import {goals} from './composer.js';
import {cleanPortfolio,portfolioDefaults} from './portfolio-data.js';
import {installPortfolio} from './portfolio.js?v=business-1';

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
let currentPlan = savedDraft.plan, attachment = savedDraft.attachment || {}, attempt = savedDraft.attempt, autoInterests = [];
let configurator, plannerTouched = Boolean(savedDraft.plannerTouched), restoring = false, saveTimer;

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
    if (meaningfulDraft()) localStorage.setItem(draftKey,JSON.stringify({plan:currentPlan,attachment,attempt,form:formState(),planner:plannerState(),configuration:configurator?.state,plannerTouched}));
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
  configurator?.refresh(attachment.study);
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
  const touch = () => { plannerTouched = true; configurator.refresh(attachment.study); salesEvent('configurator_started'); persistDraft(); };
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
configurator=installConfigurator(savedDraft.configuration,{
  plan:()=>currentPlan,
  change:()=>{plannerTouched=true;persistDraft();},
  inspiration:name=>{
    attachment.study=name;
    configurator.chooseStudy(name);
    showContext();
    configurator.refresh(name);
    salesEvent('demo_selected');
  }
});
restorePlanner();showContext();configurator.refresh(attachment.study);

if (work) {
  // Put the current business portfolio before the preserved experimental Work
  // introduction so visitors reach the live demonstrations immediately.
  work.closest('.page')?.prepend(work);
  const cases = document.createElement('section');
  cases.id = 'sales-cases';
  cases.className = 'sales-cases';
  const label=tag('p','Demonstration case studies','cinema-label'),heading=tag('h2'),intro=tag('p'),list=tag('div',null,'sales-cases-list');
  intro.textContent='These are concept websites, not paid customer projects. Explore the live builds, inspect the design choices or carry one into your own project brief.';
  cases.append(label,heading,intro,list);
  function renderCases(value){
    const projects=cleanPortfolio(value).filter(project=>project.enabled!==false);
    heading.textContent=projects.length+' demonstrations. '+projects.length+' distinct approaches.';
    list.replaceChildren();
    for(const project of projects){
      const details=tag('details',null,'sales-case'),summary=tag('summary'),body=tag('div');
      summary.append(tag('b',project.name),tag('span',project.industry));
      body.append(tag('p',project.overview,'case-challenge'),tag('p',project.design,'case-design'));
      const inspect=tag('a','Inspect the project ↗','cta');inspect.href='#/work/'+project.id;
      const plan=tag('a','Start with this direction ↗','cta');plan.href='#/plan';Object.assign(plan.dataset,{case:project.name,caseIndustry:project.businessType,caseStyle:project.style,casePalette:project.palette});
      body.append(inspect,plan);
      const live=safeLink(project.domain);if(live){const launch=tag('a','View live website ↗','cta');launch.href=live;launch.target='_blank';launch.rel='noopener';body.append(launch)}
      details.append(summary,body);list.append(details);
    }
  }
  renderCases(portfolioDefaults);
  addEventListener('studio:portfolio',event=>renderCases(event.detail?.projects));
  const more=document.createElement('details');
  more.className='work-play';
  more.append(tag('summary','Read all design notes'),cases);
  work.append(more);
  installPortfolio(portfolioDefaults);
}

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

  const clearDraft = draftNote.querySelector('button');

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
    if(plan)review.querySelector('p').textContent=[...configurator.lines(plan), Number.isFinite(plan.estimate) ? 'Indicative estimate (AUD): '+plan.estimate : 'Request a quote'].join('\n');
  }

  kind.addEventListener('change', renderRequestType);
  zone.addEventListener('change', renderRequestType);
  form.addEventListener('input', () => { email.hidden = true; salesEvent('enquiry_started'); persistDraft(); });
  form.addEventListener('change', persistDraft);
  function clearAutoInterests() {
    for (const id of autoInterests) byId(id).checked = false;
    autoInterests = [];
  }
  byId('sales-detach').addEventListener('click', () => {
    clearAutoInterests();
    attachment = {};
    showContext();
    configurator.refresh();
    renderAttachment();
    email.hidden = true;
    persistDraft();
  });

  function resetDraft() {
    clearTimeout(saveTimer);
    form.reset();
    attachment = {};
    attempt = null;
    autoInterests = [];
    plannerTouched = false;
    for (const id of Object.keys(plannerState().fields)) {
      const input = byId(id);
      input.value = input.tagName === 'SELECT' ? input.options[0].value : input.defaultValue;
    }
    for (const input of document.querySelectorAll('#cfgPages input,#plOpts input')) {
      input.checked = input.defaultChecked;
    }
    configurator.reset();
    showContext();
    byId('plPages').dispatchEvent(new Event('input'));
    email.hidden = true;
    renderRequestType();
    renderAttachment();
    writeDraft();
  }

  clearDraft.addEventListener('click', () => {
    resetDraft();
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
        const preset=[...work.querySelectorAll('[data-case]')].find(item=>item.dataset.case===attachment.study);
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
      attachment.plan = configurator.project(currentPlan);
      if (!form.elements.business.value) form.elements.business.value = attachment.plan.business;
      if (!form.elements.message.value) form.elements.message.value = attachment.plan.businessGoals || attachment.plan.requirements || attachment.plan.goal;
      if (!form.elements.website.value && safeLink(attachment.plan.website)?.startsWith('http')) form.elements.website.value = attachment.plan.website;
      review.open = true;
      autoInterests = currentPlan.interests.filter(id=>!byId(id).checked);
      for (const id of autoInterests) byId(id).checked = true;
    } else if (click.matches('[data-package][href="#/plan"]')) {
      attachment.package = click.dataset.package;
      configurator.chooseType(click.dataset.websiteType);
      if (click.dataset.package === 'WEBSITE CARE') {
        byId('cfgProjectType').value = 'Ongoing website care';
        byId('cfgProjectType').dispatchEvent(new Event('change',{bubbles:true}));
      }
      plannerTouched = true;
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
      attachment.study = click.dataset.case;
      if(!plannerTouched)for (const [id,field] of [['cfgIndustry','caseIndustry'],['cfgStyle','caseStyle'],['cfgPalette','casePalette']]) byId(id).value = click.dataset[field];
      suggest(byId('cfgGoal').value||goals[click.dataset.caseIndustry==='Hospitality'?1:click.dataset.caseIndustry==='Local business'?0:2]);
      byId('cfgStyle').dispatchEvent(new Event('change'));
    } else return;
    configurator.refresh(attachment.study);
    if (click.matches('[data-case],[data-build-study],[data-project]')) {
      configurator.chooseStudy(attachment.study);
      configurator.refresh(attachment.study);
      salesEvent('demo_selected');
    }
    renderAttachment();
    renderRequestType();
    email.hidden = true;
    persistDraft();
  });

  const draftSnapshot = () => JSON.stringify([formState(),attachment,plannerState(),configurator.state]);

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
        ['Indicative estimate (AUD)',p.estimate],['Service type',p.service],['Business goals',p.businessGoals],['Branding',p.branding],['Colour',p.colour],['Logo link',p.logo],['Budget (AUD)',p.budget],['Timeframe',p.timeframe],['Requirements',p.requirements]);
    }
    return lines.filter(([,value])=>value).map(([label,value])=>label + ': ' + value).join('\n') + '\n\nProject description\n' + details.message;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (send.disabled) return;
    renderRequestType();
    const options = form.querySelector('.enquiry-options');
    if (options?.querySelector(':invalid')) options.open = true;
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
      if (options) options.open = true;
      form.elements.website.focus();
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
    writeDraft();
    const snapshot = draftSnapshot();
    const requestId = attempt.id;
    send.disabled = true;
    clearDraft.disabled = true;
    email.hidden = true;
    note.textContent = 'Sending your request…';
    try {
      let reference;
      try {
        reference = await request('/rest/v1/rpc/studio_submit_project',{
          method:'POST',signal:AbortSignal.timeout?.(15000),
          body:JSON.stringify({request_id:requestId,contact_text:contact,brief_text:brief,project:details})
        });
        // The project RPC echoes the idempotency key. An empty or unrelated
        // response must leave the draft (and its retry key) intact.
        if (reference !== requestId) throw new Error('Missing project receipt');
      } catch (error) {
        if (error.code !== 'PGRST202') throw error;
        await request('/rest/v1/rpc/studio_submit',{method:'POST',signal:AbortSignal.timeout?.(15000),body:JSON.stringify({contact_text:contact,brief_text:brief})});
      }
      note.textContent = (details.kind === 'call'
        ? 'Call request received. Your time will be confirmed by email.'
        : 'Project enquiry received. I’ll reply by email.') + (reference ? ' Reference: ' + reference + '.' : '');
      if (snapshot === draftSnapshot()) resetDraft();
      else {
        attempt = null;
        persistDraft();
      }
    } catch (error) {
      const limited = error.code === 'PT429' || error.status === 429;
      note.textContent = limited ? 'Please wait a minute before sending another enquiry.' : 'I couldn’t confirm delivery. Retry here or open an email draft with your brief.';
      if (!limited) {
        email.href = 'mailto:hello@pavanp.me?subject='+encodeURIComponent(details.kind === 'call' ? 'Discovery call request' : 'Website project enquiry')+'&body='+encodeURIComponent(brief);
        email.hidden = false;
      }
    } finally {
      send.disabled = false;
      clearDraft.disabled = false;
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
