import {tag} from '../assets/studio/model.js';
const money=cents=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(cents/100);
function cents(value){
 if(!/^\d+(\.\d{1,2})?$/.test(value))throw Error('Use an AUD amount with at most two decimal places.');
 const [whole,decimal='']=value.split('.');
 return Number(whole)*100+Number(decimal.padEnd(2,'0'));
}
export async function quotations(parent,{project,staff,readOnly,read,rpc,form,button,load}){
 const quotes=await read('ops_quotes','select=*&project_id=eq.'+project.id+'&order=version.desc'+(readOnly?'&state=neq.Draft':''));
 if(!quotes.length)parent.append(tag('p','No quotations available for this project.'));
 for(const q of quotes){
  const sheet=tag('article',null,'card quote');parent.append(sheet);
  sheet.append(tag('small','PAVANP · '+project.title),tag('h2','Quotation v'+q.version+' · '+q.state),tag('p','Valid until '+q.valid_until),tag('p',q.scope));
  for(const i of q.items)sheet.append(tag('p',i.name+' · '+i.qty+' × '+money(i.cents)+' · '+i.cycle));
  if(q.discount_cents)sheet.append(tag('p','One-off discount '+money(q.discount_cents)));
  sheet.append(tag('strong',money(q.once_cents)+' one-off · '+money(q.monthly_cents)+' monthly'),tag('p',q.terms));
  if(q.decided_at)sheet.append(tag('small','Decision recorded '+new Date(q.decided_at).toLocaleString('en-AU')));
  sheet.append(button('Print / save PDF',()=>{sheet.classList.add('printing');try{window.print()}finally{sheet.classList.remove('printing')}}));
  const choices=staff&&q.state==='Draft'&&q===quotes[0]?['Shared']:!staff&&!readOnly&&q.state==='Shared'?['Accepted','Declined']:[];
  for(const choice of choices)sheet.append(button({Shared:'Share with customer',Accepted:'Accept quotation',Declined:'Decline quotation'}[choice],async()=>{
   if(!confirm('Record '+choice.toLowerCase()+' for quotation v'+q.version+'?'))return;
   await rpc('ops_quote_action',{quote:q.id,decision:choice});await load();
  }));
 }
 if(!staff)return;
 const prev=quotes[0];const box=tag('section',null,'card');parent.append(box);box.append(tag('h2',prev?'Prepare revised quotation':'Prepare quotation'),tag('p','Enter each item on a separate line as description | quantity | unit price in AUD | Once or Monthly.'));
 form(box,'Save new draft revision',[
 ['Scope, milestones, revisions and schedule',{multi:true,required:true,value:prev?.scope}],['Items',{multi:true,required:true,value:prev?.items.map(i=>[i.name,i.qty,(i.cents/100).toFixed(2),i.cycle].join(' | ')).join('\n')}],
 ['One-off discount (AUD)',{value:((prev?.discount_cents||0)/100).toFixed(2)}],['Terms',{multi:true,value:prev?.terms}],['Valid until',{type:'date',required:true,value:prev?.valid_until}]],v=>{
 const lines=v.Items.split('\n').filter(x=>x.trim()).map(line=>{const [name,qty,price,cycle,...rest]=line.split('|').map(x=>x.trim());if(rest.length||!name||!qty||!cycle)throw Error('Check the four columns of each item.');return {name,qty,cents:cents(price),cycle}});
 return rpc('ops_quote_draft',{project:project.id,prior:prev?.version||0,scope_text:v['Scope, milestones, revisions and schedule'],terms_text:v.Terms,lines,discount:cents(v['One-off discount (AUD)']),expiry:v['Valid until']});
 });
}
