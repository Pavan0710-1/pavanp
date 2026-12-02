import {tag} from '../assets/studio/model.js';

export function backupsWorkspace({site,root,backups,revision,api,status}){
  const panel=tag('section');root.append(panel);
  panel.append(tag('h2','Content backups'),tag('p','A snapshot keeps the saved content and its media references. Original media files remain in storage. Restoring creates a draft for review.'));
  const actions=tag('div',null,'web-actions');
  panel.append(actions);
  const versions=backups.filter(row=>row.site_id===site.id);
  if(!revision)panel.append(tag('p','Save a draft in the editor before taking a snapshot.'));
  const pick=tag('select');pick.setAttribute('aria-label','Saved content backup');
  for(const row of versions)pick.add(new Option('Revision '+row.revision+' · '+new Date(row.created_at).toLocaleString('en-AU'),row.revision));
  function run(label,callback,disabled){
    const button=tag('button',label);button.type='button';button.disabled=disabled;
    button.onclick=async()=>{
      actions.inert=true;
      try{await callback()}catch(error){status(error.message)}finally{actions.inert=false}
    };actions.append(button);
  }
  function rpc(name,body){return api('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(body)})}
  run('Back up saved draft',async()=>{
    await rpc('studio_backup_website',{site:site.id,expected:revision});
    location.reload();
  },!revision||versions.some(row=>row.revision===revision));
  if(!versions.length){panel.append(tag('p','No saved snapshots for this website.'));return}
  actions.append(pick);
  run('Restore selected backup to draft',async()=>{
    if(!confirm('Replace the saved draft for '+site.name+' with revision '+pick.value+'?'))return;
    revision=await rpc('studio_restore_website_backup',{site:site.id,source_revision:Number(pick.value),expected:revision});
    panel.remove();
    backupsWorkspace({site,root,backups,revision,api,status}).focus();
    status('Restored backup '+pick.value+' to draft revision '+revision+' for '+site.name+'. Review it in the editor before publishing.');
  },site.category==='Archived');
  run('Download backup',async()=>{
    const [row]=await api('/rest/v1/studio_website_backups?select=document&site_id=eq.'+site.id+'&revision=eq.'+Number(pick.value));
    downloadContent(site,row.document,Number(pick.value));
  },false);
  return pick;
}

export function downloadContent(site,document,revision){
  const data={format:'pavanp-site-content-v1',siteId:site.id,adapter:site.adapter,revision,document};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=tag('a');a.href=url;a.download='website-'+site.id+'-r'+revision+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function readBackup(data,site){
  if(data?.format!=='pavanp-site-content-v1'||data.siteId!==site.id||data.adapter!==site.adapter)
    throw Error('Choose a content backup exported for '+site.name+'.');
  return data.document;
}
