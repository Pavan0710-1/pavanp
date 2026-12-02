import {request} from '../assets/studio/model.js';
import {widget} from './widget.js';
const root=document.querySelector('#widget'),query=new URLSearchParams(location.search);
const target=query.get('id'),v=Number(query.get('v'));
const rpc=(name,args)=>request('/rest/v1/rpc/connect_'+name,{method:'POST',body:JSON.stringify({target,v,...args})});
try {
  if(!/^[\da-f-]{36}$/i.test(target)||v!==1)throw Error('This widget link is invalid or incompatible.');
  const embedding_origin=window.parent!==window && document.referrer?new URL(document.referrer).origin:'';
  const config=await rpc('open',{embedding_origin});
  widget(root,config,{
    slots:(service,worker,day)=>rpc('slots',{service,worker,day}),
    submit:(data,request_id,trap)=>rpc('submit',{expected:config.revision,request_id,data,trap})
  });
}catch(error){root.textContent='Widget unavailable. '+error.message}
