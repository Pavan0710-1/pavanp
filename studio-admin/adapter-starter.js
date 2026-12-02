// Home-page leaf bindings inspected against each demo or its source repository.
// A missing or ambiguous match is skipped when an independent design changes.
const profiles={
  plumbing:[['h1','heading','Headline'],['main img.comparison-before','comparison','Before photograph','image']],
  landscaping:[['h1 > span','heading','Headline'],['h1 > em','accent','Headline emphasis'],['img.hero-img','hero','Garden photograph','image']],
  ember:[['#home-title > span','heading','Headline'],['#home-title > em','accent','Headline emphasis'],['.hero-description','intro','Restaurant introduction']],
  apex:[['h1 > em','accent','Headline emphasis'],['img.hero-media','hero','Vehicle photograph','image']],
  estate:[['#hero-title > em','accent','Headline emphasis']],
  forge:[['#headline > span:first-child','heading','Headline opening'],['img.hero-image','hero','Training photograph','image']],
  VYRA:[['h1.hero-title > .outline','accent','Headline emphasis']],
  outdoorlandscape:[['#hDesc','intro','Studio introduction']]
};

export function downloadStarter(site,verifiedRepository){
  const bindings=[['meta[name="description"]','description','Search description','description'],...(profiles[verifiedRepository]||[])];
  const source=`// Install next to fields.js on the registered homepage, after it has rendered.
import {connectWebsite} from './fields.js';
const homepage = new URL(${JSON.stringify(site.domain)});
if (location.origin === homepage.origin && location.pathname.replace(/\\/$/, '') === homepage.pathname.replace(/\\/$/, '')) {
  for (const [selector, key, label, kind = 'text'] of ${JSON.stringify(bindings,null,2)}) {
    const matches = document.querySelectorAll(selector);
    if (matches.length !== 1) continue;
    const node = matches[0];
    if (node.hasAttribute('data-studio-key') || (kind === 'text' && node.children.length)) continue;
    Object.assign(node.dataset, {studioKey:'home.'+key, studioLabel:label, studioGroup:'Homepage', studioKind:kind});
  }
  await connectWebsite({site:${JSON.stringify(site.id)},pages:[homepage.href]});
}
`;
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  const a=document.createElement('a');a.href=url;a.download='studio-home.js';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
