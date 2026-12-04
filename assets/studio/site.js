import {destination, safeLink, tag} from './model.js';

function linkFor(item, pages) {
  const page = item.pageId && pages.find(page => page.id === item.pageId && page.enabled !== false);
  const raw = item.pageId ? page && destination(page) : item.url;
  const url = safeLink(raw);
  if (!url || !item.label) return null;
  const anchor = tag('a',item.label);
  const resolved = new URL(url);
  anchor.href = url;
  if (resolved.origin === location.origin && resolved.pathname === '/' && resolved.hash.startsWith('#/') && ['/', '/index.html'].includes(location.pathname)) {
    anchor.setAttribute('href',resolved.hash);
    anchor.dataset.r = resolved.hash.slice(2) || 'home';
    if (anchor.dataset.r === document.body.dataset.rk) anchor.setAttribute('aria-current','page');
  }
  return anchor;
}

export function applySite(settings = {}, pages) {
  window.PPAdaptiveContent=settings.sales?.adaptive;
  window.dispatchEvent(new Event('adaptive:content'));
  const root = document.documentElement;
  if (settings.motion === false) root.dataset.studioMotion = 'off';
  if (settings.webgl === false) root.dataset.studioWebgl = 'off';
  if (/^#[0-9a-f]{6}$/i.test(settings.accent || '')) {
    root.dataset.studioAccent = 'custom';
    root.style.setProperty('--studio-accent',settings.accent);
  }
  if (['ink','plum','forest'].includes(settings.theme)) root.dataset.studioTheme = settings.theme;
  if (['focus','dissolve'].includes(settings.transition)) root.dataset.studioTransition = settings.transition;
  if (settings.transitionMs && Number.isFinite(Number(settings.transitionMs))) {
    root.style.setProperty('--route-duration',Math.min(900,Math.max(180,Number(settings.transitionMs)))+'ms');
  }

  const header = document.querySelector('[data-studio-header]');
  if (settings.headerLabel && header) {
    const brand = header.querySelector('.logo');
    brand.dataset.brand = settings.headerLabel;
    brand.setAttribute('aria-label',settings.headerLabel + ', home');
  }
  const editionBrand = document.querySelector('[data-edition-brand]');
  if (editionBrand && settings.headerLabel) editionBrand.textContent = settings.headerLabel;
  if (settings.welcome === false) document.querySelector('#welcome-note')?.setAttribute('hidden','');
  const footer = document.querySelector('[data-studio-footer]');
  if (footer && settings.footerText) {
    const copy = footer.querySelector(':scope > div:first-child p');
    if (copy) copy.textContent = settings.footerText;
    else footer.append(tag('p',settings.footerText));
  }
  const desktop = document.querySelector('[data-studio-navigation]');
  const menu = document.getElementById('mg');
  const navLinks = Array.isArray(settings.links) ? settings.links : [];
  const top = navLinks.filter(item => item.position !== 'footer').map(item => linkFor(item,pages)).filter(Boolean);
  if (settings.replaceNav && top.length) {
    desktop?.querySelectorAll(':scope > a:not(.logo,[data-edition-brand])').forEach(link => { link.hidden = true });
    menu?.querySelectorAll(':scope > a').forEach(link => { link.hidden = true });
  }
  top.forEach((link,index) => {
    const mobile = link.cloneNode(true);
    mobile.style.setProperty('--i',index);
    desktop?.append(link);
    menu?.append(mobile);
  });
  const foot = navLinks.filter(item => item.position !== 'header').map(item => linkFor(item,pages)).filter(Boolean);
  if (footer && foot.length) {
    if (settings.replaceFooter) footer.querySelectorAll('[data-studio-footer-group]').forEach(group=>{group.hidden=true;});
    const nav = tag('nav',null,'studio-footer-links');
    nav.setAttribute('aria-label','Additional site links');
    nav.append(...foot);
    footer.before(nav);
  }
  window.dispatchEvent(new CustomEvent('studio:sales-settings',{detail:settings.sales}));
  window.dispatchEvent(new Event('studio:site'));
}
