export const extensions = {
  form: ['Forms & enquiries','Contact forms, service enquiries, questionnaires and feedback with conditional, multi-step questions.'],
  booking: ['Appointment bookings','Service durations, staff calendars and appointment requests with conflict checks.'],
  calculator: ['Quotation calculators','Indicative AUD estimates from quantities, measurements, extras and configured prices.']
};
export const planned = ['Frequently asked questions','Interactive galleries','Product catalogues','Website announcements','Business opening hours','Service area checkers','Analytics','Customer communication','Business integrations'];
export const theme = {accent:'#29594c',mode:'light',font:'system',button:'solid',radius:10,border:1,spacing:'comfortable',layout:'wide',position:'center'};
const field = (id,label,type='text',step=1) => ({id,label,type,step,required:true});
const forms = {
  Contact:[field('name','Your name'),field('email','Email','email'),field('message','How can we help?','long')],
  'Quote request':[field('email','Email','email'),field('scope','Describe your project','long',2)],
  Questionnaire:[{...field('returning','Have you worked with us before?','select'),options:['Yes','No']},{...field('details','Tell us about your previous project','long',2),when:{field:'returning',equals:'Yes'}}],
  'Service enquiry':[field('service','Which service do you need?'),field('email','Contact email','email')],
  Feedback:[field('experience','How was your experience?','long')]
};
const industries = {Plumbing:['Call-out','Labour hours','Additional fixture'],Landscaping:['Site preparation','Area (m²)','Planting'],Automotive:['Inspection','Labour hours','Detailing'],Beauty:['Consultation','Treatment','Add-on'],General:['Service','Units','Optional extra']};
export const templates = {form:Object.keys(forms),booking:['Service business'],calculator:Object.keys(industries)};
export function defaults(kind,name=templates[kind][0]) {
  const c={theme:{...theme},title:name,confirmation:'Thank you. Your request has been received.'};
  if(kind==='form') c.fields=structuredClone(forms[name]);
  if(kind==='booking') Object.assign(c,{title:'Book an appointment',zone:'Australia/Sydney',limit:8,closed:[],items:[{id:'consult',label:'Consultation',minutes:30}],staff:[{id:'team',label:'Team',days:[1,2,3,4,5],open:'09:00',close:'17:00'}]});
  if(kind==='calculator') Object.assign(c,{title:name+' estimate',minimum:0,discount:0,items:industries[name].map((label,i)=>({id:'item'+(i+1),label,cents:0}))});
  return c;
}
export const aud = cents => new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(cents/100);
export function estimate(c,quantities) {
  let total=0;
  for(const item of c.items){
    const raw=String(quantities[item.id] || '0');
    if(!/^\d{1,4}(\.\d{1,3})?$/.test(raw)) throw Error('Enter a quantity from 0 to 9999.999.');
    const [whole,fraction='']=raw.split('.');
    const units=Number(whole)*1000+Number(fraction.padEnd(3,'0'));
    total+=Math.floor((units*item.cents+500)/1000);
  }
  return Math.max(c.minimum,Math.floor((total*(100-c.discount)+50)/100));
}
