// Transform a bank of flat ribbons into a wave. Only redraw when an input changes.
const lab=document.querySelector('[data-p="lab"] .ph');
const instrument=document.createElement('div');
instrument.className='wave-instrument';
instrument.innerHTML='<div class="wave-stage" aria-hidden="true"></div><div class="wave-controls"><label>Twist <input type="range" min="-150" max="150" value="68"></label><label>Depth <input type="range" min="5" max="90" value="42"></label></div>';
const stage=instrument.querySelector('.wave-stage');
for(let i=0;i<32;i++){
  const ribbon=document.createElement('i');
  ribbon.style.setProperty('--position',i/31);
  stage.append(ribbon);
}
const [twist,depth]=instrument.querySelectorAll('input');
function tune(){
  stage.style.setProperty('--twist',twist.value+'deg');
  stage.style.setProperty('--depth',depth.value+'px');
}
instrument.addEventListener('input',tune);tune();lab.append(instrument);
const shelf=document.createElement('nav');
shelf.className='lab-index';shelf.setAttribute('aria-label','Jump to a tool');
for(const tool of document.querySelectorAll('.lab-grid .tool')){
  const heading=tool.querySelector('h3');
  if(!heading)continue;
  const button=document.createElement('button');
  button.textContent=heading.textContent;
  button.onclick=()=>{heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'center',behavior:'instant'})};
  shelf.append(button);
}
lab.append(shelf);
// Page-specific reveal for the live brief when its design inputs change.
const planner=document.querySelector('.page[data-p="plan"]');
let previewMotion;
planner.addEventListener('change',event=>{
  if(!event.target.matches('select')||document.documentElement.classList.contains('pp-rm'))return;
  const preview=planner.querySelector('.cfg-preview');
  if(!preview)return;
  previewMotion?.cancel();
  previewMotion=preview.animate([{clipPath:'inset(0 0 18% 0)',transform:'translateY(4px)'},{clipPath:'inset(0)',transform:'none'}],{duration:380,easing:'cubic-bezier(.16,1,.3,1)'});
});

const hero=document.querySelector('#hero .stick');
const orbit=hero.querySelector('.orbital');
const finePointer=matchMedia('(hover: hover) and (pointer: fine)');
let orbitFrame=0;
hero.addEventListener('pointermove',event=>{
  if(!finePointer.matches || document.documentElement.classList.contains('pp-rm') || orbitFrame)return;
  orbitFrame=requestAnimationFrame(()=>{
    orbitFrame=0;
    const bounds=hero.getBoundingClientRect();
    const tilt=18*((event.clientY-bounds.top)/bounds.height-.5);
    const turn=24*((event.clientX-bounds.left)/bounds.width-.5);
    orbit.style.setProperty('--tilt',tilt.toFixed(1)+'deg');
    orbit.style.setProperty('--turn',turn.toFixed(1)+'deg');
  });
});
hero.addEventListener('pointerleave',()=>{
  cancelAnimationFrame(orbitFrame);orbitFrame=0;
  orbit.style.removeProperty('--tilt');orbit.style.removeProperty('--turn');
});

// The chapter rail doubles as a table of contents for the seven-stage process.
const processPage=document.querySelector('.page[data-p="process"]');
const chapters=[...processPage.querySelectorAll('.step')];
const rail=document.createElement('nav');
rail.className='chapter-rail';
rail.setAttribute('aria-label','Design process stages');
const links=chapters.map(chapter=>{
  const heading=chapter.querySelector('h2');
  const button=document.createElement('button');
  button.textContent=chapter.querySelector('.lab')?.textContent || heading.textContent;
  button.onclick=()=>{
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
    chapter.scrollIntoView({behavior:document.documentElement.classList.contains('pp-rm')?'instant':'smooth',block:'start'});
  };
  rail.append(button);return button;
});
processPage.querySelector('.ph').after(rail);
const observer=new IntersectionObserver(entries=>{
  for(const entry of entries){
    if(!entry.isIntersecting)continue;
    for(const [index,button] of links.entries()){
      if(chapters[index]===entry.target)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
  }
},{rootMargin:'-30% 0px -40%'});
chapters.forEach(chapter=>observer.observe(chapter));
