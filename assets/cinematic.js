const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const fine = matchMedia('(pointer: fine) and (hover: hover)');
const motion = () => !reduced.matches && !root.classList.contains('pp-rm') && root.dataset.studioMotion !== 'off';
const hero = document.querySelector('.hero-frame');

if (hero) {
  let pointerFrame = 0;
  hero.addEventListener('pointermove', event => {
    if (!fine.matches || !motion() || pointerFrame) return;
    const { clientX, clientY } = event;
    pointerFrame = requestAnimationFrame(() => {
      pointerFrame = 0;
      const bounds = hero.getBoundingClientRect();
      hero.style.setProperty('--light-x', 100 * (clientX - bounds.left) / bounds.width + '%');
      hero.style.setProperty('--light-y', 100 * (clientY - bounds.top) / bounds.height + '%');
    });
  }, { passive:true });
  hero.addEventListener('pointerleave', () => {
    cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    hero.style.removeProperty('--light-x');
    hero.style.removeProperty('--light-y');
  });
}

const index = document.querySelector('.studio-index');
if (index) {
  const scenes = index.querySelector('.index-scenes');
  for (const button of index.querySelectorAll('[data-index-step]')) {
    button.onclick = () => {
      const scene = scenes.firstElementChild;
      const stride = scene.getBoundingClientRect().width + parseFloat(getComputedStyle(scenes).columnGap);
      scenes.scrollBy({ left:Number(button.dataset.indexStep) * stride, behavior:motion() ? 'smooth' : 'instant' });
    };
  }
  let studyChoice = '';
  index.addEventListener('click', event => {
    const link = event.target.closest('[data-feature-study]');
    if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) studyChoice = link.dataset.featureStudy;
  });
  window.addEventListener('studio:route', () => {
    if (document.body.dataset.rk !== 'work' || !studyChoice) return;
    document.querySelector('.project-desk [data-study-choice="' + studyChoice + '"]')?.click();
    studyChoice = '';
  });
}

const services = document.querySelector('.page[data-p=services]');
if (services) {
  const demo = document.createElement('section');
  demo.className = 'cinema-demo';
  demo.id = 'service-demo';
  demo.innerHTML = `<div><p class="cinema-label">Interactive demonstration</p><h2>One brief.<br>Three directions.</h2>
    <p>See what changes when the same enquiry journey is designed for a trades business, a landscape studio or a creative practice.</p>
    <div class="cinema-demo-controls" aria-label="Business type" role="group">
      <button type="button" data-concept="aqua" aria-pressed="true">Trades</button><button type="button" data-concept="verdant" aria-pressed="false">Landscape</button><button type="button" data-concept="vyra" aria-pressed="false">Creative</button>
    </div>
    <div class="cinema-demo-controls" aria-label="Device" role="group">
      <button type="button" data-demo-device="desktop" aria-pressed="true">Desktop</button><button type="button" data-demo-device="phone" aria-pressed="false">Phone</button>
    </div><a href="#/contact" data-demo-quote>Request a website like this ↗</a>
    </div><div class="cinema-demo-screen"><article class="cinema-demo-preview" data-concept="aqua" data-device="desktop">
    <header><b></b></header><section><h3></h3><p></p><button type="button" data-demo-action></button><p role="status" data-demo-response></p></section></article></div>`;
  services.append(demo);
  const jump = document.createElement('a');
  jump.className = 'cta';
  jump.href = '#service-demo';
  jump.textContent = 'Try the website demonstration ↓';
  services.querySelector('.ph').append(jump);
  const concepts = {
    aqua:['AquaFlow Plumbing','Get it flowing again.','Local plumbing services with a clear path to an urgent enquiry.','Request a call back','Visitors can send their number and a short description of the job.'],
    verdant:['Verdant Landscaping','Make room to grow.','An editorial home for outdoor spaces, landscape projects and garden design.','Discuss a garden','Visitors can share the site, scope and photos before the first conversation.'],
    vyra:['VYRA Studio','Build a bolder identity.','A creative portfolio with a focused, project-led enquiry journey.','Start a project','Visitors can describe their brand, audience and launch date in a short brief.']
  };
  const preview = demo.querySelector('.cinema-demo-preview');
  const reply = preview.querySelector('[data-demo-response]');
  let concept = 'aqua';
  let quote = '';
  let reveal;
  function update() {
    const [brand, title, copy, action] = concepts[concept];
    preview.dataset.concept = concept;
    preview.querySelector('header b').textContent = brand;
    preview.querySelector('h3').textContent = title;
    preview.querySelector('section > p').textContent = copy;
    preview.querySelector('[data-demo-action]').textContent = action;
    reply.textContent = '';
    if (motion()) {
      reveal?.cancel();
      reveal = preview.querySelector('section').animate(
        [{ clipPath:'inset(0 0 30% 0)', transform:'translateY(12px)' }, { clipPath:'inset(0)', transform:'none' }],
        { duration:470, easing:'cubic-bezier(.16,1,.3,1)' }
      );
    }
  }
  demo.addEventListener('click', event => {
    const style = event.target.closest('button[data-concept]');
    const device = event.target.closest('[data-demo-device]');
    if (style) {
      concept = style.dataset.concept;
      demo.querySelectorAll('button[data-concept]').forEach(button => button.setAttribute('aria-pressed', String(button === style)));
      update();
    } else if (device) {
      preview.dataset.device = device.dataset.demoDevice;
      demo.querySelectorAll('[data-demo-device]').forEach(button => button.setAttribute('aria-pressed', String(button === device)));
    } else if (event.target.closest('[data-demo-action]')) {
      reply.textContent = concepts[concept][4];
    } else if (event.target.closest('[data-demo-quote]') && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      quote = concepts[concept][0];
    }
  });
  window.addEventListener('studio:route', () => {
    if (document.body.dataset.rk !== 'contact' || !quote) return;
    const message = document.getElementById('f-msg');
    if (message && !message.value.trim()) message.value = 'I’m interested in a website inspired by the ' + quote + ' demonstration. ';
    quote = '';
  });
  update();
}

for (const [link,target] of [
  [document.querySelector('.hero-scroll'),index],
  [document.querySelector('a[href="#service-demo"]'),document.getElementById('service-demo')]
]) {
  if (!link || !target) continue;
  target.tabIndex = -1;
  link.addEventListener('click', event => {
    event.preventDefault();
    target.focus({ preventScroll:true });
    target.scrollIntoView({ behavior:motion() ? 'smooth' : 'instant' });
  });
}
