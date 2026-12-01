import {cleanPortfolio,portfolioDefaults} from './portfolio-data.js';
import {signedMedia} from './studio/model.js';
let portfolio=portfolioDefaults;
export const studies = {};
function setPortfolio(value){portfolio=cleanPortfolio(value).filter(project=>project.enabled!==false);for(const key of Object.keys(studies))delete studies[key];for(const project of portfolio)studies[project.id]={name:project.name,tone:project.tone,demo:project.domain}}
setPortfolio(portfolioDefaults);
export const goals = ['Get more quotes','Take bookings','Showcase my work'];
const choices = goals.map((goal,i)=>`<button type="button" data-goal="${i}" aria-pressed="${i===0}">${goal}</button>`).join('');
const studio = document.querySelector('.composer-demo');
studio.innerHTML = `<fieldset class="goal-switch"><legend class="sr">What should your website do?</legend>${choices}</fieldset>
  <div class="sample-frame"><div class="sample-bar">Interactive demo</div><div class="sample-body"></div></div>
  <div class="sample-links"><a data-build-goal href="#/plan">Use this goal in my brief <span aria-hidden="true">→</span></a><a data-open-study href="#/work/aquaflow">Read the design study <span aria-hidden="true">↗</span></a></div>`;
const sample = studio.querySelector('.sample-body');
function compose(index){
  const booking=index===1, gallery=index===2;
  studio.dataset.mode=['quote','booking','gallery'][index];
  studio.querySelectorAll('[data-goal]').forEach((btn,i)=>btn.setAttribute('aria-pressed',String(index===i)));
  studio.querySelector('[data-build-goal]').dataset.buildGoal=goals[index];
  const slug=gallery?'verdant':'aquaflow';
  studio.querySelector('[data-open-study]').href='#/work/'+slug;
  studio.querySelector('[data-open-study]').dataset.buildGoal=goals[index];
  sample.innerHTML=gallery
    ? '<strong>Selected work.</strong><figure><img src="/assets/studies/landscaping-desktop.webp" alt="VERDANT landscape website homepage"><figcaption>VERDANT Landscaping</figcaption></figure><button type="button" data-next>Next project →</button>'
    : booking
    ? '<small>AQUAFLOW / SAMPLE APPOINTMENT</small><strong>Book a visit.</strong><label>Choose a service<select><option>Drain inspection</option><option>Hot water service</option></select></label><fieldset><legend>Example times</legend><button type="button" data-time>9:00 am</button><button type="button" data-time>2:30 pm</button></fieldset><output>Choose a time to preview your booking.</output>'
    : '<small>AquaFlow Plumbing</small><strong>Plumbing help,<br>when you need it.</strong><label>What needs attention?<select><option>Blocked drain</option><option>Hot water</option><option>Leak detection</option></select></label><button type="button" data-quote>Request a quote →</button><output></output>';
  if(gallery)showGallery(portfolio.find(project=>project.id==='verdant')||portfolio[0]);
}
function showGallery(project){
  const image=sample.querySelector('img'),caption=sample.querySelector('figcaption'),link=studio.querySelector('[data-open-study]');if(!image||!caption||!link)return;
  if(!project){image.removeAttribute('src');image.alt='';caption.textContent='No published demonstrations';link.href='#/work';return}
  image.alt=project.name+' website preview';caption.textContent=project.name;link.href='#/work/'+project.id;
  if(!project.desktopMedia)image.removeAttribute('src');
  else if(project.desktopMedia.startsWith('/')||/^https:\/\//.test(project.desktopMedia))image.src=project.desktopMedia;
  else signedMedia(project.desktopMedia).then(url=>image.src=url).catch(()=>image.removeAttribute('src'));
}
studio.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.hasAttribute('data-goal'))return compose(Number(button.dataset.goal));
  if(button.hasAttribute('data-next')){
    const image=sample.querySelector('img');
    const current=portfolio.findIndex(project=>project.desktopMedia&&image.src.includes(project.desktopMedia.split('/').pop()));
    showGallery(portfolio[(current+1)%portfolio.length]);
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
addEventListener('studio:portfolio',event=>{setPortfolio(event.detail?.projects);if(studio.dataset.mode==='gallery')showGallery(portfolio[0])});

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
