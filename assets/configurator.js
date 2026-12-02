import {tag,safeLink,request} from './studio/model.js';
import {cleanPortfolio,portfolioDefaults} from './portfolio-data.js';
import {industries,types,styles,features,faqs,estimate,aud} from './sales-options.js';

const defaults = {industry:'',type:'',style:'',business:'',colour:'#bc532d',branding:'',logo:'',website:'',goal:'',customPages:'',features:[]};
const stepNames = ['Industry','Website type','Design','Pages','Features','Brand','Requirements','Review'];
const appearance = [
  ['#ecece4','#202821','system-ui'],['#f5e8d9','#392621','Georgia'],['#fff4cb','#25202b','system-ui'],
  ['#edf2f5','#143448','system-ui'],['#181e22','#faf2e3','Georgia'],['#fbede2','#27271e','system-ui']
];
const seen = new Set();
let analyticsUnavailable = false;
export function salesEvent(event, option='') {
  if (analyticsUnavailable || new URLSearchParams(location.search).has('studio-preview')) return;
  const key = event+':'+option;
  if (seen.has(key)) return;
  seen.add(key);
  request('/rest/v1/rpc/studio_sales_event',{method:'POST',signal:AbortSignal.timeout?.(4500),body:JSON.stringify({event_name:event,option_name:option})}).catch(error=>{
    if (error.code === 'PGRST202' || error.status === 404) analyticsUnavailable = true;
    else seen.delete(key);
  });
}

export function installConfigurator(saved, hooks) {
  const get = id => document.getElementById(id);
  const grid = document.querySelector('.pl-grid');
  const state = {...defaults,...saved};
  const suggestedIndustry = new URLSearchParams(location.search).get('industry');
  if (location.hash==='#/plan' && !state.industry && Object.hasOwn(industries,suggestedIndustry)) state.industry=suggestedIndustry;
  let current = 0, viewport = 'desktop', previewPage = 'Home', inspiration = '', catalogue = portfolioDefaults, settings = {};
  const shell = tag('section',null,'configure');
  shell.id = 'website-configurator';
  const main = tag('div',null,'configure-main'), preview = tag('aside',null,'configure-preview');
  const steps = tag('nav',null,'configure-steps');
  steps.setAttribute('aria-label','Configuration steps');
  const sections = stepNames.map(name => {
    const section = tag('section',null,'configure-step');
    const heading = tag('h3',name);
    heading.tabIndex = -1;
    section.append(heading);
    return section;
  });
  const actions = tag('div',null,'configure-actions');
  preview.tabIndex=-1;
  preview.setAttribute('aria-label','Live website concept');
  const button = (title,fn) => {
    const node = tag('button',title,'cta');
    node.type = 'button';
    node.onclick = fn;
    return node;
  };
  const back = button('Back',()=>go(current-1));
  const next = button('Continue →',()=>go(current+1));
  next.classList.add('solid');
  const send = tag('a','Continue to enquiry →','cta solid');
  send.href = '#/contact';
  send.dataset.sendPlan = '';
  send.addEventListener('click',()=>{
    salesEvent('configurator_completed');
    state.features.forEach(feature=>salesEvent('feature_selected',feature));
  });
  actions.append(back,next,send,button('Preview design',()=>preview.focus()));
  main.append(steps,...sections,actions);
  shell.append(main,preview);
  grid.before(shell);

  const controls = {};
  function changed() {
    render();
    hooks.change();
    salesEvent('configurator_started');
  }
  function input(key,title,{values,type='text',max=180,area=false}={}) {
    const label = tag('label',title,'configure-field'), field = tag(values?'select':area?'textarea':'input',null,'fi');
    field.setAttribute('aria-label',title);
    if (values) {
      field.add(new Option('Choose '+title.toLowerCase(),''));
      values.forEach(value=>field.add(new Option(value,value)));
    } else {
      if (!area) field.type = type;
      field.maxLength = max;
    }
    field.value = state[key];
    if (type === 'color' && !/^#[0-9a-f]{6}$/i.test(state[key])) field.value = defaults.colour;
    field.addEventListener('input',()=>{state[key]=field.value;changed();});
    label.append(field);
    controls[key] = field;
    return label;
  }
  const industry = input('industry','Business industry',{values:Object.keys(industries)});
  const type = input('type','Website type',{values:types});
  const style = input('style','Design direction',{values:styles});
  const recommendation = tag('div',null,'configure-recommendation');
  sections[0].append(industry,recommendation);
  sections[1].append(type,document.querySelector('label[for=cfgProjectType]'),get('cfgProjectType'));
  sections[2].append(style);
  const namedPages = get('cfgPages');
  for (const page of ['Gallery','Pricing','Booking','FAQ','Menu','Listings','Service areas','Schedule']) {
    const label = tag('label'), item = tag('input');
    item.type = 'checkbox';item.value = page;label.append(item,' '+page);namedPages.append(label);
  }
  const range = get('plPages').parentElement;
  range.before(tag('label','Approximate page count'));
  range.previousElementSibling.htmlFor = 'plPages';
  sections[3].append(namedPages,range.previousElementSibling,range,input('customPages','Custom pages (comma separated)',{max:320}));
  const featureList = tag('fieldset',null,'configure-options');
  featureList.append(tag('legend','Website features'));
  const featureInputs = features.map(feature=>{
    const label = tag('label'), field = tag('input');
    field.type = 'checkbox';field.value = feature;field.checked=state.features.includes(feature);
    field.onchange = ()=>{state.features=featureInputs.filter(item=>item.checked).map(item=>item.value);changed();};
    label.append(field,tag('span',feature));featureList.append(label);return field;
  });
  const legacyFeatures = tag('details');
  legacyFeatures.append(tag('summary','Additional studio services and experiments'),get('plOpts'));
  sections[4].append(featureList,legacyFeatures);
  sections[5].append(input('business','Business name'),input('colour','Preferred colour',{type:'color'}),input('branding','Branding preferences',{area:true,max:500}),input('logo','Optional logo link',{type:'url',max:500}));
  sections[6].append(document.querySelector('.plan-goal'),input('goal','Business goals',{area:true,max:500}),input('website','Existing website',{type:'url',max:500}),...['cfgBudget','cfgWhen','cfgRequirements'].flatMap(id=>[document.querySelector('label[for="'+id+'"]'),get(id)]));
  const summary = tag('pre',null,'configure-summary'), pricing = tag('div',null,'configure-price'), context = document.querySelector('.plan-context');
  const copy = button('Copy brief',async()=>{
    try { await navigator.clipboard.writeText(summary.textContent);copy.textContent='Copied'; }
    catch { copy.textContent='Select the brief to copy it'; }
  });
  sections[7].append(context,summary,pricing,copy);

  const toolbar = tag('div',null,'configure-toolbar');
  toolbar.append(tag('span','Interactive design concept'));
  const viewButtons = ['desktop','phone'].map(mode=>button(mode==='desktop'?'Desktop':'Phone',()=>{viewport=mode;renderPreview();}));
  toolbar.append(...viewButtons);
  const canvas = tag('div',null,'configure-canvas');
  preview.append(toolbar,canvas,tag('p','Explore the layout and buttons. This is a design demonstration.','configure-caption'),button('Back to choices',()=>sections[current].querySelector('h3').focus()));
  const faq = tag('section',null,'configure-faq');
  document.querySelector('.page[data-p="services"]').append(faq);
  grid.hidden = true;
  const stepButtons = stepNames.map((name,index)=>{
    const item = button((index+1)+'. '+name,()=>go(index));
    steps.append(item);return item;
  });
  function go(index,focus=true) {
    current = index;
    sections.forEach((section,i)=>section.hidden=i!==index);
    stepButtons.forEach((item,i)=>i===index?item.setAttribute('aria-current','step'):item.removeAttribute('aria-current'));
    back.hidden=index===0;next.hidden=index===7;send.hidden=index!==7;
    if (focus) sections[index].querySelector('h3').focus();
    render();
  }
  function customPages() {
    return [...new Set(state.customPages.split(',').map(page=>page.trim().slice(0,60)).filter(Boolean))].slice(0,10);
  }
  function project(plan) {
    const pages = [...new Set([...plan.pages,...customPages()])];
    const pageCount = Math.max(plan.pageCount,pages.length);
    const selectedFeatures = [...new Set([...plan.features,...state.features])];
    const type = state.type || plan.projectType;
    const style = state.style || plan.style;
    const quote = estimate(settings.pricing,{type,style,pages:pageCount,features:selectedFeatures,service:plan.projectType});
    return {...plan,projectType:type,service:plan.projectType,industry:state.industry || plan.industry,style,pages,pageCount,features:selectedFeatures,
      business:state.business,colour:state.colour,branding:state.branding,logo:state.logo,website:state.website,businessGoals:state.goal,estimate:quote?.total??null};
  }
  function lines(plan) {
    return [
      ['Website',plan.projectType],['Service',plan.service],['Industry',plan.industry],['Business',plan.business],['Design',plan.style],
      ['Colour',plan.colour],['Palette',plan.palette],['Pages',plan.pageCount+' · '+(plan.pages.join(', ')||'Names to discuss')],
      ['Features',plan.features.join(', ')],['Inspiration',inspiration],['Budget',plan.budget],['Timeline',plan.timeframe],
      ['Existing website',plan.website],['Branding',plan.branding],['Logo link',plan.logo],['Goal',plan.goal],
      ['Business goals',plan.businessGoals],['Requirements',plan.requirements]
    ].filter(([,value])=>value).map(([label,value])=>label+': '+value);
  }
  function renderPreview() {
    const index = Math.max(0,styles.indexOf(state.style));
    const [surface,ink,font] = appearance[index];
    viewButtons.forEach((item,i)=>item.setAttribute('aria-pressed',String(viewport===['desktop','phone'][i])));
    canvas.dataset.viewport=viewport;canvas.dataset.style=String(index);
    canvas.style.setProperty('--preview-bg',surface);canvas.style.setProperty('--preview-ink',ink);
    canvas.style.setProperty('--preview-font',font);canvas.style.setProperty('--preview-accent',controls.colour.value);
    const nav = tag('nav',null,'concept-nav');
    nav.setAttribute('aria-label','Concept pages');
    const pages = [...new Set(['Home',...Array.from(namedPages.querySelectorAll(':checked'),item=>item.value),...customPages(),'Contact'])];
    if (!pages.includes(previewPage)) previewPage='Home';
    for (const page of pages.slice(0,7)) {
      const item=button(page,()=>{previewPage=page;renderPreview();canvas.querySelector('[aria-current]')?.focus();});
      if (page===previewPage) item.setAttribute('aria-current','page');
      nav.append(item);
    }
    const headline = previewPage==='Home' ? state.business || state.industry || 'Your business' : previewPage;
    const hero = tag('div',null,'concept-hero');
    const photo = catalogue.find(item=>item.name===inspiration)?.desktopMedia;
    if (typeof photo==='string' && /^\/assets\/studies\/[a-z0-9-]+\.webp$/.test(photo)) {
      const image = tag('img');image.src=photo;image.alt='';image.loading='lazy';hero.append(image);
    }
    const content = tag('div');
    const action = state.features.includes('Online bookings') || state.type==='Booking website' ? 'Find an appointment' : state.features.includes('E-commerce') || state.type==='E-commerce website' ? 'Explore products' : 'Request a quote';
    const demoAction = button(action,()=>{const label=tag('p',action+' would open here on your website.');label.setAttribute('role','status');demoAction.replaceWith(label);});
    content.append(tag('strong',headline),tag('p',previewPage==='Home'?'Designed around your customers.':'Example '+previewPage.toLowerCase()+' content'),demoAction);
    hero.append(content);canvas.replaceChildren(nav,hero);
  }
  function renderRecommendation() {
    recommendation.replaceChildren();
    const entry = industries[state.industry];
    if (!entry) return;
    const [defaultId,kind,pages,feature,reason] = entry;
    const id = settings.recommendations?.[state.industry] ?? defaultId;
    const project = catalogue.find(item=>item.id===id && item.enabled!==false);
    recommendation.append(tag('strong',kind),tag('p',reason),tag('p','Start with '+pages+' and consider '+feature.toLowerCase()+'.'));
    recommendation.append(button('Use suggested website type',()=>{state.type=kind;controls.type.value=kind;changed();go(1);}));
    recommendation.append(button('Add suggested pages and feature',()=>{
      const wanted = pages.split(', ');
      for (const item of namedPages.querySelectorAll('input')) if (wanted.includes(item.value)) item.checked=true;
      const field=featureInputs.find(item=>item.value===feature);
      if (field) {field.checked=true;field.dispatchEvent(new Event('change'));}
      namedPages.dispatchEvent(new Event('change',{bubbles:true}));
      go(3);
    }));
    if (!project) return;
    const detail = tag('a','Explore '+project.name+' ↗','cta');
    detail.href='#/work/'+project.id;
    recommendation.append(detail);
    const url=safeLink(project.domain);
    if (url && portfolioDefaults.some(item=>item.id===project.id && item.domain===project.domain && item.id!=='ember')) {
      const launch=tag('a','View live demo ↗','cta');launch.href=url;launch.target='_blank';launch.rel='noopener';recommendation.append(launch);
    }
    const use = button(inspiration===project.name?'Inspiration selected':'Use as inspiration',()=>{
      hooks.inspiration(project.name);
      changed();
    });
    use.disabled=inspiration===project.name;
    recommendation.append(use);
  }
  function render() {
    renderPreview();
    renderRecommendation();
    const plan = hooks.plan();
    if (!plan) return;
    const scope = project(plan);
    summary.textContent=lines(scope).join('\n');
    pricing.replaceChildren(tag('strong',scope.estimate===null?'Request a quote':aud(scope.estimate)+' AUD indicative estimate'));
    if (scope.estimate!==null) {
      const breakdown = estimate(settings.pricing,{type:scope.projectType,style:scope.style,pages:scope.pageCount,features:scope.features,service:scope.service});
      pricing.append(tag('p',breakdown.rows.map(([label,amount])=>label+' · '+aud(amount)).join('\n'),'configure-breakdown'));
    }
    pricing.append(tag('p',scope.estimate===null?'Pavan can price the scope after reviewing your brief.':'The final quote follows a scope review.'));
  }
  addEventListener('studio:portfolio',event=>{catalogue=cleanPortfolio(event.detail?.projects);render();});
  addEventListener('studio:sales-settings',event=>{
    settings=event.detail || {};
    for (const key of ['industry','type','style']) {
      for (const option of controls[key].options) {
        if (option.value) option.textContent=settings.labels?.[key]?.[option.value] || option.value;
      }
    }
    for (const field of featureInputs) field.nextElementSibling.textContent=settings.labels?.feature?.[field.value] || field.value;
    renderFaqs();render();
  });
  function renderFaqs(){
    faq.replaceChildren(tag('h2','Before you start'));
    for (const [index,[question,answer]] of faqs.entries()) {
      const entry = settings.faqs?.[index];
      const item=tag('details');
      item.append(tag('summary',entry?.question||question),tag('p',entry?.answer||answer));faq.append(item);
    }
  }
  renderFaqs();
  get('cfgRequirements').addEventListener('input',()=>{if (get('cfgRequirements').closest('[hidden]')) go(6,false);});
  go(0,false);
  return {state,project,lines,chooseStudy(name){
    const match = catalogue.find(item=>item.name===name && item.enabled!==false);
    if (!match) return;
    const industry = Object.keys(industries).find(key=>(settings.recommendations?.[key]??industries[key][0])===match.id);
    if (industry && !state.industry) {state.industry=industry;controls.industry.value=industry;}
    if (!state.style) {
      state.style=styles[{Minimal:0,Modern:0,Luxury:1,Bold:2,Creative:2,Futuristic:4}[match.style] ?? 0];
      controls.style.value=state.style;
    }
  },chooseType(type){
    if (types.includes(type) && !state.type) {state.type=type;controls.type.value=type;render();}
  },refresh(study=''){inspiration=study;render();},reset(){
    inspiration = '';
    previewPage = 'Home';
    viewport = 'desktop';
    Object.assign(state,defaults);
    for (const [key,field] of Object.entries(controls)) field.value=state[key];
    featureInputs.forEach(field=>field.checked=false);
    go(0,false);
  }};
}
