import {tag} from './model.js';
export const stamp=value=>value?new Date(value).toLocaleString('en-AU',{dateStyle:'medium',timeStyle:'short'}):'Unavailable';
export function health(site){
  if(!site.hours||site.category==='Archived')return 'Monitoring off';
  if(!site.checked_at)return 'Awaiting first check';
  if(Date.now()-Date.parse(site.checked_at)>(site.hours+1)*3600000)return 'Check overdue';
  if(site.outage)return 'Downtime detected';
  return {up:'Available',failed:'Check failed',unverified:'Unverified'}[site.outcome]||'Unverified';
}
export function historyChart(rows){
  const box=tag('figure',null,'care-chart');box.append(tag('figcaption','Recent checks · response time'));
  if(!rows.length){box.append(tag('p','No observations recorded.'));return box}
  const plot=tag('div',null,'care-bars'),recent=rows.slice(0,48).reverse(),max=Math.max(1,...recent.map(r=>r.ms||0));
  for(const row of recent){const bar=tag('span');bar.dataset.outcome=row.outcome;bar.style.height=(row.ms==null?5:Math.max(5,100*row.ms/max))+'%';bar.title=stamp(row.checked_at)+' · '+row.outcome+' · '+(row.ms==null?'Timing unavailable':row.ms+' ms');plot.append(bar)}
  plot.setAttribute('aria-hidden','true');box.append(plot,tag('small',stamp(recent[0].checked_at)+' — '+stamp(recent.at(-1).checked_at)));
  const details=tag('details');details.append(tag('summary','Observation details'));
  for(const r of [...recent].reverse())details.append(tag('p',stamp(r.checked_at)+' · '+r.outcome+' · '+(r.ms==null?'No timing':r.ms+' ms')+(r.http?' · HTTP '+r.http:'')));box.append(details);return box;
}
export function renderReport(parent,data){
  const report=tag('article',null,'care-report');parent.append(report);
  if(!data){report.append(tag('p','Care reports become available when a customer website is linked.'));return}
  report.append(tag('small','PAVANP CARE'),tag('h2',data.website),tag('p','Maintenance report · last 30 days through '+stamp(data.as_of)));
  const latest=data.history[0],plan=data.plan;
  report.append(tag('h3','Website health'),tag('p',health({...latest,hours:data.hours})+' · last observation '+stamp(latest?.checked_at)),
    tag('p','TLS certificate expiry · '+stamp(latest?.tls_until)),historyChart(data.history));
  const counts={up:0,failed:0,unverified:0};
  for(const row of data.history)counts[row.outcome]++;
  if(data.history.length)report.append(tag('p',data.history.length+' observations · '+counts.up+' available · '+counts.failed+' failed · '+counts.unverified+' unverified'));
  const transitions=data.history.filter(row=>row.alert);
  if(transitions.length){
    report.append(tag('h3','Downtime and recovery'));
    for(const row of transitions)report.append(tag('p',stamp(row.checked_at)+' · '+row.alert));
  }
  if(latest?.links)report.append(tag('p',latest.broken_count+' confirmed broken of '+latest.links+' sampled links.'));
  report.append(tag('h3','Maintenance plan'),tag('p',plan?plan.name:'No plan assigned.'));
  if(plan){report.append(tag('p',plan.services.join(' · ')),tag('p',plan.limits));if(plan.monthly_aud!=null)report.append(tag('p',plan.price_kind+' · '+Number(plan.monthly_aud).toLocaleString('en-AU',{style:'currency',currency:'AUD'})+' / month'))}
  report.append(tag('h3','Completed maintenance'));
  for(const row of data.work)report.append(tag('p',stamp(row.date)+' · '+row.summary));
  if(!data.work.length)report.append(tag('p','No completed work shared for this period.'));
  const print=tag('button','Print / save report as PDF');print.onclick=()=>window.print();report.append(print);
}
