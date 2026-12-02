import {tag} from '../assets/studio/model.js';
import {cleanPortfolio} from '../assets/portfolio-data.js';

export async function outreachForm(customer,saved,api,save){
  const form=tag('form',null,'crm-form');
  const observation=tag('textarea'),service=tag('input'),sample=tag('select'),draft=tag('textarea');
  function field(label,input){const wrap=tag('label',label);input.setAttribute('aria-label',label);wrap.append(input);form.append(wrap)}
  field('Observed website improvement',observation);
  field('Suggested service',service);
  field('Portfolio example',sample);
  sample.add(new Option('No example',''));
  try{
    const [live]=await api('/rest/v1/studio_live?select=document');
    for(const p of cleanPortfolio(live?.document?.site?.portfolio).filter(p=>p.enabled))
      sample.add(new Option(p.name,p.id));
  }catch{form.append(tag('p','Portfolio unavailable. You can still prepare a draft.'))}
  const compose=tag('button','Prepare message');compose.type='button';form.append(compose);
  field('Editable outreach message',draft);draft.rows=8;draft.maxLength=10000;draft.required=true;draft.value=saved||'';
  const feedback=tag('p');feedback.setAttribute('role','status');
  compose.onclick=()=>{
    if(draft.value.trim()&&!confirm('Replace the current message with a new draft?'))return;
    const lines=['Hi '+customer.name+',','I’m Pavan from PAVANP. I’m getting in touch about '+(customer.business||customer.website||'your website')+'.'];
    if(observation.value.trim())lines.push(observation.value.trim());
    if(service.value.trim())lines.push('One option we could discuss is '+service.value.trim()+'.');
    if(sample.value)lines.push('A relevant PAVANP concept is '+sample.selectedOptions[0].text+' — https://pavanp.me/#/work/'+sample.value);
    lines.push('Would you like to discuss the options?','Pavan');draft.value=lines.join('\n\n');draft.focus()
  };
  const submit=tag('button','Save private draft');submit.type='submit';
  const copy=tag('button','Copy reviewed message');copy.type='button';
  copy.onclick=async()=>{try{if(!draft.value.trim())throw Error('Prepare a message first.');await navigator.clipboard.writeText(draft.value);feedback.textContent='Copied.'}catch(e){feedback.textContent=e.message}};
  form.append(tag('p','Review the contact’s preferences before using this message. Saving creates a private CRM note.'),submit,copy,feedback);
  form.onsubmit=async e=>{e.preventDefault();if(submit.disabled||!draft.value.trim())return;submit.disabled=true;try{await save(draft.value.trim());feedback.textContent='Draft saved to customer activity.'}catch(error){feedback.textContent=error.message}finally{submit.disabled=false}};
  return form;
}
