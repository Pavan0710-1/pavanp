const launch = document.querySelector('#ai-launch');
const dialog = document.querySelector('#project-ai');

if (!new URLSearchParams(location.search).has('studio-preview') && typeof dialog?.showModal === 'function') {
  mountGuide();
}

function mountGuide() {
  const form = dialog.querySelector('#ai-form');
  const input = dialog.querySelector('#ai-question');
  const send = dialog.querySelector('#ai-send');
  const reset = dialog.querySelector('#ai-reset');
  const status = dialog.querySelector('#ai-status');
  const log = dialog.querySelector('#ai-log');
  const scroll = dialog.querySelector('.ai-scroll');
  const prompts = [...dialog.querySelectorAll('[data-ai-question]')];
  const context = {business:'', goal:''};
  let guide, state, lastHandoff;
  let replying = false;

  const includes = (text, words) => words.some(word => text.includes(word));

  function remember(text) {
    const business = text.match(/(?:i (?:run|own|have)|my) (?:an? )?([a-z -]{3,35}?)(?: business| company| studio| shop| service|$)/i);
    if (business) context.business = business[1].trim();
    if (includes(text,['quote','lead','enquir','customer','client'])) context.goal = 'generate enquiries';
    if (includes(text,['booking','appointment','reserve'])) context.goal = 'take bookings';
    if (includes(text,['portfolio','showcase','work'])) context.goal = 'showcase work';
    if (includes(text,['sell','shop','ecommerce','e-commerce','product'])) context.goal = 'sell online';
  }

  function answer(question) {
    const text = question.toLowerCase();
    remember(text);
    const business = context.business ? ` for your ${context.business}` : '';

    if (includes(text,['hello','hey','hi ','hi!']) || text === 'hi') {
      return 'Hi. I can help you choose pages, features, or the right next step for a PAVANP website. What kind of business do you run, and what should the website help people do?';
    }
    if (includes(text,['page','sitemap','site map'])) {
      const extra = context.goal === 'take bookings' ? 'Add a booking or appointment page with clear availability and confirmation.' :
        context.goal === 'showcase work' ? 'Add a project gallery with individual case-study pages.' :
        context.goal === 'sell online' ? 'Add product, cart, delivery, returns, and checkout pages.' :
        'Add a focused enquiry page with a short qualification form.';
      return `A strong starting structure${business} is Home, Services, About, Work or Results, FAQs, and Contact. ${extra} The exact structure should follow the main action you want visitors to take.`;
    }
    if (includes(text,['price','pricing','cost','budget','how much','quote'])) {
      return 'PAVANP does not publish a fixed price because scope, content, integrations, and animation can change the work substantially. Use the Project planner to record your pages, features, budget range, and requirements, then submit it for a tailored quote. No price shown by this guide is binding.';
    }
    if (includes(text,['how long','timeline','launch','weeks','deadline'])) {
      return 'Timing depends on the number of pages, how ready your content is, and whether the site needs custom animation, 3D, booking, or commerce features. The process covers discovery, structure, design, build, optimisation, launch, and care. Share your target date in the enquiry so Pavan can confirm what is realistic.';
    }
    if (includes(text,['seo','google','search','ranking','rank'])) {
      return 'PAVANP can build technical SEO into the site through semantic structure, page titles and descriptions, fast loading, mobile layouts, accessible content, and clear internal links. Search results also depend on useful content, competition, location, and ongoing work, so rankings cannot be guaranteed.';
    }
    if (includes(text,['booking','appointment','calendar','reserve'])) {
      return `A booking journey${business} should explain the service first, then ask only for the details needed to choose a time. Useful features include service selection, availability, confirmation, reminders, and a fallback enquiry route. Mention the calendar or booking system you already use in the project brief.`;
    }
    if (includes(text,['shop','ecommerce','e-commerce','sell','product','payment'])) {
      return 'An online shop usually needs product categories, product pages, cart, checkout, payment, delivery or collection rules, order emails, returns information, and stock management. Include the number of products and your preferred payment or inventory system in the planner so the integration can be scoped properly.';
    }
    if (includes(text,['portfolio','gallery','case study','showcase','project'])) {
      return `A portfolio${business} should lead with a small set of strong projects, then explain the challenge, approach, result, and relevant services for each one. PAVANP can add immersive transitions, motion, or interactive previews where they help visitors understand the work.`;
    }
    if (includes(text,['3d','animation','motion','interactive','game','webgl'])) {
      return 'PAVANP builds interactive motion, 3D scenes, WebGL effects, games, and experimental tools. These work best as a focused part of the story, with reduced-motion support and a lighter mobile experience. Share the feeling or customer action you want before choosing the effect.';
    }
    if (includes(text,['accessible','accessibility','wcag','disability'])) {
      return 'Accessibility should be part of the structure and build from the beginning. That includes keyboard navigation, clear focus states, readable contrast, semantic headings, useful alternative text, reduced-motion support, and forms with proper labels and feedback.';
    }
    if (includes(text,['process','start','next step','work with','hire','contact'])) {
      return 'Start with the Project planner if you want to organise pages and features, or open Contact if you already have a clear brief. You can request a quote or a discovery call. Pavan confirms the scope, timing, price, and any call directly.';
    }
    if (includes(text,['hosting','domain','maintenance','care','update'])) {
      return 'Hosting, domains, handover, and ongoing care should be agreed during scoping because the right setup depends on the site. Mention what you already own and who currently manages it. PAVANP can then recommend an arrangement without locking the project into an unnecessary service.';
    }
    if (includes(text,['service','offer','what can','what do'])) {
      return 'PAVANP designs and develops custom responsive websites, technical SEO foundations, accessibility, performance, motion, interactive 3D, games, and web tools. Explore Services for the full offer, Work for design studies, or tell me what your business needs the site to achieve.';
    }
    if (includes(text,['testimonial','result','statistics'])) {
      return 'PAVANP does not use invented testimonials or unapproved customer statistics. The Work area demonstrates design and technical capability through clearly labelled concepts and interactive studies. Ask Pavan directly if you need specific commercial references.';
    }
    if (includes(text,['ai','are you','human','bot'])) {
      return 'I am PAVANP’s instant project guide. I use a structured knowledge base about the studio rather than a generative AI service. I can help with common planning questions, while Pavan personally confirms advice, scope, pricing, and availability.';
    }
    return `I couldn’t find a specific answer in the published guide${business}. Try asking “Which pages do I need?” or tell me the main result you want from the website. Pavan will confirm any project-specific recommendation.`;
  }

  function message(role, content) {
    dialog.classList.add('has-conversation');
    const row = document.createElement('li');
    row.className = 'ai-message';
    row.dataset.role = role;
    const label = document.createElement('b');
    label.textContent = role === 'user' ? 'You' : 'PAVANP Guide';
    const body = document.createElement('p');
    body.textContent = content;
    row.append(label, body);
    log.append(row);
    scroll.scrollTop = scroll.scrollHeight;
    return row;
  }

  function setBusy(busy) {
    replying = busy;
    send.disabled = busy;
    input.readOnly = busy;
    reset.disabled = busy;
    prompts.forEach(button => { button.disabled = busy; });
  }

  let labFocus='';
  document.querySelector('[data-p=lab]')?.addEventListener('focusin',event=>{
    const region=event.target.closest('.tool,.wave-instrument');
    if(region)for(const [key,selector] of Object.entries({contrast:'#cFg',palette:'#pM',type:'#tB',snippet:'#sT',synth:'#yW',wave:'.wave-controls'})){
      if(region.querySelector(selector))labFocus=key;
    }
  });
  const closeForOverlay=new MutationObserver(()=>{
    const stage=document.querySelector('#callStage');
    if(stage)closeForOverlay.observe(stage,{attributes:true,attributeFilter:['class']});
    if(dialog.open&&document.querySelector('body.playing,body.playing2,body.menu-open,#callStage.on,#cmd.open'))dialog.close();
  });
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();dialog.close()}});
  launch.hidden = false;
  launch.onclick = () => {
    if(matchMedia('(min-width:801px)').matches)dialog.show();else dialog.showModal();
    const route=location.hash.slice(2);
    const sample=route.startsWith('work/')?'Could you build something like this for my business?':route==='services'?'Which one do I need?':route==='lab'?'Can I play this on my phone?':'I run a landscaping business and want more enquiries.';
    prompts[0].dataset.aiQuestion=sample; prompts[0].textContent=sample;
    closeForOverlay.observe(document.body,{attributes:true,attributeFilter:['class'],childList:true});
    for(const el of document.querySelectorAll('#cmd,#callStage'))closeForOverlay.observe(el,{attributes:true,attributeFilter:['class']});
    input.focus();
  };
  dialog.querySelector('#ai-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    closeForOverlay.disconnect();
    if (launch.getClientRects().length) launch.focus();
  });
  dialog.querySelectorAll('a').forEach(link => link.addEventListener('click', () => dialog.close()));

  prompts.forEach(button => {
    button.onclick = () => {
      input.value = button.dataset.aiQuestion;
      form.requestSubmit();
    };
  });

  reset.onclick = () => {
    Object.assign(context, {business:'', goal:''});
    state=guide?.newContext();
    lastHandoff=undefined;
    log.replaceChildren();
    dialog.classList.remove('has-conversation');
    status.textContent = 'Conversation cleared.';
    input.value = '';
    input.focus();
  };

  form.onsubmit = event => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question || replying) return;
    setBusy(true);
    input.value = '';
    message('user', question);
    status.textContent = 'Finding the most relevant guidance…';
    respond().finally(()=>{setBusy(false);if(dialog.open)input.focus()});
    async function respond(){
      try{
        guide ||= await import('./navigation.js?v=ask-context-1');
        state ||= guide.newContext();
        state.labFocus=labFocus;
        const response=guide.guideReply(question,state);
        const row=message('assistant',response?.body || answer(question));
        const actions=response?.actions || [{label:'Contact Pavan',href:'#/contact'}];
        for(const item of actions){
          const control=document.createElement(item.href?'a':'button');
          control.textContent=item.label;
          if(item.href){control.href=item.href;control.onclick=()=>dialog.close()}
          else {
            control.type='button';
            control.onclick=()=>{
              if(item.operation==='review')return reviewBrief();
              dialog.close();
              if(item.operation==='game')document.querySelector('[data-p=games] [data-play="'+item.id+'"]')?.click();
              if(item.operation==='tool'){location.hash='/lab';setTimeout(()=>{const el=guide.toolControl(item.id);el?.focus();el?.scrollIntoView({block:'center'})},100)}
            };
          }
          row.append(control);
        }
        scroll.scrollTop=scroll.scrollHeight;
        status.textContent='Guidance ready.';
      }catch{message('assistant',answer(question));status.textContent='Basic guide available.'}
    }
  };
  function reviewBrief(){
    dialog.querySelector('.ai-review')?.remove();
    const box=document.createElement('section');box.className='ai-review';
    const label=document.createElement('label');label.textContent='Edit your project brief';
    const area=document.createElement('textarea');area.value=guide.draft(state);area.maxLength=1200;
    label.append(area);const button=document.createElement('button');button.type='button';button.textContent='Add to planner';
    box.append(label,button);log.lastElementChild.append(box);area.focus();area.scrollIntoView({block:'nearest'});
    button.onclick=()=>{
      const value=area.value.trim();if(!value){area.focus();return}
      const field=document.querySelector('#cfgRequirements');
      const parts=field.value.split('\n\n');
      const previous=lastHandoff ? parts.indexOf(lastHandoff.text) : -1;
      if(previous>=0)parts.splice(previous,1,value);
      else if(!parts.includes(value))parts.push(value);
      const notes=parts.filter(Boolean).join('\n\n');
      if(notes.length>field.maxLength){status.textContent='Shorten the brief to fit alongside your existing requirements.';return}
      const goal=document.querySelector('#cfgGoal');
      const reviewedGoal=value.match(/^Goal — (.+)$/m)?.[1];
      if([...goal.options].some(option=>option.value===reviewedGoal) && (!goal.value || previous>=0 && goal.value===lastHandoff.goal)){
        goal.value=reviewedGoal;
        goal.dispatchEvent(new Event('change',{bubbles:true}));
      }
      lastHandoff={text:value,goal:goal.value===reviewedGoal?reviewedGoal:undefined};
      field.value=notes;field.dispatchEvent(new Event('input',{bubbles:true}));
      dialog.close();location.hash='/plan';setTimeout(()=>field.focus(),100);
    };
  }
}
