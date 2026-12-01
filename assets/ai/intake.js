const goalPatterns = [
  ['Get more quotes', /\b(?:quotes?|enquir\w*|inquir\w*|leads?|contact form|call\s?backs?)\b/],
  ['Take bookings', /\b(?:book(?:ing|ings)?|appointments?|reservations?|scheduling)\b/],
  ['Showcase my work', /\b(?:showcase|portfolio|gallery|show my work)\b/],
  ['Sell online', /\b(?:sell|checkout|online shop|e-?commerce|online store)\b/]
];
const advice = {
  'Get more quotes':'I’d explain your services and put a short enquiry form next to the information people need to decide.',
  'Take bookings':'I’d show what people can book, then give them a clear way to choose a time.',
  'Showcase my work':'I’d showcase a few examples with enough context to help visitors decide whether to get in touch.',
  'Sell online':'I’d start with a clear product catalogue and work through checkout, delivery and stock requirements with you.'
};
const aliases = {
  plumbing:/\bplumb(?:er|ers|ing)\b/, landscaping:/\b(?:landscap\w*|garden design)\b/,
  restaurant:/\b(?:restaurants?|caf[eé]s?|bistros?|dining)\b/,
  automotive:/\b(?:automotive|auto detailing|car detailing|vehicle detailing)\b/,
  'real estate':/\b(?:real estate|property agency|estate agents?)\b/
};
export function phrase(input,value){
  if(typeof value!=='string'||!value.trim())return false;
  return (' '+input.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ')+' ')
    .includes(' '+value.toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu,' ')+' ');
}
export function projectFor(projects,query){
  return projects.find(p=>phrase(query,p.id)||phrase(query,p.name));
}
export function intake(question,q,state,projects){
  const changed=q.split(/\binstead of\b|\brather than\b|[,;]\s*(?:not|no)\b|\bnot\s+(?=(?:more\s+)?(?:quotes|enquiries|inquiries|bookings|appointments)\b)/);
  const goal=goalPatterns.find(([,pattern])=>pattern.test(changed[0]))?.[0];
  const excluded=goalPatterns.find(([,pattern])=>changed.slice(1).some(part=>pattern.test(part)))?.[0];
  const business=question.match(/\b(?:i(?:’|'| a)m|(?:i|we)\s+(?:run|own|operate|have|manage)|(?:a website|a site) for)\s+(?:an?\s+)?([^,.?!—]{3,85}?)(?=\s+(?:and|but|who|looking|want|need|that|in)\b|[,?.!—]|$)/i)?.[1]?.trim() || (
    q.match(/^(plumber|landscaper|restaurant|car detailing|real estate agency)\s+(?:in\b|looking\b|wants?\b)/)?.[1]
  );
  const goalsAsked=/\b(?:want|need|looking|help|get|take|make|more|replace|switch|instead|actually)\b/.test(q);
  const goalReply=goal&&(state.awaiting||state.business||state.goal||goalsAsked);
  if(!business&&!goalReply&&!/(?:more (?:enquir|inquir|quote)|quote requests)/.test(q))return null;
  if(business){
    if(state.business && business.toLowerCase()!==state.business.toLowerCase()){
      Object.assign(state,{goal:'',excludedGoal:'',notes:[],awaiting:false});
    }
    state.business=business;
    const match=projects.find(p=>phrase(business,p.industry)&&p.industry.toLowerCase()!=='general'||aliases[p.industry?.toLowerCase()]?.test(business.toLowerCase()));
    state.study=match?.name||'';
    state.industryMatch=match?.id||'';
  }
  if(goal&&!/\b(?:already have|existing website)\b/.test(q)){
    state.goal=goal;
    state.excludedGoal=excluded&&excluded!==goal?excluded:'';
    state.awaiting=false;
  }
  const project=projects.find(p=>p.id===state.industryMatch);
  const isNew=Boolean(business);
  const matchText=project?project.name+' is a relevant demonstration concept. '+project.decision:'I haven’t published a close portfolio match for your business.';
  if(state.goal){
    const intro=isNew?matchText+' ':'I’ve updated the brief. ';
    const question=isNew&&!project?' What should visitors know before they take that step?':'';
    if(question)state.awaiting=true;
    return {body:intro+advice[state.goal]+question,project};
  }
  state.awaiting=true;
  return {body:matchText+' What’s the main thing you want visitors to do on the site?',project};
}

export function captureAnswer(question,q,state){
  if(!state.awaiting||!state.goal||q.includes('?')||q.split(/\s+/).length<3)return false;
  if(/^(?:i think|they|visitors|customers|people|we|our|the|include|show|list|add|put|make)\b/.test(q)){
    state.awaiting=false;
    if(!state.notes.includes(question)&&state.notes.length<8)state.notes.push(question);
    return true;
  }
  return false;
}
