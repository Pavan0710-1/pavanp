export function el(tag,text,cls) {
  const node=document.createElement(tag);
  if(text!==undefined) node.textContent=text;
  if(cls) node.className=cls;
  return node;
}
export function input(type='text',value='') {
  const node=el('input');node.type=type;node.value=value;return node;
}
export function select(options,value) {
  const node=el('select');
  for(const entry of options){
    const [id,label]=Array.isArray(entry)?entry:[entry,entry];
    node.add(new Option(label,id));
  }
  if(value!==undefined) node.value=value;
  return node;
}
export function label(text,control) {
  const node=el('label');node.append(el('span',text),control);return node;
}
export function button(text,handler) {
  const b=el('button',text);b.type='button';b.addEventListener('click',handler);return b;
}
export function applyTheme(node,t) {
  const accent=/^#[0-9a-f]{6}$/i.test(t.accent)?t.accent:'#29594c';
  const rgb=accent.match(/\w\w/g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  node.style.setProperty('--brand',accent);
  node.style.setProperty('--on-brand',rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.179?'#000':'#fff');
  node.style.setProperty('--radius',Math.max(0,Math.min(32,Number(t.radius)||0))+'px');
  node.style.setProperty('--border',Math.max(0,Math.min(4,Number(t.border)||0))+'px');
  for(const key of ['mode','font','button','spacing','layout','position'])node.dataset[key]=t[key];
}
