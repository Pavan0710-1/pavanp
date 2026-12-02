import {el,input,select,label,button} from './ui.js';
import {defaults,templates} from './catalog.js';
import {preview} from './widget.js';

export function editor(root,kind,initial,{presets=[]}={}) {
  let draft=structuredClone(initial);
  const controls=el('div'),viewport=el('div',undefined,'cx-preview'),screen=el('div');
  const result=el('p');result.setAttribute('role','status');
  const device=select(['Desktop','Mobile']);
  device.onchange=()=>viewport.classList.toggle('mobile',device.value==='Mobile');
  const layout=el('div',undefined,'cx-editor'),side=el('div',undefined,'cx-preview-pane');
  viewport.append(screen);side.append(label('Preview size',device),viewport,result);
  layout.append(controls,side);root.append(layout);
  function refresh(){
    try{preview(screen,kind,draft);result.textContent='Interactive preview · submissions stay in this browser.'}
    catch{screen.replaceChildren();result.textContent='Complete the configuration to preview.'}
  }
  function bind(parent,title,control,change){
    parent.append(label(title,control));control.addEventListener('input',()=>{change(control);refresh()});return control;
  }
  function text(parent,obj,key,caption,type='text'){
    return bind(parent,caption,input(type,obj[key]),node=>{obj[key]=type==='number'?Number(node.value):node.value});
  }
  function choice(parent,obj,key,caption,options){
    return bind(parent,caption,select(options,obj[key]),node=>{obj[key]=node.value});
  }
  function list(parent,obj,key,caption,separator,convert=x=>x){
    bind(parent,caption,input('text',obj[key].join(separator)),node=>{obj[key]=node.value.split(separator).map(s=>s.trim()).filter(Boolean).map(convert)});
  }
  function card(parent,heading){const group=el('fieldset',undefined,'cx-card');group.append(el('legend',heading));parent.append(group);return group}
  function rebuild(){
    controls.replaceChildren();
    const template=select([['','Choose a starting point'],...templates[kind].map(n=>['base:'+n,n]),...presets.filter(p=>p.kind===kind).map(p=>[p.id,p.name])]);
    controls.append(label('Template or saved preset',template));
    template.onchange=()=>{if(template.value){draft=template.value.startsWith('base:')?defaults(kind,template.value.slice(5)):structuredClone(presets.find(p=>p.id===template.value).settings);rebuild()}};
    text(controls,draft,'title','Business or widget title');text(controls,draft,'confirmation','Confirmation message');
    const t=card(controls,'Appearance'),grid=el('div',undefined,'cx-grid');t.append(grid);
    text(grid,draft.theme,'accent','Brand colour','color');
    for(const [key,opts] of Object.entries({font:['system','serif','mono','inherit'],mode:['light','dark'],button:['solid','outline'],spacing:['comfortable','compact'],layout:['wide','stack'],position:['left','center','right']}))choice(grid,draft.theme,key,key[0].toUpperCase()+key.slice(1),opts);
    text(grid,draft.theme,'radius','Corner radius (px)','number');text(grid,draft.theme,'border','Border width (px)','number');
    if(kind==='form'){
      draft.fields.forEach((f,index)=>{
        const g=card(controls,'Question '+(index+1));
        text(g,f,'label','Label');
        const type=choice(g,f,'type','Answer type',['text','email','long','select','file']);
        type.onchange=()=>{if(f.type==='select')f.options||=['Option 1'];rebuild()};
        if(f.type==='select')list(g,f,'options','Choices (comma separated)',',');
        text(g,f,'step','Step','number');
        const required=input('checkbox');required.checked=f.required;bind(g,'Required',required,n=>{f.required=n.checked});
        const dependency=select([['','Always show'],...draft.fields.slice(0,index).filter(x=>x.type!=='file').map(other=>[other.id,other.label])],f.when?.field||'');
        g.append(label('Show when an earlier answer matches',dependency));
        dependency.onchange=()=>{if(dependency.value)f.when={field:dependency.value,equals:''};else delete f.when;rebuild()};
        if(f.when)text(g,f.when,'equals','Answer equals');
        g.append(button('Remove question',()=>{draft.fields.splice(index,1);for(const other of draft.fields)if(other.when?.field===f.id)delete other.when;rebuild()}));
      });
      controls.append(button('Add question',()=>{draft.fields.push({id:'q'+crypto.randomUUID().slice(0,8),type:'text',label:'New question',required:false,step:draft.fields.at(-1)?.step||1});rebuild()}));
    }else{
      const booking=kind==='booking',metric=booking?'minutes':'cents';
      for(const item of draft.items){
        const g=card(controls,booking?'Service':'Pricing rule');
        text(g,item,'label',booking?'Service name':'Service, measurement or extra');
        text(g,item,metric,booking?'Duration (minutes)':'AUD cents per unit','number');
        g.append(button('Remove item',()=>{draft.items=draft.items.filter(x=>x!==item);rebuild()}));
      }
      controls.append(button('Add item',()=>{draft.items.push({id:'i'+crypto.randomUUID().slice(0,8),label:'New item',[metric]:booking?30:0});rebuild()}));
      if(booking){
        text(controls,draft,'zone','Business time zone');text(controls,draft,'limit','Daily limit per staff member','number');
        list(controls,draft,'closed','Unavailable dates (YYYY-MM-DD, comma separated)',',');
        for(const worker of draft.staff){
          const g=card(controls,'Staff availability');
          text(g,worker,'id','Shared staff identifier across this website');text(g,worker,'label','Staff name');
          list(g,worker,'days','Working weekdays (Monday = 1, Sunday = 7)',',',Number);
          text(g,worker,'open','Opens','time');text(g,worker,'close','Closes','time');
          g.append(button('Remove staff',()=>{draft.staff=draft.staff.filter(x=>x!==worker);rebuild()}));
        }
        controls.append(button('Add staff',()=>{draft.staff.push({id:'s'+crypto.randomUUID().slice(0,8),label:'Staff',days:[1,2,3,4,5],open:'09:00',close:'17:00'});rebuild()}));
      }else{
        text(controls,draft,'minimum','Minimum estimate (AUD cents)','number');text(controls,draft,'discount','Discount (%)','number');
      }
    }
    refresh();
  }
  rebuild();return ()=>structuredClone(draft);
}
