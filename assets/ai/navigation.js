import {captureAnswer,intake,phrase,projectFor} from './intake.js?v=ask-context-1';
import {studies} from '../composer.js';
// Index the published page elements at question time so catalogue edits are reflected.
const publicRows = selector => [...document.querySelectorAll(selector)].filter(el => !el.closest('[hidden],[data-studio-hidden=true]'));
const text = (el,selector) => el.querySelector(selector)?.textContent.trim() || '';
const link = (label,route) => ({label,href:'#/'+route});
const review = {label:'Build my brief',operation:'review'};
const services = link('Compare services','services');
const contact = link('Contact Pavan','contact');
const configure = link('Configure your website','plan');
const reply = (body,...actions) => ({body,actions});
const tools = {contrast:'#cFg',palette:'#pM',type:'#tB',snippet:'#sT',synth:'#yW',wave:'.wave-controls input'};
export function toolControl(id){return document.querySelector(tools[id] || '#no-guide-tool')}
export function newContext(){return {notes:[],business:'',industryMatch:'',awaiting:false,excludedGoal:'',study:'',goal:'',service:'',topic:'',subject:'',route:''}}
function remember(s,line){if(!s.notes.includes(line)&&s.notes.length<8)s.notes.push(line)}
export function draft(s){return [s.business && 'Business — '+s.business,s.service,s.goal && 'Goal — '+s.goal,s.excludedGoal && 'Outside the current scope — '+s.excludedGoal,s.study && 'Design reference — '+s.study,...s.notes].filter(Boolean).join('\n')}
export function guideReply(question,s){
  const q=question.toLowerCase().replace(/plummer|plumer|plumbr/g,'plumber').replace(/landscpa/g,'landscap').replace(/prcing/g,'pricing').replace(/gmae/g,'game');
  const route=location.hash.slice(2);
  if(s.route!==route){s.topic='';s.subject='';s.route=route}
  const managed=(window.PPPortfolio||[]).filter(project=>project.enabled!==false).map(project=>({id:project.id,name:project.name,industry:project.industry,decision:project.design||project.overview||'',domain:project.domain}));
  const projects=managed.length?managed:publicRows('.sales-case').map(el=>{
    const href=el.querySelector('a[href^="#/work/"]')?.getAttribute('href')||'';
    return {id:href.split('/').pop(),name:text(el,'summary b'),industry:text(el,'summary span'),decision:text(el,'.case-design')};
  }).filter(p=>p.id);
  const current=projects.find(p=>'work/'+p.id===route);
  const prev=projects.find(p=>p.name===s.study);
  const specific=projectFor(projects,q);
  const starts=publicRows('.service-starts article');
  const game=(id)=>{s.topic='game';s.subject=id;const name=id==='bug'?'Bug Storm':'Packet Run';return reply(name+(id==='bug'?' is an arcade game. Drag to move on a phone and it fires automatically.':' is a 3D runner. Steer with your finger and tap PING to dash.'),{label:'Open game',operation:'game',id},link('All games','games'))};
  if(/private|password|unpublished|chat history|my messages|customer records/.test(q))return reply('I can explain the public site. Private messages, enquiries and account records are only available through the appropriate signed-in screens.',link('Open account','account'));
  if(/easier to navigate|simpler navigation|quick browse/.test(q))return reply('Quick browse puts services and contact first and reduces homepage motion.',{label:'Open quick browse',href:'/?experience=essential#/'});
  if(/take me to my project|open my project|project workspace/.test(q))return reply('Sign in with the verified account linked to your project.',{label:'Open Client Space',href:'/client-space/'});
  if(/saved|bookmark|favourite/.test(q))return reply('Open Account and choose Saved for pages and guides. Saved briefs are under Plans. Sign in first if prompted.',link('Open account','account'));
  if(/settings|reduced motion/.test(q))return reply('You can adjust motion, sound and display preferences in Settings.',link('Open settings','settings'));
  if(/\b(?:my brief|the brief|build.*brief|use that|use this)\b/.test(q) && !/\b(?:actually|instead|change|switch|rather|replace)\b/.test(q)){if(current)s.study=current.name;return reply('Review your notes, then choose whether to add them to the planner.',review)}
  if(/mobile|phone|tablet/.test(q)){
    if(s.topic==='game')return game(s.subject);
    if(route==='lab'||s.topic==='tool'){
      const id=Object.hasOwn(tools,s.subject)?s.subject:(Object.keys(tools).find(key=>s.labFocus===key)||'wave');
      return reply(id==='wave'?'The wave instrument works with touch. Drag the Twist or Depth slider.':'The '+id+' tool has browser controls you can tap.',{label:'Open tool',operation:'tool',id},link('Explore games','games'));
    }
    const p=current||prev;if(p)return reply('Open '+p.name+' and choose Mobile above the preview to inspect the narrow layout.',link('View project','work/'+p.id),review);
  }
  if(/another|different one/.test(q)&&s.topic==='game')return game(s.subject==='bug'?'packet':'bug');
  if(/neon velocity|nightline|opencity/.test(q))return reply('This standalone browser game opens in its own view.',{label:'Open game',href:q.includes('neon')?'/neon-velocity/index.html':'/opencity/index.html'});
  if(/\b(play|playable|games?|packet run|bug storm)\b/.test(q))return game(q.includes('packet')?'packet':'bug');
  const tool=Object.keys(tools).find(id=>phrase(q,id));
  if(tool||/tool/.test(q)){const id=tool||'contrast';s.topic='tool';s.subject=id;return reply(text(toolControl(id)?.closest('.tool')||document.createElement('div'),'h3')||'Wave instrument',{label:'Open tool',operation:'tool',id})}
  if(/how much|price|pricing|cost|packages?/.test(q)){
    const packages=publicRows('.packages .package');
    const chosen=packages.find(p=>q.includes(text(p,'.lab').replace(/^\d+\s*\/\s*/,'').toLowerCase()));
    const count=q.match(/\b(five|\d+)[ -]pages?\b/);if(count)remember(s,'Page count — '+count[0]);
    return reply(chosen?text(chosen,'strong')+'. '+text(chosen,'.package-deliverables span'):'A page count alone doesn’t determine a price. The published starting points are\n'+packages.map(p=>text(p,'.lab').replace(/^\d+\s*\/\s*/,'')+' — '+text(p,'strong')).join('\n'),configure,services,review);
  }
  if(/redesign|already have|existing website|without rebuilding|ongoing care/.test(q)){
    const type=/care/.test(q)?'Ongoing website care':'Website redesign';const row=starts.find(el=>el.querySelector('[data-service-path]').dataset.servicePath===type);
    if(row){s.service=type;s.topic='redesign';return reply(text(row,'h3')+' starts with '+text(row,'p').replace(/^./,c=>c.toLowerCase())+' What’s causing the most trouble on the current site?',services,review)}
  }
  if(/which one|which service|compare services/.test(q))return reply(starts.map(el=>text(el,'h3')+' — '+text(el,'p')).join('\n\n'),services,review);
  if(/demo|working example/.test(q)){
    const ref=specific||projects.find(project=>phrase(q,project.industry))||current||prev;
    if(!ref)return reply('Choose an industry to see its website demonstration.',link('Browse demonstrations','work'));
    const href=ref.domain||studies[ref.id]?.demo;
    return reply(href?'Try the published '+ref.name+' concept.':'You can inspect the website design on its project page.',href?{label:'Open demo',href}:link('View project','work/'+ref.id));
  }
  const proposal=intake(question,q,s,projects);
  if(proposal){
    const actions=proposal.project?[link('View project','work/'+proposal.project.id)]:[];
    return reply(proposal.body,...actions,configure,review);
  }
  let p=specific||(/this|like|design|example|decision/.test(q)?current:null);
  if(/another/.test(q)&&projects.length){
    if(!prev&&!current)return reply('Another project or a game?',link('Explore work','work'),link('Explore games','games'));
    p=projects[(projects.indexOf(prev||current)+1)%projects.length];
  }
  if(p){
    s.study=p.name;s.topic='project';
    return reply(p.name+' is a demonstration concept. '+p.decision,link('View project','work/'+p.id),review);
  }
  if(/show.*(work|project|example)|portfolio/.test(q))return reply('Browse the published project studies by industry.',link('Explore work','work'),services);
  if(captureAnswer(question,q,s))return reply('I’ve added that to the brief for you to review.',review,services);
  if(/budget|must.have|we need|i need|by (march|june|christmas)|https?:\/\//.test(q)||s.topic==='redesign'&&!q.includes('?')){remember(s,question);s.topic='brief';return reply('Added to your brief for review.',review)}
  if(/contact|email/.test(q))return reply('Use the enquiry form to review your request and send it to Pavan.',contact);
  const faq=publicRows('[data-p=contact] .acc,[data-p=seo] .acc').find(el=>q.includes(text(el,'h3').toLowerCase().replace(/\?$/,'')));
  if(faq)return reply(text(faq,'.acc-in p'),link('Read more',faq.closest('[data-p]').dataset.p));
  return null;
}
