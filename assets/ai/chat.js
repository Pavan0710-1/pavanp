const launch = document.querySelector('#ai-launch');
const dialog = document.querySelector('#project-ai');

if (!new URLSearchParams(location.search).has('studio-preview') && typeof dialog?.showModal==='function') {
  mountChat();
}

function mountChat() {
  const activate = dialog.querySelector('#ai-activate');
  const setup = dialog.querySelector('#ai-setup');
  const status = dialog.querySelector('#ai-status');
  const form = dialog.querySelector('#ai-form');
  const input = dialog.querySelector('#ai-question');
  const send = dialog.querySelector('#ai-send');
  const stop = dialog.querySelector('#ai-stop');
  const reset = dialog.querySelector('#ai-reset');
  const log = dialog.querySelector('#ai-log');
  const draft = dialog.querySelector('#ai-draft');
  const scroll = dialog.querySelector('.ai-scroll');
  const promptButtons = [...dialog.querySelectorAll('[data-ai-question]')];

  let model;
  let activeReply;
  let turns = [];

  function message(role, content) {
    const row = document.createElement('li');
    row.className = 'ai-message';
    row.dataset.role = role;
    const label = document.createElement('b');
    label.textContent = role==='user' ? 'You' : 'PAVANP AI';
    const body = document.createElement('p');
    body.textContent = content;
    row.append(label,body);
    log.append(row);
    scroll.scrollTop = scroll.scrollHeight;
  }

  function setBusy(busy) {
    send.disabled = busy;
    input.readOnly = busy;
    reset.disabled = busy;
    stop.hidden = !busy;
    for (const button of promptButtons) button.disabled = busy;
  }

  launch.hidden = false;
  launch.onclick = () => {
    dialog.showModal();
    (model ? input : dialog.querySelector('#ai-close')).focus();
  };
  dialog.querySelector('#ai-close').onclick = () => dialog.close();
  dialog.addEventListener('close',()=>{
    activeReply?.abort();
    if (launch.getClientRects().length) launch.focus();
  });
  dialog.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>dialog.close()));

  activate.onclick = async () => {
    activate.disabled = true;
    let lastProgress;
    status.textContent = 'Preparing the local AI model…';
    try {
      const {loadProjectModel} = await import('./model.js');
      model = await loadProjectModel(percent=>{
        if (lastProgress===percent || (percent!==null && percent<100 && percent%10!==0)) return;
        lastProgress = percent;
        status.textContent = percent===null ? 'Downloading the model…' :
          percent>=100 ? 'Starting the AI model…' : 'Downloading the model · '+percent+'%';
      });
      setup.hidden = true;
      form.hidden = false;
      reset.hidden = false;
      status.textContent = 'Ready. Messages stay in this tab.';
      if (dialog.open) input.focus();
    } catch (error) {
      status.textContent = 'The AI model couldn’t start. Try again on a stable connection, or use the project planner.';
      activate.textContent = 'Retry download';
    } finally { activate.disabled = false; }
  };

  for (const button of promptButtons) button.onclick = () => {
    input.value = button.dataset.aiQuestion;
    form.requestSubmit();
  };
  reset.onclick = () => {
    turns = [];
    log.replaceChildren();
    status.textContent = 'Conversation cleared.';
    input.value = '';
    input.focus();
  };
  stop.onclick = () => activeReply?.abort();

  form.onsubmit = async event => {
    event.preventDefault();
    const question = input.value.trim();
    if (!model || !question || activeReply) return;
    const controller = new AbortController();
    activeReply = controller;
    setBusy(true);
    input.value = '';
    message('user',question);
    status.textContent = 'Generating on this device…';
    const request = [...turns,{role:'user',content:question}];
    let partial = '';
    let frame = 0;
    try {
      const answer = await model.reply(request,controller.signal,text=>{
        partial = text;
        if (frame) return;
        frame = requestAnimationFrame(()=>{
          frame = 0;
          draft.hidden = false;
          draft.textContent = partial;
          scroll.scrollTop = scroll.scrollHeight;
        });
      });
      if (controller.signal.aborted) {
        if (partial.trim()) message('assistant',partial.trim());
        status.textContent = 'Reply stopped.';
      } else if (answer.trim()) {
        message('assistant',answer.trim());
        turns = [...request,{role:'assistant',content:answer.trim()}].slice(-4);
        status.textContent = 'Reply ready.';
      } else status.textContent = 'The model returned an empty reply. Try rephrasing your question.';
    } catch {
      if (controller.signal.aborted) status.textContent = 'Reply stopped.';
      else {
        input.value = question;
        status.textContent = 'Couldn’t generate that reply. Try a shorter question or start a new chat.';
      }
    } finally {
      cancelAnimationFrame(frame);
      draft.hidden = true;
      draft.textContent = '';
      activeReply = undefined;
      setBusy(false);
      if (dialog.open && (document.activeElement===stop || document.activeElement===document.body)) input.focus();
    }
  };
}
