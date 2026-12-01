const studies = {
  aquaflow: {name:'AquaFlow Plumbing', tone:'aqua'},
  verdant: {name:'VERDANT Landscaping', tone:'verdant', demo:'https://pavan0710-1.github.io/outdoorlandscape/'},
  vyra: {name:'VYRA', tone:'vyra', demo:'https://pavan0710-1.github.io/VYRA/'}
};
export const goals = ['Get more quotes','Take bookings','Showcase my work'];
const choices = goals.map((goal,i)=>`<button type="button" data-goal="${i}" aria-pressed="${i===0}">${goal}</button>`).join('');
const studio = document.getElementById('composer');
studio.innerHTML = `<fieldset class="goal-switch"><legend>What should your website do?</legend>${choices}</fieldset>
  <div class="sample-frame"><div class="sample-bar"><span>PAVANP / DESIGN DEMO</span><span aria-hidden="true">● ● ●</span></div><div class="sample-body"></div></div>
  <div class="sample-links"><a data-build-goal href="#/plan">Use this goal in my brief →</a><a data-open-study href="#/work/aquaflow">Inspect the study ↗</a></div>`;
const sample = studio.querySelector('.sample-body');
let selected=0;
function compose(index){
  selected=index;
  const booking=index===1, gallery=index===2;
  studio.dataset.mode=['quote','booking','gallery'][index];
  studio.querySelectorAll('[data-goal]').forEach((btn,i)=>btn.setAttribute('aria-pressed',String(index===i)));
  studio.querySelector('[data-build-goal]').dataset.buildGoal=goals[index];
  const slug=gallery?'verdant':'aquaflow';
  studio.querySelector('[data-open-study]').href='#/work/'+slug;
  studio.querySelector('[data-open-study]').dataset.buildGoal=goals[index];
  sample.innerHTML=gallery
    ? '<strong>Selected work.</strong><figure><img src="/assets/studies/verdant-desktop.webp" alt="VERDANT website with a layered landscape illustration"><figcaption>VERDANT Landscaping</figcaption></figure><button type="button" data-next>Next project →</button>'
    : booking
    ? '<small>AQUAFLOW / SAMPLE APPOINTMENT</small><strong>Book a visit.</strong><label>Choose a service<select><option>Drain inspection</option><option>Hot water service</option></select></label><fieldset><legend>Example times</legend><button type="button" data-time>9:00 am</button><button type="button" data-time>2:30 pm</button></fieldset><output>Choose a time to preview your booking.</output>'
    : '<small>AQUAFLOW / PLUMBING STUDY</small><strong>Water, handled<br>with <i>precision.</i></strong><div class="pipe-art" aria-hidden="true"></div><label>What needs attention?<select><option>Blocked drain</option><option>Hot water</option><option>Leak detection</option></select></label><button type="button" data-quote>Request a quote →</button><output></output>';
}
studio.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.hasAttribute('data-goal'))return compose(Number(button.dataset.goal));
  if(button.hasAttribute('data-next')){
    const image=sample.querySelector('img');
    const slug=image.src.includes('verdant')?'vyra':'verdant';
    image.src='/assets/studies/'+slug+'-desktop.webp';
    image.alt=studies[slug].name+' website preview';
    sample.querySelector('figcaption').textContent=studies[slug].name;
    studio.querySelector('[data-open-study]').href='#/work/'+slug;
  }else if(button.hasAttribute('data-quote')){
    button.hidden=true;
    const path=document.createElement('div');
    path.className='callback-path';
    path.innerHTML='<label>Preferred callback<select><option>Morning</option><option>Afternoon</option></select></label><button type="button" data-review>Review request →</button>';
    button.after(path);path.querySelector('select').focus();
  }else if(button.hasAttribute('data-review')){
    sample.querySelector('output').textContent='Demo request · '+sample.querySelector('select').value+' · '+sample.querySelector('.callback-path select').value+' callback.';
  }else if(button.hasAttribute('data-time')){
    sample.querySelector('output').textContent='Demo selection · '+sample.querySelector('select').value+' at '+button.textContent+'. No booking placed.';
  }
});
sample.addEventListener('change',()=>{sample.querySelector('output').textContent=''});
compose(0);

const paths=document.createElement('div');
paths.className='service-starts';
for(const [name,who,scope,example,id] of [
  ['New website','For a first launch','Page structure, responsive design and an enquiry form.','AquaFlow','aquaflow'],
  ['Website redesign','For an existing site','Content audit, redirect mapping and a revised visitor journey.','VERDANT','verdant'],
  ['Ongoing website care','For a site already in use','Agreed content updates and periodic technical checks.','VYRA product pages','vyra']
]){
  const row=document.createElement('article');
  row.innerHTML=`<small>${who}</small><h3>${name}</h3><p>${scope}</p><a href="#/work/${id}">Inspect ${example} ↗</a><a href="#/plan" data-service-path="${name}">Build a brief · Custom quote →</a>`;
  paths.append(row);
}
document.querySelector('[data-p=services] .ph').append(paths);
const notebook=document.createElement('div');
notebook.className='studio-note';
notebook.innerHTML='<p>I start with the action someone came to take. For a plumbing site, that means finding the right service. For a landscape portfolio, it means seeing the work before making an enquiry.</p><a href="#/work/aquaflow">Read my plumbing study ↗</a> <a href="#/work/verdant">See the landscape study ↗</a>';
document.querySelector('[data-p=about] .ph').append(notebook);
const labNav=document.createElement('nav');
labNav.className='lab-doors';
labNav.setAttribute('aria-label','Workshop entrances');
labNav.innerHTML='<button type="button" data-target=".wave-controls input">Shape a wave ↓</button><button type="button" data-target="#sT">Try a tool ↓</button><a href="#/games">Play a game →</a>';
document.querySelector('[data-p=lab] .lede').after(labNav);
labNav.onclick=event=>{const target=event.target.dataset.target;if(target)document.querySelector(target)?.focus()};

export function installStudies(){
  const work=document.querySelector('.page[data-p=work]');
  const cases=[...work.querySelectorAll('.sales-case')];
  const detail=document.createElement('section');
  detail.className='study-sheet';
  work.append(detail);
  const ids=Object.keys(studies);
  for(const [i,id] of ids.entries()){
    const href='#/work/'+id;
    document.querySelector('.index-'+studies[id].tone).href=href;
    const gallery=work.querySelector('.show-visual.'+studies[id].tone).closest('article');
    gallery.dataset.studyId=id;
    const link=document.createElement('a');
    link.href=href;link.className='show-link';link.textContent='Inspect the study ↗';
    gallery.querySelector('[data-style]').replaceWith(link);
    cases[i].querySelector('[data-case-preview]').replaceWith(link.cloneNode(true));
  }
  const desk=work.querySelector('.desk-cover');
  const deskLink=document.createElement('a');
  deskLink.textContent='Read the study ↗';deskLink.href='#/work/aquaflow';
  work.querySelector('.desk-caption').append(deskLink);
  new MutationObserver(()=>{deskLink.href='#/work/'+(desk.dataset.study==='aqua'?'aquaflow':desk.dataset.study)}).observe(desk,{attributes:true,attributeFilter:['data-study']});
  function render(){
    const id=location.hash.split('/')[2],study=studies[id];
    const active=location.hash.startsWith('#/work/')&&ids.includes(id);
    work.classList.toggle('reading-study',active);
    detail.hidden=!active;
    if(!active)return;
    const source=cases[ids.indexOf(id)];
    detail.dataset.study=id;
    detail.innerHTML=`<a href="#/work">← All work</a><small>Website concept</small><h2 tabindex="-1"></h2><p class="need"></p><div class="study-layout"><div class="study-board">
      <div class="study-devices" role="group" aria-label="Preview size"><button aria-pressed="true" data-size="desktop">Desktop</button><button aria-pressed="false" data-size="phone">Phone</button></div><div class="study-screen"></div></div>
      <aside><h3>Design decision</h3><p class="decision"></p><a data-build-study="${id}" href="#/plan">Build my brief from this →</a></aside></div>`;
    detail.querySelector('h2').textContent=source.querySelector('summary b').textContent;
    detail.querySelector('.need').textContent=source.querySelector('.case-challenge').textContent;
    detail.querySelector('.decision').textContent=source.querySelector('.case-design').textContent;
    const screen=detail.querySelector('.study-screen');
    if(study.demo){
      screen.innerHTML=`<img src="/assets/studies/${id}-desktop.webp" alt="${study.name} desktop screenshot">`;
    }else{
      screen.innerHTML='<div class="aqua-sheet"><small>Reconstructed design study</small><strong>Water, handled with <i>quiet precision.</i></strong><p>Blocked drains · Hot water · Leak detection</p><span>Request a callback →</span></div>';
    }
    const override=work.querySelector('[data-study-id="'+id+'"] .studio-demo-link');
    if(override || study.demo){
      const launch=document.createElement('a');
      launch.href=override?.href || study.demo;launch.textContent='Open working demo ↗';screen.append(launch);
    }
    const original=source.querySelector('[data-case]');
    const cta=detail.querySelector('[data-build-study]');
    if(original.href!==new URL('#/plan',location.href).href)cta.href=original.href;
    if(original.textContent!=='Start with this design ↗')cta.textContent=original.textContent;
    scrollTo(0,0);
    requestAnimationFrame(()=>detail.querySelector('h2')?.focus({preventScroll:true}));
  }
  detail.addEventListener('click',event=>{
    const device=event.target.closest('[data-size]');
    if(!device)return;
    detail.querySelectorAll('[data-size]').forEach(b=>b.setAttribute('aria-pressed',String(b===device)));
    detail.querySelector('.study-screen').dataset.size=device.dataset.size;
    const img=detail.querySelector('img');
    if(img){img.src='/assets/studies/'+detail.dataset.study+'-'+device.dataset.size+'.webp';img.alt=studies[detail.dataset.study].name+' '+device.dataset.size+' screenshot'}
  });
  addEventListener('hashchange',render);addEventListener('studio:route',render);addEventListener('studio:site',render);render();
}
