import {request,tag} from './model.js';

const date = new Intl.DateTimeFormat('en-AU',{dateStyle:'medium',timeZone:'Australia/Sydney'});
const pageSize = 25;

export function showProjectUpdates(container, token) {
  const status = tag('p','Loading project updates…','mut');
  status.setAttribute('role','status');
  const results = tag('div');
  container.replaceChildren(tag('h3','Project updates'),status,results);
  let loading = false;
  const rpc = (name, values) => request('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(values)},token);
  function action(label, run, disabled = false) {
    const button = tag('button',label,'cta');
    button.type = 'button';
    button.disabled = disabled;
    button.onclick = run;
    return button;
  }
  async function load(offset = 0, notice) {
    if (loading || !container.isConnected) return;
    loading = true;
    status.textContent = 'Loading project updates…';
    try {
      if (notice && !await rpc('crm_mark_notice',{notice})) throw Error('This update is no longer available.');
      const rows = await rpc('crm_my_notices',{page_offset:offset});
      if (!container.isConnected) return;
      const updates = tag('ul',null,'list');
      for (const row of rows.slice(0,pageSize)) {
        const item = tag('li',null,'sl');
        const body = tag('div');
        body.style.overflowWrap = 'anywhere';
        const text = tag('p',row.body);
        text.style.whiteSpace = 'pre-wrap';
        body.append(tag('strong',row.title),tag('small',date.format(new Date(row.created_at))+(row.read_at?'':' · Unread')),text);
        item.append(body);
        if (!row.read_at) item.append(action('Mark as read',()=>load(offset,row.id)));
        updates.append(item);
      }
      const controls = tag('div',null,'tabs');
      controls.append(action('Previous page',()=>load(Math.max(0,offset-pageSize)),offset===0),
        action('Next page',()=>load(offset+pageSize),rows.length<=pageSize),action('Refresh',()=>load(0)));
      results.replaceChildren(updates,controls);
      status.textContent = !rows.length?'No project updates yet.':notice?'Update marked as read.':'';
    } catch (error) {
      if (!container.isConnected) return;
      const unavailable = error.status===404 || error.code==='PGRST202';
      status.textContent = unavailable?'Project updates are currently unavailable.':error.message || 'Could not load project updates.';
      if (!unavailable && !results.childElementCount) results.append(action('Try again',()=>load(offset)));
    } finally { loading = false; }
  }
  return load();
}
