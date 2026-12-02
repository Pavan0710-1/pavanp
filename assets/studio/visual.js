// Store edits on their owning section so the existing release filter also protects hidden sections.
import {safeLink,signedMedia} from './model.js';
export const styleOptions = {
  color:['Text colour','color'],backgroundColor:['Background colour','color'],
  fontFamily:['Typeface',['system-ui','Georgia','monospace']],fontSize:['Text size (px)',[10,160]],
  fontWeight:['Font weight',['400','500','600','700','800']],textAlign:['Alignment',['left','center','right']],
  padding:['Padding (px)',[0,160]],borderRadius:['Corner radius (px)',[0,120]],minHeight:['Minimum height (px)',[0,1000]],
  maxWidth:['Maximum width (px)',[40,2400]],borderStyle:['Border',['none','solid','dashed']],
  boxShadow:['Shadow',['none','0 8px 24px #0003','0 18px 60px #0005']],
  backgroundImage:['Gradient',['none','linear-gradient(125deg,#17261f,#465746)','linear-gradient(125deg,#fee7cd,#f3bc9b)']]
};
export function applyStyle(node,key,value){
  if(!Object.hasOwn(styleOptions,key))return;
  const spec=styleOptions[key][1];
  if(spec==='color'){if(!/^#[0-9a-f]{6}$/i.test(value))return}
  else if(typeof spec[0]==='number'){
    if(value==='' || !Number.isFinite(Number(value)))return;
    value=Math.max(spec[0],Math.min(spec[1],Number(value)))+'px';
  }else if(!spec.includes(value))return;
  node.style[key]=value;
}
export function visualNodes(section){
  const map=new Map([['section',section]]);
  for(const el of section.querySelectorAll('h1,h2,h3,h4,p,li,a,button,img,video,small,figcaption')){
    if(el.closest('form,dialog,iframe,[contenteditable],.social,.account-panel') || el.matches('button:has(input)'))continue;
    const parts=[];
    for(let n=el;n!==section;n=n.parentElement){
      const siblings=[...n.parentElement.children].filter(s=>s.localName===n.localName);
      parts.unshift(n.localName+':'+siblings.indexOf(n));
    }
    map.set(parts.join('/'),el);
  }
  return map;
}
export function canWriteText(el){
  return !['IMG','VIDEO'].includes(el.tagName) && !el.querySelector('a,button,input,select,textarea,img,video,svg,canvas,h1,h2,h3,h4,p,li');
}
function replaceSource(node,url){
  node.closest('picture')?.querySelectorAll('source').forEach(source=>source.removeAttribute('srcset'));
  node.removeAttribute('srcset');
  node.src=url;
}
export function applyVisual(node,edit,token){
  if(typeof edit.copy==='string' && canWriteText(node)){
    node.textContent=edit.copy;
    if(node.hasAttribute('aria-label'))node.setAttribute('aria-label',edit.copy);
  }
  if(node.matches('a') && safeLink(edit.href))node.href=safeLink(edit.href);
  if(node.matches('img,video') && edit.src){
    const url=safeLink(edit.src);
    if(url && ['http:','https:'].includes(new URL(url).protocol)){
      delete node.dataset.visualMedia;
      replaceSource(node,url);
    }
  }
  if(edit.media){
    const path=edit.media;node.dataset.visualMedia=path;
    signedMedia(path,token).then(url=>{
      if(node.dataset.visualMedia!==path)return;
      if(node.matches('img,video'))replaceSource(node,url);
      else node.style.backgroundImage='url('+JSON.stringify(url)+')';
    }).catch(()=>{});
  }
  if(node.matches('img') && typeof edit.alt==='string')node.alt=edit.alt;
  if(edit.variants)responsiveStyle(node,edit.variants);
  for(const key of Object.keys(styleOptions))if(edit[key]!=null)applyStyle(node,key,edit[key]);
}

let ruleId=0;
export function responsiveStyle(node,variants){
  const sheet=node.ownerDocument.createElement('style');
  const id=node.dataset.visualRule ||= String(++ruleId);
  const rules=[];
  for(const [key,width] of [['tablet',900],['phone',600]]){
    const el=node.ownerDocument.createElement('div');
    for(const [prop,value] of Object.entries(variants?.[key]||{}))applyStyle(el,prop,value);
    const declarations=Array.from(el.style,k=>k+':'+el.style.getPropertyValue(k)+' !important').join(';');
    if(declarations)rules.push('@media(max-width:'+width+'px){[data-visual-rule="'+id+'"]{'+declarations+'}}');
  }
  node.ownerDocument.querySelector('style[data-rule-id="'+id+'"]')?.remove();
  if(rules.length){sheet.dataset.ruleId=id;sheet.textContent=rules.join('');node.ownerDocument.head.append(sheet)}
}
