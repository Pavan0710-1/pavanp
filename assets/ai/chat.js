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
    return `I can help with pages, features, SEO, accessibility, bookings, online shops, animation, timelines, and the PAVANP process${business}. Try asking “Which pages do I need?” or tell me the main result you want from the website. Pavan will confirm any project-specific recommendation.`;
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
  }

  function setBusy(busy) {
    replying = busy;
    send.disabled = busy;
    input.readOnly = busy;
    reset.disabled = busy;
    prompts.forEach(button => { button.disabled = busy; });
  }

  launch.hidden = false;
  launch.onclick = () => {
    dialog.showModal();
    input.focus();
  };
  dialog.querySelector('#ai-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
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
    window.setTimeout(() => {
      message('assistant', answer(question));
      status.textContent = 'Guidance ready.';
      setBusy(false);
      if (dialog.open) input.focus();
    }, 180);
  };
}
