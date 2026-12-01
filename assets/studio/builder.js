export const fitWidths = { desktop:'100%', tablet:'768px', phone:'390px' };
export const spacing = [['','Default'],['compact','Compact'],['generous','Generous']];
export const blockLayouts = [['','Standard'],['split','Media split'],['feature','Full-width feature']];
export const effects = [['','Use page setting'],['slide','Slide'],['reveal','Mask reveal'],['zoom','Scale'],['still','None']];
export const triggers = [['','On entry'],['early','Early entry'],['late','After entry']];
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const uuidPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export const sectionTargets = {
  home:{
    'selected-work':['Selected work carousel','#studio-index'],
    'home-services':['Services and features','#homeRest > .sec:nth-of-type(2)'],
    'home-sydney':['Sydney web design','#homeRest > .sec:nth-of-type(3)'],
    'home-principles':['Design principles','#homeRest > .sec:nth-of-type(4)'],
    'home-play':['Play section','#homeRest > .sec:nth-of-type(5)'],
    'home-enquiry':['Project invitation','#homeRest > .big-cta']
  },
  work:{
    'case-studies':['Design case studies','#sales-cases'],
    'gallery-title':['Project gallery introduction','.show-head'],
    'work-playground':['Design playground','.design-playground'],
    'work-enquiry':['Project invitation','.show-cta']
  },
  services:{'service-demo':['Interactive service demonstration','#service-demo']},
  lab:{'shader-lab':['Shader experiment','#shader-lab']}
};

export const templates = {
  story:{ label:'Editorial story', blocks:[['Story',''],['Project',''],['Announcement','']] },
  service:{ label:'Service page', blocks:[['Service',''],['Package',''],['Story','']] },
  project:{ label:'Project case study', blocks:[['Project',''],['Story',''],['Live demo','']] }
};

export function pageSlug(title, pages) {
  const base = title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0,70).replace(/-+$/,'') || 'edition';
  const candidate = uuidPattern.test(base) ? base + '-page' : base;
  let result = candidate;
  let suffix = 2;
  while (pages.some(page => page.slug === result)) result = candidate + '-' + suffix++;
  return result;
}

export function resolvePage(page, components = []) {
  return { ...page, blocks:page.blocks.flatMap(block => {
    if (!block.component) return [block];
    const source = components.find(entry => entry.id === block.component);
    return source ? [{ ...source.block, ...block }] : [];
  }) };
}

export function isolatedCode(block) {
  const frame = document.createElement('iframe');
  frame.className = 'edition-code';
  frame.title = block.title || 'Custom section';
  frame.setAttribute('sandbox','allow-scripts');
  frame.referrerPolicy = 'no-referrer';
  frame.loading = 'lazy';
  frame.style.height = Math.max(160, Math.min(1200, Number(block.codeHeight) || 360)) + 'px';
  if (!block.codeEnabled) {
    frame.hidden = true;
    return frame;
  }

  // Only authored content is passed into the opaque frame. No parent state or tokens are injected.
  const code = JSON.stringify({
    html:String(block.html || ''),
    css:String(block.css || ''),
    js:String(block.js || '')
  }).replace(/[<\u2028\u2029]/g, char => '\\u' + char.charCodeAt(0).toString(16).padStart(4,'0'));

  const source = `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; base-uri 'none'; form-action 'none'">
    <style>html{color-scheme:dark}body{margin:0;padding:1rem;font:16px/1.5 system-ui;color:#f2eee4;background:#171513}*{box-sizing:border-box}</style>
    </head><body><main></main><script>
      const source = ${code};
      if (${new URLSearchParams(location.search).has('studio-preview')}) {
        window.addEventListener('error', event => {
          const error = document.createElement('pre');
          error.setAttribute('role','status');
          error.textContent = 'Custom section error: ' + event.message;
          document.body.append(error);
        });
      }
      const style = document.createElement('style');
      style.textContent = source.css;
      document.head.append(style);
      document.querySelector('main').innerHTML = source.html;
      const script = document.createElement('script');
      script.textContent = source.js;
      document.body.append(script);
    <\/script></body></html>`;
  frame.srcdoc = source;
  return frame;
}
