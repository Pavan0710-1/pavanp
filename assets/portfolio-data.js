export const portfolioDefaults = [
  {
    id:'aquaflow',name:'AquaFlow Plumbing',industry:'Plumbing',businessType:'Local business',tone:'aqua',style:'Modern',palette:'Ocean blue',featured:true,enabled:true,
    domain:'https://plumbing.pavanp.me',desktopMedia:'/assets/studies/plumbing-desktop.webp',phoneMedia:'/assets/studies/plumbing-phone.webp',
    overview:'A service-led website concept for a Western Sydney plumbing business, designed to help people find the right service and request help quickly.',
    design:'A high-trust green and warm-neutral system uses plain language, visible emergency pathways and a strong quote action without making the page feel alarmist.',
    features:'Service finder\nQuote and callback journey\nService-area content\nEmergency guidance\nResponsive navigation',
    technology:'Semantic HTML\nResponsive CSS\nProgressive JavaScript\nStructured data\nOptimised WebP media'
  },
  {
    id:'verdant',name:'VERDANT Landscaping',industry:'Landscaping',businessType:'Local business',tone:'verdant',style:'Minimal',palette:'Forest green',featured:true,enabled:true,
    domain:'https://landscaping.pavanp.me',desktopMedia:'/assets/studies/landscaping-desktop.webp',phoneMedia:'/assets/studies/landscaping-phone.webp',
    overview:'An editorial landscape design concept that lets planting, materials and outdoor spaces lead the customer journey.',
    design:'Layered serif typography and full-bleed garden photography create a calm, tactile identity while service and consultation paths remain easy to find.',
    features:'Project gallery\nLandscape service stories\nConsultation pathway\nResponsive editorial layout\nReduced-motion support',
    technology:'Static site generation\nSemantic HTML\nResponsive CSS\nVanilla JavaScript\nLocal variable fonts'
  },
  {
    id:'ember',name:'EMBER Restaurant',industry:'Restaurant',businessType:'Hospitality',tone:'ember',style:'Luxury',palette:'Warm neutral',featured:true,enabled:true,
    domain:'https://ember.pavanp.me',desktopMedia:'/assets/studies/ember-desktop.webp',phoneMedia:'/assets/studies/ember-phone.webp',
    overview:'A firelit restaurant concept built around menu discovery, atmosphere, reservations and practical visit information.',
    design:'Deep charcoal, copper accents and close food photography create a cinematic dining mood while clear menu and booking actions keep it useful.',
    features:'Menu and drinks browsing\nReservation journey\nSeasonal dining content\nEvents and vouchers\nMobile-first visit information',
    technology:'Astro static build\nGSAP motion\nLenis scrolling\nAccessible components\nOptimised responsive media'
  },
  {
    id:'apex',name:'APEX Auto',industry:'Automotive',businessType:'Local business',tone:'apex',style:'Bold',palette:'Signal lime',featured:true,enabled:true,
    domain:'https://apex.pavanp.me',desktopMedia:'/assets/studies/apex-desktop.webp',phoneMedia:'/assets/studies/apex-phone.webp',
    overview:'A premium automotive detailing concept that turns visual craft into clear service, package and quote pathways.',
    design:'Condensed type, precise red accents and a photographic vehicle stage create campaign energy without hiding practical detailing information.',
    features:'Service and package explorer\nInteractive vehicle showcase\nQuote pathway\nProject gallery\nAdaptive motion',
    technology:'Vite\nThree.js\nGSAP\nLenis\nResponsive WebGL fallback'
  },
  {
    id:'estate',name:'ESTATE Real Estate',industry:'Real estate',businessType:'Professional services',tone:'estate',style:'Luxury',palette:'Warm neutral',featured:true,enabled:true,
    domain:'https://estate.pavanp.me',desktopMedia:'/assets/studies/estate-desktop.webp',phoneMedia:'/assets/studies/estate-phone.webp',
    overview:'A property website concept for exploring homes, suburbs and inspections through a considered editorial experience.',
    design:'Bodoni typography, warm architectural imagery and restrained green details make listings feel curated while search, saving and inspection tools stay familiar.',
    features:'Property and suburb search\nSaved listings and comparison\nInspection booking demonstration\nAgent and appraisal journeys\nInteractive property tour',
    technology:'Vite\nThree.js\nGSAP\nStructured listing data\nResponsive WebP media'
  }
];

export const portfolioRecord = () => ({
  id:'demonstration-'+crypto.randomUUID().slice(0,8),name:'New demonstration website',industry:'General',businessType:'Local business',tone:'aqua',style:'Modern',palette:'Ocean blue',
  featured:false,enabled:false,domain:'',desktopMedia:'',phoneMedia:'',overview:'',design:'',features:'',technology:''
});

export function cleanPortfolio(value){
  const source=Array.isArray(value)?value:portfolioDefaults;
  const seen=new Set();
  return source.slice(0,40).map((item,index)=>{
    const fallback=portfolioDefaults.find(project=>project.id===item?.id)||{};
    const id=String(item?.id||fallback.id||'project-'+index).toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-|-$/g,'').slice(0,64)||'project-'+index;
    if(seen.has(id))return null;seen.add(id);
    return {...fallback,...item,id,enabled:item?.enabled!==false,featured:Boolean(item?.featured)};
  }).filter(Boolean);
}
