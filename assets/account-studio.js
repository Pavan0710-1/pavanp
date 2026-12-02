const trigger=document.querySelector('#acctBtn');
const menu=document.createElement('nav');
menu.id='account-popover';menu.hidden=true;menu.setAttribute('aria-label','Your studio account');
for(const [title,tab] of [['Profile','profile'],['Messages','people'],['Saved items','saved'],['Project updates','project-updates'],['Settings','settings']]){
 const a=document.createElement('a');a.textContent=title;a.href=tab==='settings'?'#/settings':'#/account';
 a.onclick=()=>{
  close();
  if(tab==='settings')return;
  const select=()=>document.querySelector('[data-tab="'+tab+'"]')?.click();
  if(document.body.dataset.rk==='account')select();
  else addEventListener('studio:route',()=>setTimeout(select,0),{once:true});
 };menu.append(a);
}
const portal=document.createElement('a');portal.href='/client-space/';portal.textContent='Client Space';menu.append(portal);
document.body.append(menu);
const chatPeer=new URLSearchParams(location.search).get('client-chat');
if(chatPeer!==null && location.hash==='#/account'){
 let attempts=0;
 const timer=setInterval(()=>{
  const people=document.querySelector('[data-tab="people"]');
  if(++attempts>40){clearInterval(timer);return}
  if(!people)return;
  if(!document.querySelector('.social'))people.click();
  const peer=[...document.querySelectorAll('[data-social-peer]')].find(el=>el.dataset.socialPeer===chatPeer);
  if(peer||!chatPeer){peer?.click();clearInterval(timer)}
 },250);
}
function close(){menu.hidden=true;trigger.setAttribute('aria-expanded','false')}
trigger.setAttribute('aria-controls',menu.id);
trigger.addEventListener('click',event=>{
 if(trigger.hash!=='#/account')return;
 event.preventDefault();event.stopImmediatePropagation();
 const open=menu.hidden;menu.hidden=!open;trigger.setAttribute('aria-expanded',String(open));
 if(open)menu.querySelector('a').focus();
},true);
document.addEventListener('click',e=>{if(!menu.contains(e.target)&&!trigger.contains(e.target))close()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){close();trigger.focus()}});
addEventListener('studio:route',close);
new MutationObserver(()=>{if(document.body.classList.contains('menu-open')||document.querySelector('#callStage.on'))close()}).observe(document.body,{attributes:true,attributeFilter:['class'],childList:true,subtree:true});
// Keep keyboard focus inside the active call; incoming invitations stay non-modal.
document.addEventListener('keydown',event=>{
 const stage=document.querySelector('#callStage.on');
 if(!stage||stage.querySelector('[data-call-answer]')||event.key!=='Tab')return;
 const controls=[...stage.querySelectorAll('button:not([disabled]),a[href]')].filter(el=>el.getClientRects().length);
 const first=controls[0],last=controls.at(-1);if(!first)return;
 if(event.shiftKey&&(document.activeElement===first||!stage.contains(document.activeElement))){event.preventDefault();last.focus()}
 else if(!event.shiftKey&&(document.activeElement===last||!stage.contains(document.activeElement))){event.preventDefault();first.focus()}
});
