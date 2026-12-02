import {tag} from '../assets/studio/model.js';
export function findings(r){return [...(r.page?.checks||[]),...(r.lab?.checks||[])]}
export function summary(r){
 return ['PAVANP Website Intelligence',r.url,r.at,r.device,...findings(r).filter(c=>c.state==='Review').slice(0,7).map(c=>c.title+' — '+c.evidence)].join('\n').slice(0,1600);
}
export function render(root,r){
 root.replaceChildren();const checks=findings(r),review=checks.filter(c=>c.state==='Review');
 const heading=tag('section',null,'panel');heading.append(tag('small','Website Intelligence / Inspection report','kicker'),tag('h2',r.page?.title||new URL(r.url).hostname),tag('p',r.url),tag('p',new Date(r.at).toLocaleString('en-AU')+' · '+r.device),tag('strong',review.length+' checks to review across '+checks.length+' reported checks'));root.append(heading);
 function panel(title){const section=tag('section',null,'panel');section.append(tag('h3',title));root.append(section);return section}
 if(r.page){const s=panel('Document inspection');s.append(tag('p','HTTP '+r.page.redirects.join(' → ')+' · '+Math.round(r.page.bytes/1024)+' KiB HTML · '+r.page.headersMs+' ms to response headers, including connection setup.'));s.append(tag('p','Final address · '+r.page.url))}
 const perf=panel('Lab measurements');
 if(r.lab){perf.append(tag('p','Lighthouse '+r.lab.version+' · '+r.lab.device+' · '+new Date(r.lab.at).toLocaleString('en-AU')));const grid=tag('div',null,'stats');perf.append(grid);
 for(const s of r.lab.scores){const cell=tag('div',null,'stat'),m=tag('meter');m.min=0;m.max=100;m.value=s.score;m.setAttribute('aria-label',s.name+' score');cell.append(tag('small',s.name),tag('b',s.score+' / 100'),m);grid.append(cell)}
 for(const m of r.lab.readings){const d=tag('details');d.append(tag('summary',m.name+' · '+Number(m.value.toFixed(3)).toLocaleString('en-AU')+' '+m.unit),tag('p',m.help));perf.append(d)}
 }else perf.append(tag('p',r.errors.lab||'Lab measurements were not requested.'));
 const field=panel('Real visitor measurements');
 if(r.lab?.field.length){field.append(tag('p','Google CrUX · 75th percentile · '+r.lab.fieldScope));for(const m of r.lab.field)field.append(tag('p',m.name+' · '+(m.name==='CUMULATIVE_LAYOUT_SHIFT_SCORE'?m.value/100:m.value+' ms')+' · '+m.category))}
 else field.append(tag('p','No page-level field data supplied for this run.'));
 if(!r.page)panel('HTML inspection unavailable').append(tag('p',r.errors.page||'This report contains Lighthouse measurements only.'));
 const roadmap=panel('Improvement roadmap');const filter=tag('select'),state=tag('select');filter.setAttribute('aria-label','Finding category');state.setAttribute('aria-label','Finding status');filter.add(new Option('All categories',''));for(const c of new Set(checks.map(x=>x.category)))filter.add(new Option(c,c));for(const v of ['Review','Passed','Unavailable','All'])state.add(new Option(v,v));
 const controls=tag('div',null,'filters');controls.append(filter,state);roadmap.append(controls);const list=tag('div');roadmap.append(list);
 function draw(){list.replaceChildren();const selected=checks.filter(c=>(!filter.value||c.category===filter.value)&&(state.value==='All'||c.state===state.value)).sort((a,b)=>['Critical','High','Recommended','Optional'].indexOf(a.priority)-['Critical','High','Recommended','Optional'].indexOf(b.priority));for(const c of selected){const d=tag('details');d.append(tag('summary',c.title+' · '+(c.state==='Review'?c.priority:c.state)),tag('p',c.category+' · '+c.evidence));if(c.state==='Review')d.append(tag('p',c.action),tag('small','Indicative effort · '+c.effort));list.append(d)}if(!selected.length)list.append(tag('p','No matching findings.'))}
 filter.onchange=state.onchange=draw;draw();
 const method=panel('How to read this report');method.append(tag('p','HTML checks inspect the returned document without executing scripts. JavaScript-rendered content may be absent. Internal link checks sample at most two destinations. Business checks identify opportunities to investigate. Lighthouse supplies its own category scores. No combined score is calculated.'),tag('p','Automated tests cover only part of accessibility and security. Review keyboard navigation, content quality and the actual customer journey manually.'));
 return ()=>{const cs=filter.value,ss=state.value;filter.value='';state.value='All';draw();const details=[...root.querySelectorAll('details')];details.forEach(d=>d.open=true);try{print()}finally{details.forEach(d=>d.open=false);filter.value=cs;state.value=ss;draw()}};
}
