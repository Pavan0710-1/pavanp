import {tag} from '../assets/studio/model.js';

const measures={visitors:'Daily visitors',page_views:'Page views',enquiries:'Enquiries',conversions:'Conversions',availability:'Availability (%)'};
export async function analytics(panel,project,rpc,staff,form){
  let turn=0;
  const range=tag('select'),metric=tag('select'),output=tag('div');
  for(const days of [7,30,90,366])range.add(new Option(days+' days',days));range.value='30';
  const controls=tag('div',null,'tools');
  for(const [name,select] of [['Report period',range],['Metric',metric]]){
    const label=tag('label',name);label.append(select);controls.append(label);
  }
  panel.append(controls,output);
  async function refresh(){
    const epoch=++turn;
    const rows=await rpc('client_daily',{project,days:Number(range.value)});
    if(epoch!==turn)return;
    const options=Object.keys(measures).filter(k=>rows.some(r=>r[k]!=null));
    metric.replaceChildren(...options.map(k=>new Option(measures[k],k)));metric.disabled=!options.length;
    function chart(){
      output.replaceChildren();
      if(!rows.length){output.append(tag('p','No analytics reports have been shared for this period.'));return}
      output.append(tag('p','Reported by '+[...new Set(rows.map(r=>r.source))].join(', ')));
      const k=metric.value,points=rows.filter(r=>r[k]!=null);
      if(points.length){
        const chart=tag('div',null,'report-chart');chart.setAttribute('aria-label',measures[k]+' by date');
        const peak=Math.max(1,...points.map(r=>Number(r[k])));
        for(const r of points){
          const line=tag('div'),bar=tag('span');bar.style.width=(100*Number(r[k])/peak)+'%';bar.setAttribute('aria-hidden','true');
          const track=tag('div');track.append(bar);line.append(tag('time',r.day),track,tag('strong',String(r[k])));chart.append(line);
        }output.append(chart);
      }
      for(const [field,caption] of [['popular_pages','Popular pages'],['traffic_sources','Traffic sources'],['devices','Device categories']]){
        const counts=new Map();
        for(const r of rows)for(const [label,n] of Object.entries(r[field]||{}))counts.set(label,(counts.get(label)||0)+n);
        if(counts.size){output.append(tag('h3',caption));const list=tag('ol');for(const [label,n] of [...counts].sort((a,b)=>b[1]-a[1]).slice(0,10))list.append(tag('li',label+' · '+n));output.append(list)}
      }
    }
    metric.onchange=chart;chart();
  }
  range.onchange=()=>refresh().catch(e=>output.replaceChildren(tag('p',e.message)));
  await refresh();
  if(staff){
    const fields=tag('details');fields.append(tag('summary','Import a provider report'));panel.append(fields);
    fields.append(tag('p','Import daily aggregate records from the analytics provider for this website. Entries for matching dates are replaced.'));
    form(fields,'Import report',[['Report source',{required:true,max:120}],['Daily aggregate JSON',{type:'file',accept:'.json,application/json',required:true}]],async v=>{
      const file=v['Daily aggregate JSON'];if(file.size>1000000)throw Error('Choose a report under 1 MB.');
      const records=JSON.parse(await file.text());
      if(!confirm('Import this report for the selected website and replace matching days?'))throw Error('Import cancelled.');
      await rpc('client_import_daily',{project,source_name:v['Report source'],records});
    });
  }
}
