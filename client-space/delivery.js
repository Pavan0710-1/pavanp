import {tag} from '../assets/studio/model.js';
export async function delivery(parent,{project,staff,read,api,rpc,form,button,load}){
 const [handover]=await read('ops_handover','select=*&project_id=eq.'+project.id);
 if(handover){
 const sheet=tag('article',null,'card quote');parent.append(sheet);const live=tag('a',handover.live_url);live.href=handover.live_url;live.rel='noopener noreferrer';live.target='_blank';
 sheet.append(tag('small','PAVANP · Website handover'),tag('h2',project.title),live,tag('p','Recorded launch · '+handover.launched),tag('p',handover.evidence),tag('p',handover.guide),button('Print handover / save PDF',()=>{sheet.classList.add('printing');try{print()}finally{sheet.classList.remove('printing')}}));
 }
 if(!staff){if(!handover)parent.append(tag('p','Your website handover will appear here after launch review.'));return}
 const tasks=await read('ops_tasks','select=*&project_id=eq.'+project.id+'&order=done,title');
 parent.append(tag('h2','Internal work'),button('Prepare launch checklist',async()=>{await rpc('ops_prepare_launch',{project:project.id});await load()}));
 for(const t of tasks){const p=tag('p');p.append(button(t.done?'Reopen':'Complete',async()=>{await api('/rest/v1/ops_tasks?id=eq.'+t.id,{method:'PATCH',body:JSON.stringify({done:!t.done})});await load()}),document.createTextNode(' '+t.title+' · '+t.source+(t.due_on?' · '+t.due_on:'')));parent.append(p)}
 form(parent,'Add internal task',[['Task',{required:true,max:200}],['Due date',{type:'date'}]],v=>api('/rest/v1/ops_tasks',{method:'POST',body:JSON.stringify({project_id:project.id,title:v.Task,due_on:v['Due date']||null})}));
 if(!handover&&tasks.filter(t=>t.source==='Launch').length>=11&&tasks.filter(t=>t.source==='Launch').every(t=>t.done)){
 parent.append(tag('h2','Ready for handover'),tag('p','Check the live website before sharing. Include access instructions and support contacts. Keep passwords in a separate password manager.'));
 form(parent,'Share verified handover',[['Live HTTPS address',{type:'url',required:true}],['Actual launch date',{type:'date',required:true}],['What you verified on the live domain',{required:true}],['Customer guide',{multi:true,required:true}]],v=>{
 if(!confirm('Share this handover with '+project.title+'?'))throw Error('Handover cancelled.');
 return rpc('ops_handover_share',{project:project.id,url:v['Live HTTPS address'],launch_date:v['Actual launch date'],observation:v['What you verified on the live domain'],instructions:v['Customer guide']})});
 }
}
