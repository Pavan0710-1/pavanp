export const industries = {
  'Plumbing and trades': ['aquaflow','Small business website','Services, Service areas, Contact','Contact forms','Help visitors find the right service and request a quote.'],
  Landscaping: ['verdant','Small business website','Services, Gallery, Contact','Interactive galleries','Show the kind of outdoor work a customer can hire you for.'],
  'Restaurants and hospitality': ['ember','Booking website','Menu, Booking, Contact','Online bookings','Put the menu, opening details and booking path within easy reach.'],
  Automotive: ['apex','Small business website','Services, Gallery, Contact','Contact forms','Make packages easy to compare and give drivers a clear next step.'],
  'Real estate': ['estate','Professional multi-page website','Listings, About, Contact','Search and filtering','Help visitors narrow down properties before enquiring.'],
  'Retail and e-commerce': ['', 'E-commerce website','Shop, FAQ, Contact','E-commerce','Use a shop only if customers need to buy online.'],
  'Beauty and personal care': ['', 'Booking website','Services, Pricing, Booking','Online bookings','Help clients choose a treatment and find an appointment.'],
  'Professional services': ['', 'Professional multi-page website','About, Services, Contact','Contact forms','Explain expertise and make the consultation path clear.'],
  'Fitness and wellness': ['', 'Booking website','Services, Schedule, Booking','Online bookings','Let visitors find a session that suits them.'],
  'Other businesses': ['', 'Small business website','Home, Services, Contact','Contact forms','Start with the information customers need to take the next step.']
};
export const types = ['Landing page','Small business website','Professional multi-page website','E-commerce website','Booking website','Portfolio website','Custom interactive website'];
export const styles = ['Modern and minimal','Luxury and premium','Bold and creative','Corporate and professional','Cinematic and interactive','Clean and approachable'];
export const features = ['Contact forms','Online bookings','Product catalogues','E-commerce','Customer accounts','Interactive galleries','Maps and service areas','Website animations','Content management','Custom calculators','Customer dashboards','Search and filtering','Advanced custom functionality'];
export const faqs = [
  ['Who owns the website?', 'We agree on ownership, access and any third-party licences in the quote. Tell me if you need an existing host, domain or content setup kept in place.'],
  ['What happens before launch?', 'We agree on scope, review the design and test the build on mobile and desktop. The quote can cover accessibility, SEO, performance checks and a handover.'],
  ['Can I update it or get help later?', 'Ask for content management and handover in your brief. Ongoing maintenance and support can be scoped separately.'],
  ['What happens after I send my brief?', 'You’ll see a receipt when the request is stored. Pavan can reply by email to clarify scope or arrange a consultation before providing a formal quote.']
];
const price = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1000000;
export const aud = amount => new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD',maximumFractionDigits:2}).format(amount);
export function estimate(rules, {type,style,pages,features,service}) {
  const base = rules?.base?.[type];
  if (rules?.enabled !== true || !price(base) || !base || service === 'Ongoing website care') return null;
  const extras = Math.max(0,pages-1);
  const rows = [[type,base],[style,rules.styles?.[style]]];
  if (extras) rows.push([extras+' additional pages',price(rules.page) ? extras*rules.page : undefined]);
  for (const feature of features) rows.push([feature,rules.features?.[feature]]);
  if (rows.some(([,amount])=>!Number.isFinite(amount)||amount<0)) return null;
  return {rows,total:Math.round(rows.reduce((sum,[,amount])=>sum+amount,0)*100)/100};
}
