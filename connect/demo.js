import {defaults,extensions} from './catalog.js';
import {editor} from './editor.js';
import {el,button} from './ui.js';
const nav=document.querySelector('#library'),pane=document.querySelector('#preview');
function show(kind){
  pane.replaceChildren(el('h2',extensions[kind][0]));
  const c=defaults(kind);
  if(kind==='calculator')c.items.forEach((x,i)=>{x.cents=[5500,8500,2500][i]});
  editor(pane,kind,c);
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind));
}
for(const [kind,[title]] of Object.entries(extensions)){
  const b=button(title,()=>show(kind));b.dataset.kind=kind;nav.append(b);
}
show('form');
document.querySelector('#live').onsubmit=event=>{
  event.preventDefault();const f=el('iframe');f.title='Live installation';f.width='100%';f.height='640';
  f.src='./widget.html?v=1&id='+encodeURIComponent(new FormData(event.target).get('id'));
  document.querySelector('#example').replaceChildren(f);
};
