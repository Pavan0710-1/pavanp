import {el,input,label,select,applyTheme,button} from './ui.js';
import {estimate,aud} from './catalog.js';

export function widget(root,{kind,settings:c},api={}) {
  root.replaceChildren();root.classList.add('connect-widget');applyTheme(root,c.theme);
  const form=el('form'),body=el('div',undefined,'cx-fields'),message=el('p'),send=el('button',kind==='booking'?'Request appointment':kind==='calculator'?'Send estimate enquiry':'Submit');
  message.setAttribute('role','status');send.type='submit';
  const trap=input();trap.autocomplete='off';trap.tabIndex=-1;
  const honeypot=label('Leave empty',trap);honeypot.hidden=true;
  root.append(el('h2',c.title),form);form.append(body,honeypot,send,message);
  let collect,requestId=crypto.randomUUID(),previous='',busy=false;
  if(kind==='form'){
    const controls=new Map();
    let step=1;
    for(const f of c.fields){
      const node=f.type==='select'?select([['','Choose…'],...f.options]):f.type==='long'?el('textarea'):input(f.type);
      if(f.type==='file')node.accept='.txt,text/plain';else node.maxLength=f.type==='long'?4000:300;
      const row=label(f.label+(f.type==='file'?' (.txt, up to 8 KiB)':'')+(f.required?' *':''),node);
      controls.set(f.id,{node,row});body.append(row);
    }
    const visible=()=>{
      const values={};
      for(const f of c.fields){
        const {node}=controls.get(f.id);
        if(!f.when || (Object.hasOwn(values,f.when.field) && values[f.when.field]===f.when.equals)) values[f.id]=node.value;
      }
      return values;
    };
    const nav=el('div',undefined,'cx-actions'),back=button('Back',()=>change(-1)),next=button('Continue',()=>change(1)),progress=el('small');
    nav.append(back,next,progress);form.insertBefore(nav,send);
    function steps(values){return [...new Set(c.fields.filter(f=>Object.hasOwn(values,f.id)).map(f=>f.step))];}
    function change(delta){
      if(delta>0 && !form.reportValidity())return;
      const order=steps(visible());step=order[order.indexOf(step)+delta];draw();
      body.querySelector('label:not([hidden]) :is(input,textarea,select)')?.focus();
    }
    function draw(){
      const values=visible(),order=steps(values);
      if(!order.includes(step))step=order[0];
      for(const f of c.fields){
        const {row,node}=controls.get(f.id);
        row.hidden=f.step!==step || !Object.hasOwn(values,f.id);node.disabled=row.hidden;node.required=f.required&&!row.hidden;
      }
      const n=order.indexOf(step);back.hidden=n<=0;next.hidden=n===order.length-1;send.hidden=!next.hidden;
      progress.textContent=order.length>1?'Step '+(n+1)+' of '+order.length:'';
    }
    form.addEventListener('input',draw);draw();
    collect=async()=>{
      const answers=visible();
      for(const f of c.fields.filter(x=>x.type==='file' && Object.hasOwn(answers,x.id))){
        const file=controls.get(f.id).node.files[0];
        if(!file){delete answers[f.id];continue}
        if(!/^[A-Za-z0-9 _.-]{1,100}[.]txt$/.test(file.name)||file.size>8192||!file.size)throw Error('Choose a plain text .txt file up to 8 KiB.');
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
        if(text.includes('\0'))throw Error('Choose a UTF-8 text file.');
        answers[f.id]={name:file.name,text};
      }
      return {answers};
    };
    form.addEventListener('submit',event=>{if(!next.hidden){event.preventDefault();event.stopImmediatePropagation();change(1)}});
  }else{
    const name=input(),email=input('email');name.required=email.required=true;name.maxLength=150;email.maxLength=254;
    if(kind==='calculator'){
      const quantities={},output=el('output');
      for(const item of c.items){
        const q=input('number','0');Object.assign(q,{min:'0',max:'9999.999',step:'.001'});
        body.append(label(item.label+' · '+aud(item.cents)+' per unit',q));quantities[item.id]=q;
      }
      const values=()=>Object.fromEntries(Object.entries(quantities).map(([k,q])=>[k,q.value||'0']));
      function price(){try{output.textContent='Indicative estimate · '+aud(estimate(c,values()))}catch(e){output.textContent=e.message}}
      body.addEventListener('input',price);body.append(output,el('p','Your final quotation is confirmed by the business. Send your details to enquire.'));price();
      collect=()=>{if(!Object.values(values()).some(x=>Number(x)>0))throw Error('Select at least one item.');return {quantities:values(),name:name.value,email:email.value}};
    }else{
      const service=select(c.items.map(s=>[s.id,s.label+' · '+s.minutes+' min'])),worker=select(c.staff.map(s=>[s.id,s.label])),day=input('date'),slot=select([]);
      day.required=slot.required=true;
      body.append(label('Service',service),label('Staff',worker),label('Date · '+c.zone,day),label('Available time',slot));
      const formatter=new Intl.DateTimeFormat('en-AU',{hour:'numeric',minute:'2-digit',timeZone:c.zone,timeZoneName:'short'});
      let generation=0;
      async function slots(){
        const n=++generation;slot.replaceChildren();message.textContent='';if(!day.value)return;
        try{
          const rows=await api.slots(service.value,worker.value,day.value);
          if(n!==generation)return;
          for(const {slot:time,label:caption} of rows)slot.add(new Option(caption||formatter.format(new Date(time)),time));
          if(!rows.length)message.textContent='No available times on this date.';
        }catch(e){if(n===generation)message.textContent=e.message}
      }
      for(const node of [service,worker,day])node.addEventListener('change',slots);
      collect=()=>({service:service.value,worker:worker.value,slot:slot.value,name:name.value,email:email.value});
    }
    body.append(label('Name',name),label('Email',email));
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(busy || !form.reportValidity())return;
    try{
      busy=true;send.disabled=true;
      const data=await collect(),serialized=JSON.stringify(data);
      if(serialized!==previous){requestId=crypto.randomUUID();previous=serialized}
      message.textContent='Submitting…';
      const result=await api.submit(data,requestId,trap.value);
      const receipt=el('p',result.preview?'Preview complete. No request was sent.':c.confirmation);
      receipt.setAttribute('role','status');receipt.tabIndex=-1;form.replaceWith(receipt);receipt.focus();
      if(!result.preview)root.append(el('small','Reference '+result.receipt+(result.amount_cents==null?'':' · '+aud(result.amount_cents))));
    }catch(e){message.textContent=e.message}finally{busy=false;send.disabled=false}
  });
}

export function preview(root,kind,settings){
  return widget(root,{kind,settings},{
    slots:async(service,worker,date)=>{
      const person=settings.staff.find(x=>x.id===worker);
      const weekday=new Date(date+'T12:00:00Z').getUTCDay()||7;
      if(!person.days.includes(weekday)||settings.closed.includes(date))return [];
      const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
      const duration=settings.items.find(x=>x.id===service).minutes,rows=[];
      for(let t=minutes(person.open);t+duration<=minutes(person.close);t+=15){
        const label=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');rows.push({slot:label,label});
      }
      return rows;
    },submit:async()=>({preview:true})
  });
}
