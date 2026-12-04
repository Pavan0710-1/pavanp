import { base, key, tag, request } from "../assets/studio/model.js";

const $ = (selector) => document.querySelector(selector);
const content = $("#content"),
  nav = $('nav[aria-label="Client workspace"]'),
  picker = $("#projects"),
  status = $("#status");
const params = new URLSearchParams(location.search);
const studio = location.pathname.startsWith("/studio-admin/");
const readOnly = studio && params.has("view");
const staff = studio && !readOnly;
const sections = {
  Project: ['Overview','Timeline','Brief','Quotations','Invoices','Design review'],
  'Website and files': ['Documents','Delivery','Website','Extensions','Intelligence','Care'],
  'Communication': ['Messages','Support','Notifications','Search'],
};
const tabs=Object.values(sections).flat();
const briefKeys = [
  "Business information",
  "Website requirements",
  "Preferred styles",
  "Existing website",
  "Services and products",
  "Contact details",
  "Website content",
];
const financial = ["Quotation", "Invoice", "Agreement", "Payment record"];
let projects = [],
  project,
  entries = [],
  intake,
  tab = ({care:"Care",support:"Support",review:"Design review",delivery:"Delivery",quotes:"Quotations",brief:"Brief"})[params.get("section")] || tabs.find(name=>name.toLowerCase()===params.get("section")) || "Overview",
  epoch = 0,
  dirty = false,
  customers = [],
  sites = [],
  notices = [];
function session() {
  try {
    const s = JSON.parse(
      localStorage.getItem("pp-session") ||
        sessionStorage.getItem("pp-session") ||
        "null",
    );
    return s?.access && s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}
const account = session()?.id;
const invitationKey = 'pp-client-invitation';
if (!studio) {
  const invitation = new URLSearchParams(location.hash.slice(1)).get('invite');
  if (invitation) {
    sessionStorage.setItem(invitationKey, invitation);
    history.replaceState(null, '', location.pathname + location.search);
  }
}
function token() {
  const s = session();
  if (!s || s.id !== account) {
    content.replaceChildren();
    throw Error("Session ended. Sign in again through your PAVANP account.");
  }
  return s.access;
}
const api = (path, options) => request(path, options, token());
const read = (table, query) => api("/rest/v1/" + table + "?" + query);
const rpc = (name, data) =>
  api("/rest/v1/rpc/" + name, { method: "POST", body: JSON.stringify(data) });
const write = (table, data, filter = "") =>
  api("/rest/v1/" + table + filter, {
    method: filter ? "PATCH" : "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(data),
  });
function link(label, url) {
  const a = tag("a", label);
  a.href = url;
  return a;
}
function external(label, value) {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:") return tag("span", "Address unavailable");
    const a = link(label, u.href);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  } catch {
    return tag("span", "Address unavailable");
  }
}
function card(title, parent = content) {
  const s = tag("section", null, "card");
  s.append(tag("h2", title));
  parent.append(s);
  return s;
}
function button(label, fn) {
  const b = tag("button", label);
  b.type = "button";
  b.onclick = () => run(fn, b);
  return b;
}
function fail(e) {
  delete content.dataset.loading;
  status.textContent = ["PGRST205", "PGRST202", "42P01"].includes(e.code)
    ? "Client Space is awaiting database activation. Contact PAVANP for access."
    : e.message;
  if (["PGRST205", "PGRST202", "42P01"].includes(e.code)) {
    status.append(" ", studio ? link("Activation guide", "https://github.com/Pavan0710-1/pavanp/blob/main/supabase/README.md#activate-the-portal") : link("Contact PAVANP", "/#/contact"));
  }
}
async function run(fn, el) {
  if (el?.disabled) return;
  if (el) el.disabled = true;
  try {
    await fn();
  } catch (e) {
    fail(e);
  } finally {
    if (el) el.disabled = false;
  }
}
function form(parent, label, spec, send) {
  const f = tag("form"),
    fields = {};
  for (const [name, options = {}] of spec) {
    const l = tag("label", name),
      el = tag(
        options.choices ? "select" : options.multi ? "textarea" : "input",
      );
    el.setAttribute("aria-label", name);
    if (options.choices)
      for (const value of options.choices) {
        const [text, id] = Array.isArray(value) ? value : [value, value];
        el.add(new Option(text, id));
      }
    else if (el.tagName === "INPUT") el.type = options.type || "text";
    if (options.accept) el.accept = options.accept;
    if (options.max) el.maxLength = options.max;
    if (options.type==="number"){el.min=0;el.max=100;el.step=1}
    el.required = !!options.required;
    el.value = options.value ?? el.value;
    l.append(el);
    f.append(l);
    fields[name] = el;
  }
  const save = tag("button", label, "primary");
  save.type = "submit";
  f.append(save);
  f.oninput = () => {
    dirty = true;
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    if (save.disabled) return;
    run(async () => {
      const values = Object.fromEntries(
        Object.entries(fields).map(([k, v]) => [
          k,
          v.type === "file" ? v.files[0] : v.value.trim(),
        ]),
      );
      f.inert = true;
      nav.inert = true;
      picker.disabled = true;
      const jump=$('.workspace-picker');if(jump)jump.disabled=true;
      try {
        await send(values);
        dirty = false;
        await load();
        status.textContent =
          "Saved to " + (project?.title || "Client Space") + ".";
      } finally {
        f.inert = false;
        nav.inert = false;
        picker.disabled = false;
        if(jump)jump.disabled=false;
      }
    }, save);
  };
  parent.append(f);
  return f;
}
function canLeave() {
  if (!dirty || confirm("Leave without saving your changes?")) {
    dirty = false;
    return true;
  }
  return false;
}
addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});
function navigate(next) {
  if (canLeave()) {
    tab = next;
    updateAddress();
    run(load);
  }
}
function record(e, parent) {
  const item = tag("article", null, "record");
  item.append(
    tag("strong", e.title),
    tag(
      "time",
      e.kind + " · " + new Date(e.created_at).toLocaleString("en-AU"),
    ),
  );
  if (e.body) item.append(tag("p", e.body));
  if (e.due_on) item.append(tag("small", "Scheduled " + e.due_on));
  parent.append(item);
  return item;
}
const projectRows = (kind) => entries.filter((e) => e.kind === kind);
function rows(list, parent, empty) {
  if (!list.length) parent.append(tag("p", empty, "muted"));
  return list.map((e) => record(e, parent));
}
function post(category, heading, detail = "", extra = {}) {
  return rpc("client_post", {
    project: project.id,
    category,
    heading,
    detail,
    ...extra,
  });
}
function addEntry(parent, label, category, initial = []) {
  form(
    parent,
    label,
    [
      ["Title", { required: true, max: 200 }],
      ["Details", { multi: true }],
      ...initial,
    ],
    (v) =>
      post(category, v.Title, v.Details, {
        due: v.Date || null,
        preview_url: v["Preview URL"] || "",
      }),
  );
}
async function dashboard() {
  const hero = tag("section", null, "hero");
  content.append(hero);
  if (project.logo) {
    const img = tag("img");
    img.className = "logo";
    img.alt = project.business || "Business logo";
    img.referrerPolicy = "no-referrer";
    img.src = project.logo;
    hero.append(img);
  }
  hero.append(
    tag("span", project.business || "Website project", "eyebrow"),
    tag("h1", project.title),
    tag(
      "p",
      project.stage + (project.due_on ? " · Target " + new Intl.DateTimeFormat("en-AU",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(project.due_on+"T00:00:00Z")) : ""),
    ),
  );
  if (project.progress != null) {
    const p = tag("progress");
    p.max = 100;
    p.value = project.progress;
    p.setAttribute("aria-label", "Project completion");
    const dial=tag('div',null,'progress-dial');
    dial.style.setProperty('--completion',p.position*100+'%');
    dial.append(tag('strong',p.value+'%'),tag('small','Complete'),p);hero.append(dial);
  }
  const grid = tag("div", null, "grid project-grid");
  content.append(grid);
  const open = projectRows("Preview").filter(
    (e) => !entries.some((a) => a.kind === "Approval" && a.parent_id === e.id),
  );
  const completedBrief=briefKeys.filter(k=>intake?.answers?.[k]).length;
  const next=tag('section',null,'project-next');
  next.append(tag('small',staff?'Project actions':'Your next step'));
  if(staff){
    next.append(tag('h2','Manage this project'));
    const tools=tag('div',null,'tools');
    for(const [label,section] of [['Invite customer','Manage project'],['Share an update','Timeline'],['Share a design','Design review'],['Share a document','Documents'],['Create quotation','Quotations'],['Assign website','Manage project']]){
      tools.append(button(label,async()=>{
        if(!canLeave())return;tab=section;updateAddress();await load();
        if(label==='Invite customer')document.querySelector('#account-access')?.scrollIntoView({block:'start'});
        if(label==='Share an update')Array.from(content.querySelectorAll('button')).find(b=>b.textContent==='Share update')?.closest('form')?.scrollIntoView();
      }));
    }
    tools.append(link('Preview customer portal','?'+new URLSearchParams({customer:project.customer_id,project:project.id,view:1})));
    next.append(tools);
  }else{
    const [title,description,action,section]=open.length?['Your design is ready to review',open[0].title,'Open design review','Design review']:
      completedBrief<briefKeys.length?['Tell us about your business',completedBrief+' of '+briefKeys.length+' brief sections complete.','Continue your brief','Brief']:
      project.launched_on?['Review your website handover','Find your handover, files and support in your project.','Open delivery','Delivery']:
      ['Follow your project','See the latest shared milestones and project updates.','View timeline','Timeline'];
    next.append(tag('h2',title),tag('p',description),button(action,()=>navigate(section)));
  }
  grid.before(next);
  const review = card("Awaiting approval", grid);
  rows(open.slice(0, 2), review, "No designs awaiting approval.");
  if (open.length)
    review.append(button("Review designs", () => navigate("Design review")));
  rows(
    entries
      .filter(
        (e) =>
          ["Meeting", "Milestone"].includes(e.kind) &&
          e.due_on &&
          e.due_on >= new Date().toLocaleDateString("en-CA") &&
          !entries.some((x) => x.kind === "Completed" && x.parent_id === e.id),
      )
      .sort((a, b) => a.due_on.localeCompare(b.due_on))
      .slice(0, 3),
    card("Coming up", grid),
    "No upcoming dates shared.",
  );
  rows(
    projectRows("Document").slice(0, 2),
    card("Recent documents", grid),
    "No documents shared.",
  );
  const briefCard = card("Onboarding", grid);
  briefCard.append(tag("p", briefKeys.filter(k => intake?.answers?.[k]).length + " of " + briefKeys.length + " sections complete"), button("Open brief", () => navigate("Brief")));
  const delivery = card(project.website_id?"Website & maintenance":"Preparing for launch", grid);
  delivery.append(tag("strong",project.launched_on ? "Launched " + project.launched_on : "Launch date to be confirmed"),tag("p", project.maintenance || (project.website_id?"Maintenance arrangements will appear here when shared.":"Your website link and handover details will appear here when your studio connects the site.")), button("Website details", () => navigate("Website")));
  if (projectRows("Preview").length) {
    const latest = projectRows("Preview")[0];
    card("Latest preview", grid).append(tag("strong", latest.title), external("Open preview ↗", latest.url));
  }
  const inbox = card("Latest conversation", grid),
    id = project.id;
  rows(
    entries.slice(0, 5),
    card("Recent project activity"),
    "Your studio updates will appear here.",
  );
  const recent = await rpc("client_messages", { project: id });
  const latest = recent?.at(-1);
  inbox.append(
    tag(
      "p",
      latest?.text ||
        (recent
          ? "No project messages yet."
          : "Project messaging is unavailable."),
    ),
    button("Open messages", () => navigate("Messages")),
  );
}
function timeline() {
  for (const e of entries
    .filter((e) =>
      ["Meeting", "Update", "Milestone", "Completed"].includes(e.kind),
    )
    .reverse()) {
    const r = record(e, content);
    if (
      staff &&
      e.kind === "Milestone" &&
      !entries.some((x) => x.parent_id === e.id && x.kind === "Completed")
    )
      r.append(
        button("Complete milestone", async () => {
          await post("Completed", e.title, "", { parent: e.id });
          await load();
        }),
      );
  }
  if (!content.querySelector("article"))
    content.append(tag("p", "No milestones or updates have been shared."));
  if (staff)
    for (const kind of ["Milestone", "Meeting", "Update"])
      addEntry(
        card("Add " + kind.toLowerCase()),
        "Share " + kind.toLowerCase(),
        kind,
        kind === "Update" ? [] : [["Date", { type: "date", required: true }]],
      );
}
function review() {
  if (staff)
    addEntry(card("Share a version"), "Request review", "Preview", [
      ["Preview URL", { type: "url", required: true }],
    ]);
  const versions = projectRows("Preview");
  if (!versions.length) {
    content.append(tag("p", "Your shared design versions will appear here."));
    return;
  }
  function display(e, parent) {
    const r = record(e, parent);
    r.append(external("Open preview in a new tab ↗", e.url));
    const tools = tag("div", null, "tools");
    r.append(tag("p","If embedding is unavailable, open the preview in a new tab and record feedback here.","muted"),tools);
    let frame, viewport;
    const wrapper = tag("div", null, "preview-frame");
    r.append(wrapper);
    for (const [mode, width] of [
      ["Desktop", "100%"],
      ["Tablet", "768px"],
      ["Phone", "390px"],
    ])
      tools.append(
        button(mode, () => {
          if (!frame) {
            frame = tag("iframe");
            frame.title = e.title + " preview";
            frame.setAttribute("sandbox", "allow-scripts");
            frame.referrerPolicy = "no-referrer";
            frame.src = external("", e.url).href;
            wrapper.append(frame);
          }
          viewport = mode;
          for(const choice of tools.querySelectorAll('button'))if(['Desktop','Tablet','Phone'].includes(choice.textContent))choice.setAttribute('aria-pressed',String(choice.textContent===mode));
          wrapper.style.width = width;
          wrapper.querySelectorAll(".saved-pin").forEach(marker=>marker.remove());
          for (const note of entries.filter(row=>row.parent_id===e.id && row.viewport===mode && row.pin_x!=null)) {
            const marker=tag("button","+","saved-pin");
            marker.type="button"; marker.title=note.body; marker.setAttribute("aria-label","Feedback: "+note.body);
            marker.style.left=note.pin_x+"%"; marker.style.top=note.pin_y+"%";
            marker.onclick=()=>{const shared=card("Pinned feedback",r);shared.append(tag("p",note.body));shared.scrollIntoView({block:"nearest"})};
            wrapper.append(marker);
          }
        }),
      );
    if (!studio)
      tools.append(
        button("Pin feedback", () => {
          if (!frame) throw Error("Choose a preview size first.");
          wrapper.querySelector(".pin-layer")?.remove();
          const pin = tag(
            "button",
            "Select a point on the preview",
            "pin-layer",
          );
          pin.type = "button";
          wrapper.append(pin);
          pin.focus();
          pin.onkeydown = (ev) => {
            if (ev.key === "Escape") pin.remove();
          };
          pin.onclick = (ev) => {
            const box = pin.getBoundingClientRect(),
              x = ev.detail
                ? Math.round(((ev.clientX - box.left) / box.width) * 100)
                : 50,
              y = ev.detail
                ? Math.round(((ev.clientY - box.top) / box.height) * 100)
                : 50;
            const modeAtSelection = viewport;
            pin.remove();
            form(
              r,
              "Save pinned feedback",
              [["Comment", { multi: true, required: true }]],
              (v) => rpc("client_pin",{project:project.id,preview:e.id,comment:v.Comment,screen:modeAtSelection,x,y}),
            );
          };
        }),
      );
    return r;
  }
  const select = tag("select");
  select.setAttribute("aria-label", "Design version");
  versions.forEach((e) =>
    select.add(
      new Option(
        e.title + " · " + new Date(e.created_at).toLocaleDateString(),
        e.id,
      ),
    ),
  );
  const gallery=tag('div',null,'version-gallery');
  versions.forEach((item,index)=>{
    const chosen=button(item.title,()=>{
      if(select.value!==item.id&&canLeave()){select.value=item.id;draw()}
    });
    chosen.dataset.version=item.id;
    chosen.prepend(tag('small','Version '+(versions.length-index)));
    const approved=entries.some(entry=>entry.parent_id===item.id&&entry.kind==='Approval');
    chosen.append(tag('small',approved?'Approved':'Open for review'));gallery.append(chosen);
  });
  content.append(gallery,select);
  const group = tag("div");
  content.append(group);
  function draw() {
    const e = versions.find((v) => v.id === select.value);
    group.dataset.previous=select.value;
    for(const item of gallery.children)item.setAttribute('aria-pressed',String(item.dataset.version===select.value));
    group.replaceChildren();
    const r = display(e, group);
    if (versions.length > 1) {
      const compare = tag("select");
      compare.setAttribute("aria-label","Compare with a version");
      compare.add(new Option("Choose a comparison version",""));
      for(const other of versions.filter(v=>v.id!==e.id))compare.add(new Option(other.title,other.id));
      const comparison = tag("section",null,"comparison");
      compare.onchange=()=>{
        comparison.replaceChildren();
        const other=versions.find(v=>v.id===compare.value);
        if(other)display(other,comparison);
      };
      r.append(compare,comparison);
    }
    rows(
      entries.filter((x) => x.parent_id === e.id).reverse(),
      r,
      "No feedback recorded.",
    );
    if (!readOnly && !staff) {
      form(
        r,
        "Submit review",
        [
          [
            "Decision",
            {
              choices: [
                "Feedback",
                "Change request",
                ...(entries.some(
                  (x) => x.parent_id === e.id && x.kind === "Approval",
                )
                  ? []
                  : ["Approval"]),
              ],
            },
          ],
          ["Review notes", { multi: true }],
        ],
        (v) => {
          if (v.Decision === "Approval" && !confirm("Approve " + e.title + "?"))
            throw Error("Approval cancelled.");
          return post(v.Decision, e.title, v["Review notes"], { parent: e.id });
        },
      );
    }
  }
  select.onchange = () => {
    if (canLeave()) draw();
    else select.value = group.dataset.previous;
  };
  select.onfocus = () => (group.dataset.previous = select.value);
  draw();
}
async function brief() {
  const data = intake?.answers || {};
  content.append(
    tag(
      "p",
      briefKeys.filter((k) => data[k]).length +
        " of " +
        briefKeys.length +
        " sections completed.",
    ),
  );
  const briefText=()=>{if(dirty)throw Error('Save pending edits before exporting the brief.');return [project.title, project.business,...Object.entries(intake?.answers||{}).filter(([,v])=>v).map(([k,v])=>k+'\n'+v)].filter(Boolean).join('\n\n')};
  content.append(button('Copy project brief',()=>navigator.clipboard.writeText(briefText())),button('Export brief',()=>{
    const url=URL.createObjectURL(new Blob([briefText()],{type:'text/plain'}));const a=link('Download',url);a.download='project-brief.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }));
  if (readOnly) {
    for (const k of new Set([...briefKeys,...Object.keys(data)])) card(k).append(tag("p", data[k] || "Pending"));
    return;
  }
  const gallery=card("Design references");
  const samples=await fetch('/studio-admin/site-directory.json').then(r=>r.ok?r.json():[]).catch(()=>[]);
  if(!gallery.isConnected)return;
  const demos=samples.filter(s=>s.category==='Demonstration');
  const choices=tag('div',null,'reference-list');gallery.append(choices);
  for(const demo of demos){const a=external(demo.name,demo.domain);const image=tag('img');image.src='/studio-admin/previews/'+demo.repository.split('/').pop().toLowerCase()+'.webp';image.loading='lazy';image.alt='';a.prepend(image);choices.append(a)}
  const {industries}=await import('../assets/studio/industries.js');
  if(!gallery.isConnected)return;
  const prompts={Plumbing:'Which services and service areas should visitors see first?',Landscaping:'Which landscape projects and galleries should be featured?',Restaurant:'Which menus, hours and reservation rules should appear?',Automotive:'Which vehicles, packages and booking details should appear?','Real estate':'Which listings, agents and inspection details should appear?',Fitness:'Which classes, trainers and memberships should appear?',Beauty:'Which treatments, durations and staff should appear?','E-commerce':'Which products, variants and fulfilment options should appear?',Product:'Which products and collections should appear?',General:'Which business details should the site highlight?'};
  const boundProject=project.id; let revision=intake?.revision||0,queued=Promise.resolve(),timer;
  function persist(values){const job=queued.then(async()=>{revision=await rpc("client_save_intake",{project:boundProject,content:values,expected:revision});if(project.id===boundProject)intake={answers:values,revision}});queued=job.catch(()=>{});return job}
  const intakeForm=form(
    content,
    "Save onboarding progress",
    [...briefKeys.map((k) => [k, { multi: true, value: data[k] || (k==='Business information'?project.business:''), max: 7500 }]),['Industry',{choices:Object.keys(industries),value:data.Industry||'General'}],['Industry details',{multi:true,value:data['Industry details']}],['Target audience',{value:data['Target audience']}],['Pages and features',{multi:true,value:data['Pages and features']}],['Design reference',{choices:['Undecided',...new Set([...demos.map(s=>s.name),data['Design reference']].filter(Boolean))],value:data['Design reference']||'Undecided'}]],
    async v=>{clearTimeout(timer);await persist(v)}
  );
  const sector=intakeForm.querySelector('select'),specific=[...intakeForm.querySelectorAll('label')].find(l=>l.firstChild.textContent==='Industry details').querySelector('textarea');
  const hint=tag('p');hint.id='industry-prompt';specific.setAttribute('aria-describedby',hint.id);specific.parentElement.after(hint);
  const prompt=()=>{hint.textContent=prompts[sector.value]||prompts.General};sector.addEventListener('change',prompt);prompt();
  let edit=0;
  intakeForm.addEventListener('input',()=>{
    const version=++edit;clearTimeout(timer);
    timer=setTimeout(async()=>{
      if(!intakeForm.isConnected||intakeForm.inert)return;
      const values=Object.fromEntries([...intakeForm.querySelectorAll('label')].map(l=>[l.firstChild.textContent,l.querySelector('input,textarea,select').value.trim()]));
      try{await persist(values);if(intakeForm.isConnected&&version===edit){dirty=false;status.textContent='Brief draft saved.'}}
      catch(e){if(intakeForm.isConnected)fail(e)}
    },1800);
  });
  content.append(button("Upload brand files", () => navigate("Documents")));
}
async function upload(v, parent = null) {
  const f = v.File,
    extensions = {
      "application/pdf": "pdf",
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    };
  if (!extensions[f.type] || f.size > 10485760)
    throw Error("Choose a PDF, JPG, PNG or WebP file under 10 MB.");
  const path = [
    project.id,
    session().id,
    crypto.randomUUID() + "." + extensions[f.type],
  ].join("/");
  await api("/storage/v1/object/client-files/" + path, {
    method: "POST",
    headers: { "Content-Type": f.type },
    body: f,
  });
  await post("Document", v.Name || f.name, v.Category || "Attachment", {
    asset: path,
    parent,
  });
}
function uploadForm(parent, ref = null) {
  form(
    parent,
    "Upload document",
    [
      ["Name", { max: 200 }],
      [
        "Category",
        {
          choices: staff
            ? ["Branding", "Brief", "Handover", "Guide", ...financial]
            : ["Branding", "Photography", "Website content", "Brief"],
        },
      ],
      [
        "File",
        { type: "file", required: true, accept: ".pdf,.jpg,.jpeg,.png,.webp" },
      ],
    ],
    (v) => upload(v, ref),
  );
}
function fileButton(r, e) {
  r.append(
    button("Download", async () => {
      const res = await fetch(
        base + "/storage/v1/object/authenticated/client-files/" + e.file_path,
        {
          headers: { apikey: key, Authorization: "Bearer " + token() },
          cache: "no-store",
        },
      );
      if (!res.ok)
        throw Error("File unavailable. Reopen the project and try again.");
      const url = URL.createObjectURL(await res.blob()),
        a = link("Download", url);
      a.download = e.title
        .toLowerCase()
        .endsWith("." + e.file_path.split(".").pop())
        ? e.title
        : e.title + "." + e.file_path.split(".").pop();
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }),
  );
}
function documents() {
  const files = projectRows("Document");
  for (const [label, list] of [
    ["Quotes and billing", files.filter((f) => financial.includes(f.body))],
    ["Project files", files.filter((f) => !financial.includes(f.body))],
  ]) {
    const s = card(label);
    rows(list, s, "No documents shared.").forEach((r, i) =>
      fileButton(r, list[i]),
    );
  }
  if (!readOnly) uploadForm(card("Share a file"));
}
function support() {
  if (!staff && !readOnly)
    form(
      card("New support request"),
      "Send request",
      [
        [
          "Type",
          {
            choices: [
              "Website issue",
              "Content update",
              "Design change",
              "New feature",
              "Maintenance",
              "General enquiry",
            ],
          },
        ],
        ["Request", { multi: true, required: true }],
      ],
      (v) => post("Support", v.Type, v.Request),
    );
  const requests = projectRows("Support");
  if (!requests.length) content.append(tag("p", "No support requests."));
  for (const e of requests) {
    const replies = entries.filter((x) => x.parent_id === e.id).reverse();
    const closed = replies.some((x) => x.kind === "Resolution");
    const s = card(closed ? "Resolved" : "Open request");
    record(e, s);
    replies.forEach((x) => {
      const r = record(x, s);
      if (x.file_path) fileButton(r, x);
    });
    if (!readOnly && !closed) {
      form(s, "Post reply", [["Reply", { multi: true, required: true }]], (v) =>
        post("Reply", "Support reply", v.Reply, { parent: e.id }),
      );
      uploadForm(s, e.id);
      if (staff)
        form(s, "Resolve request", [["Resolution", { required: true }]], (v) =>
          post("Resolution", "Request resolved", v.Resolution, {
            parent: e.id,
          }),
        );
    }
  }
}
async function website(parent) {
  const [site, data] = await Promise.all([
    rpc("client_website", { project: project.id }),
    rpc("client_site_fields", { project: project.id }),
  ]);
  if (site) {
    parent.append(
      tag("h2", site.name),
      external("Open live website ↗", site.domain),
      tag(
        "p",
        [
          site.hosting,
          site.version ? "Published version " + site.version : null,
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    for (const [k, value] of Object.entries(data?.fields || {})) {
      if (readOnly) parent.append(tag("p", k + " · " + value));
      else
        form(
          parent,
          "Publish " + k,
          [[k, { value, multi: true, required: true, max: 4000 }]],
          (v) => {
            if (!confirm("Publish this field on " + site.domain + "?"))
              throw Error("Publication cancelled.");
            return rpc("client_site_fields", {
              project: project.id,
              field_key: k,
              new_value: v[k],
              expected: data.revision,
            });
          },
        );
    }
  } else {
    const preparation=card("Preparing for launch",parent);
    preparation.append(tag('p','Your website address, shared analytics and maintenance reports will appear here when a website is linked.'),button('View project timeline',()=>navigate('Timeline')),button('Open website brief',()=>navigate('Brief')));
    return;
  }
  card("Maintenance", parent).append(
    tag("p", project.maintenance || (project.website_id?"Maintenance arrangements will appear here when shared.":"Your website link and handover details will appear here when your studio connects the site.")),
  );
  const report = card("Website analytics", parent);
  if (site) {
    const {analytics} = await import('./analytics.js');
    await analytics(report, project.id, rpc, staff, form);
  } else report.append(tag("p", "Analytics is available after a customer website is linked."));
  parent.append(button("Request website support", () => navigate("Support")));
}
async function messages(parent) {
  const list = await rpc("client_messages", { project: project.id });
  if (list === null) {
    parent.append(
      tag(
        "p",
        "Account messaging is awaiting activation or a verified customer link.",
      ),
    );
    return;
  }
  if (!list.length) parent.append(tag("p", "No project messages yet."));
  if (list.length === 200) parent.append(tag("p", "Showing the latest 200 project messages."));
  for (const m of list) {
    const r = record(
      {
        title: m.sender_id === project.contact_id ? "PAVANP" : "Customer",
        kind: "Message",
        created_at: m.created_at,
        body: m.text,
      },
      parent,
    );
    const attachment = entries.find(
      (e) => e.id === m.attachment && e.kind === "Document",
    );
    if (attachment) {
      r.append(tag("p", attachment.title));
      fileButton(r, attachment);
    }
  }
  if (!readOnly && list.length) {
    await rpc("client_unread", {
      project: project.id,
      seen: list.at(-1).created_at,
    });
    const active = nav.querySelector("[aria-current]");
    if (active && tab === "Messages") active.textContent = "Messages";
  }
  if (!readOnly)
    form(
      parent,
      "Send message",
      [
        ["Message", { multi: true, required: true, max: 4000 }],
        [
          "Attach project document",
          {
            choices: [
              ["No attachment", ""],
              ...projectRows("Document").map((e) => [e.title, e.id]),
            ],
          },
        ],
      ],
      (v) =>
        rpc("client_messages", {
          project: project.id,
          message: v.Message,
          attachment: v["Attach project document"] || null,
        }),
    );
  parent.append(
    link(
      "Open account messaging and calls ↗",
      "/?client-chat=" +
        encodeURIComponent(staff ? "" : project.contact_id) +
        "#/account",
    ),
    button("Refresh messages", load),
  );
}
async function notifications(parent) {
  if (studio) {
    parent.append(
      tag("p", "Account notifications are personal to the signed-in customer."),
    );
    return;
  }
  if (notices.length === 26) parent.append(link("Earlier account updates ↗", "/#/account"));
  const pref = await read(
    "client_preferences",
    "select=notify&project_id=eq." + project.id,
  );
  parent.append(
    button(
      pref[0]?.notify === false
        ? "Enable project notifications"
        : "Mute project notifications",
      async () => {
        await api("/rest/v1/client_preferences", {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates" },
          body: JSON.stringify({
            project_id: project.id,
            notify: pref[0]?.notify === false,
          }),
        });
        await load();
      },
    ),
  );
  if (pref[0]?.notify !== false) {
    try {
      const updates = await rpc("connect_notifications", {project: project.id});
      if (updates.length) {
        parent.append(tag("h3", "Website extension requests"));
        for (const update of updates) parent.append(tag("p", update.title + " · " + new Date(update.received).toLocaleString()));
        parent.append(button("Review extension activity", () => navigate("Extensions")));
      }
    } catch (error) {
      if (error.status !== 404) parent.append(tag("p", "Extension notifications unavailable."));
    }
  }
  if (!notices.length) parent.append(tag("p", "No account notifications."));
  for (const n of notices) {
    const r = record({ ...n, kind: n.read_at ? "Read" : "Unread" }, parent);
    if (!n.read_at)
      r.append(
        button("Mark read", async () => {
          await rpc("crm_mark_notice", { notice: n.id });
          await load();
        }),
      );
  }
}
function search() {
  const input = tag("input");
  input.type = "search";
  input.setAttribute("aria-label", "Search your workspace");
  input.placeholder = "Search projects, documents and updates";
  content.append(input);
  const result = tag("section");
  content.append(result);
  input.oninput = async () => {
    const q = input.value.trim().toLowerCase();
    result.replaceChildren();
    if (!q) return;
    try {
      const matches = await read(
        "client_entries",
        "select=id,project_id,kind,title,body&order=created_at.desc&or=" +
          encodeURIComponent(
            '(title.ilike."*' +
              q.replace(/[^\p{L}\p{N} -]/gu, "") +
              '*",body.ilike."*' +
              q.replace(/[^\p{L}\p{N} -]/gu, "") +
              '*")',
          ) +
          "&limit=80",
      );
      if (input.value.trim().toLowerCase() !== q) return;
      for (const p of projects.filter((p) => p.title.toLowerCase().includes(q)))
        result.append(button(p.title, () => switchTo(p.id, "Overview")));
      for (const e of matches.filter((e) =>
        projects.some((p) => p.id === e.project_id),
      ))
        result.append(
          button(e.kind + " · " + e.title, () =>
            switchTo(
              e.project_id,
              {
                Document: "Documents",
                Support: "Support",
                Reply: "Support",
                Preview: "Design review",
                Feedback: "Design review",
                Approval: "Design review",
              }[e.kind] || "Timeline",
            ),
          ),
        );
      if (!result.childElementCount) result.append(tag("p", "No results."));
    } catch (e) {
      fail(e);
    }
  };
}
function updateAddress(){
  if(!project)return;
  const url=new URL(location.href);url.searchParams.set('project',project.id);
  url.searchParams.delete('create');
  if(tab==='Overview')url.searchParams.delete('section');else url.searchParams.set('section',tab.toLowerCase());
  history.replaceState(null,'',url);
}
function switchTo(id, next) {
  if (!canLeave()) {
    picker.value = project.id;
    return;
  }
  project = projects.find((p) => p.id === id);
  picker.value = id;
  tab = next;
  updateAddress();
  run(load);
}
async function projectHistory(id) {
  const records = [];
  for (let offset = 0;; offset += 500) {
    const page = await read("client_entries", "select=*&project_id=eq." + id + "&order=created_at.desc,id&limit=500&offset=" + offset);
    records.push(...page);
    if (page.length < 500) return records;
  }
}
async function load() {
  const turn = ++epoch;
  if(staff)dispatchEvent(new CustomEvent('studio-context',{detail:{label:customers[0]?.name||customers[0]?.business,path:project?'client-space.html?customer='+project.customer_id+'&project='+project.id:''}}));
  content.dataset.loading='true';
  status.textContent = "Loading workspace…";
  content.replaceChildren();
  nav.replaceChildren();
  if (!project) {
    $('.workspace-picker')?.remove();delete content.dataset.loading;
    content.append(
      tag("h1", "Your client space"),
      tag(
        "p",
        "Projects appear here when PAVANP links your verified account and shares a project.",
      ),
    );
    if(staff){content.replaceChildren(tag('p',customers[0]?.name||customers[0]?.business||'Customer','eyebrow'),tag('h1','Set up a project'),tag('p','Create the project, then invite the customer using their verified email address.'));adminForm()}
    else content.append(link('Contact PAVANP','/#/contact'));
    status.textContent = "";
    return;
  }
  const [history, saved, alerts, unread] = await Promise.all([
    projectHistory(project.id),
    read("client_intake", "select=*&project_id=eq." + project.id),
    studio ? [] : rpc("crm_my_notices", {}),
    readOnly ? 0 : rpc("client_unread", { project: project.id }),
  ]);
  if (turn !== epoch) return;
  delete content.dataset.loading;
  entries = history;
  intake = saved[0];
  notices = alerts;
  const groups=Object.fromEntries(Object.entries(sections).map(([label,items])=>[items[0],label]));
  groups['Build website']='Studio tools';
  for (const name of [...tabs, ...(staff ? ["Build website","Manage project"] : [])]) {
    if(groups[name])nav.append(tag("small",groups[name],"project-group"));
    const b = button(
      name +
        (name === "Messages" && unread > 0 ? " (" + unread + ")" : "") +
        (name === "Notifications" && alerts.some((n) => !n.read_at)
          ? " •"
          : ""),
      () => navigate(name),
    );
    b.dataset.projectTab=name;
    if (name === tab) b.setAttribute("aria-current", "page");
    nav.append(b);
  }
  let jump=$('.workspace-picker');
  if(!jump){jump=tag('select',null,'workspace-picker');jump.setAttribute('aria-label','Jump to project section');$('.project-rail').append(jump)}
  jump.replaceChildren(...[...tabs,...(staff?['Build website','Manage project']:[])].map(name=>new Option(name,name)));
  jump.value=tab;jump.onchange=()=>{const next=jump.value;jump.value=tab;navigate(next)};
  if(studio)content.append(tag('p',readOnly?'Customer view · read only':'Private project workspace','eyebrow'));
  if (tab !== "Overview") content.append(tag("h1", tab));
  const section = tag("section");
  content.append(section);
  status.textContent = tab === "Overview" ? "" : project.title;
  const render = {
    Overview: dashboard,
    Timeline: timeline,
    "Design review": review,
    Brief: brief,
    Documents: documents,
    Support: support,
    Website: website,
    Intelligence: async parent=>{
      const {history}=await import("../intelligence/history.js");
      const website=await rpc("client_website",{project:project.id});
      await history(parent,api,text=>status.textContent=text,website?[{id:project.website_id,customer:project.customer_id,name:website.name}]:[],async(c,r)=>{if(studio)throw Error("Open as the customer to request support.");await post("Support",c.title,r.url+" · "+r.at+" · "+c.evidence)});
    },
    Extensions: async parent=>(await import("../connect/manage.js")).clientConnect(parent,{api,project,readOnly}),
    Care: async parent=>{
      const {renderReport}=await import("../assets/studio/care-report.js");
      renderReport(parent,await rpc("care_client_report",{project:project.id}));
      parent.append(button("Project support requests",()=>navigate("Support")));
    },
    Messages: messages,
    Notifications: notifications,
    Search: search,
    Delivery: async parent => (await import("./delivery.js")).delivery(parent,{project,staff,readOnly,read,rpc,api,form,button,load}),
    Invoices: async parent => (await import("./invoices.js")).invoices(parent,{project,staff,read,rpc,form,button,load}),
    Quotations: async parent => (await import("./quotes.js")).quotations(parent,{project,staff,readOnly,read,rpc,form,button,load}),
    "Build website": async parent=>(await import("./build.js")).build(parent,{project,intake,read,rpc,form,button,load}),
    "Manage project": adminForm,
  };
  await render[tab](section);
}
function adminForm() {
  const cid = params.get("customer");
  if (!cid) return;
  const editor = card(project ? "Project settings" : "Create project");
  const properties = [
    ["Title", { value: project?.title, required: true, max: 180 }],
    ["Business name", { value: project?.business || customers[0]?.business }],
    ["Logo URL", { value: project?.logo, type: "url" }],
    ["Stage", { value: project?.stage || "Discovery", required: true }],
    ["Progress (%)", { value: project?.progress, type: "number" }],
    ["Target date", { type: "date", value: project?.due_on }],
    ["Launch date", { type: "date", value: project?.launched_on }],
    ["Maintenance arrangement", { multi: true, value: project?.maintenance }],
    [
      "Delivered website",
      {
        choices: [["Unassigned", ""], ...sites.map((s) => [s.name, s.id])],
        value: project?.website_id,
      },
    ],
    [
      "Customer-editable text keys (one per line)",
      { multi: true, value: project?.editable_keys?.join("\n") },
    ],
  ];
  form(
    editor,
    project ? "Save project settings" : "Create project",
    properties,
    async (v) => {
      const data = {
        title: v.Title,
        business: v["Business name"],
        logo: v["Logo URL"],
        stage: v.Stage,
        progress: v["Progress (%)"] || null,
        due_on: v["Target date"] || null,
        launched_on: v["Launch date"] || null,
        maintenance: v["Maintenance arrangement"],
        website_id: v["Delivered website"] || null,
        editable_keys: v["Customer-editable text keys (one per line)"]
          .split(/\s+/)
          .filter(Boolean),
      };
      if (!project) data.customer_id = cid;
      const [row] = await write(
        "client_projects",
        data,
        project ? "?id=eq." + project.id : "",
      );
      if (!row) throw Error("Project unavailable");
      dirty = false;
      location.replace("?customer=" + cid + "&project=" + row.id);
    },
  );
  if (project) {
    editor.append(
      link(
        "Preview customer view",
        "?customer=" + cid + "&project=" + project.id + "&view=1",
      ),
      button("Create another project", () => {
        if(!canLeave())return;project = null;picker.selectedIndex=-1;
        load();
      }),
    );
  }
  const invite = card("Account access");invite.id="account-access";
  invite.append(
    link(
      "Open invitation email draft",
      "mailto:" +
        encodeURIComponent(customers[0]?.email || "") +
        "?subject=" +
        encodeURIComponent("Your PAVANP Client Space") +
        "&body=" +
        encodeURIComponent(
          "Please register or sign in with this email at https://pavanp.me/#/signup and verify your email. Your project workspace is at https://pavanp.me/client-space/.",
        ),
    ),
    tag(
      "p",
      "After verification, link the matching account here. Unlinking removes portal access.",
    ),
  );
  if (customers[0]?.email) {
    const result = tag("div");
    invite.append(button("Create secure invitation", async () => {
      const token = await rpc("portal_invite", {customer:cid});
      const url = new URL("/client-space/", location.origin);
      url.hash = "invite=" + token;
      const address = tag("input"); address.readOnly = true; address.value = url.href;
      address.setAttribute("aria-label","Private invitation link");
      result.replaceChildren(tag("p","Share privately with " + customers[0].email + ". Valid for seven days and one verified account."),address,button('Copy invitation',async()=>{
        try{await navigator.clipboard.writeText(url.href);status.textContent='Invitation copied.'}
        catch{address.focus();address.select();status.textContent='Copy the selected private invitation link.'}
      }));
      address.select();
    }),button("Cancel pending invitation",async () => {
      await rpc("client_cancel_invite",{customer:cid});
      result.replaceChildren(tag("p","Pending invitation cancelled."));
    }),result);
  }
  invite.append(
    button(
      customers[0]?.account_id ? "Unlink account" : "Link verified account",
      async () => {
        if (
          customers[0]?.account_id &&
          !confirm("Revoke Client Space access for this customer?")
        )
          return;
        await rpc("crm_link_account", {
          customer: cid,
          link: !customers[0]?.account_id,
        });
        location.reload();
      },
    ),
  );
}
async function boot() {
  if (!session()) {
    const login = link("Sign in to PAVANP ↗", "/#/login");status.textContent="";
    login.onclick = () =>
      sessionStorage.setItem("pp-client-return", JSON.stringify({
        at: Date.now(), path: location.pathname, search: location.search
      }));
    content.replaceChildren(
      tag("p", "PAVANP Client Space", "eyebrow"),
      tag("h1", "Your project workspace"),
      tag("p", "Sign in with the verified account you shared with PAVANP."),
      login,
    );
    return;
  }
  if (!studio && await rpc("studio_is_admin",{})) {
    status.textContent="";content.replaceChildren(tag("h1","Client workspaces"),link("Manage customers in Studio ↗","/studio-admin/client-space.html"));return;
  }
  if (!studio && sessionStorage.getItem(invitationKey)) {
    try {
      await rpc("portal_accept", {invitation:sessionStorage.getItem(invitationKey)});
      sessionStorage.removeItem(invitationKey);
    } catch (error) {
      content.replaceChildren(tag("h1","Invitation unavailable"),tag("p","Sign in with the verified email on the invitation, or ask PAVANP for a new link."),
        link("Open your account","/#/account"),button("Continue without invitation",()=>{sessionStorage.removeItem(invitationKey);location.reload()}));
      throw error;
    }
  }
  if (studio) {
    if (!(await rpc("studio_is_admin", {})))
      throw Error("Administrator access required.");
    if(staff){
      const {mountShell}=await import('../studio-admin/shell.js');
      $('.studio-top').hidden=false;mountShell(api,account);
      if(['Manage project','Build website'].some(name=>name.toLowerCase()===params.get('section')))tab=params.get('section')==='manage project'?'Manage project':'Build website';
    }
    const cid = params.get("customer");
    if (!cid) {
      content.replaceChildren(tag("h1","Client workspaces"));
      const choose = card("Choose a CRM customer");
      const search = tag("input"); search.type="search"; search.setAttribute("aria-label","Find a customer");search.placeholder="Search by name, business or email";
      const list=tag("div",null,"customer-picker");choose.append(search,list,link("Add a customer","/studio-admin/?crm&create=customer"),link("Open Studio CRM","/studio-admin/?crm"));
      let turn=0, timer;
      async function find(offset=0){
        const current=++turn;
        const rows=await rpc("crm_find_customers",{term:search.value,include_archived:false,sort_by:"name",page_offset:offset});
        if(current!==turn)return;
        list.replaceChildren();
        for(const customer of rows.slice(0,25)){const r=tag("p");r.append(link(customer.name+(customer.business?" · "+customer.business:""),"?customer="+customer.id+(params.get("create")==="project"?"&create=project":"")));list.append(r)}
        if(!rows.length)list.append(tag("p","No matching customer records."));
        if(offset)list.append(button("Previous customers",()=>find(Math.max(0,offset-25))));
        if(rows.length>25)list.append(button("More customers",()=>find(offset+25)));
      }
      search.oninput=()=>{turn++;clearTimeout(timer);timer=setTimeout(()=>run(find),180)};
      await find();status.textContent='';return;
    }
    if (!/^[0-9a-f-]{36}$/i.test(cid || ""))
      throw Error("Choose a customer in Studio CRM.");
    customers = await read(
      "crm_customers",
      "select=id,name,business,email,account_id&id=eq." + cid,
    );
    if (!customers.length) throw Error("Customer unavailable.");
    const associations = await read(
      "studio_website_customers",
      "select=site_id&customer_id=eq." + cid,
    );
    sites = associations.length
      ? await read(
          "studio_websites",
          "select=id,name&category=eq.Customer&id=in.(" +
            associations.map((x) => x.site_id).join(",") +
            ")",
        )
      : [];
  }
  projects = await read(
    "client_projects",
    "select=*&order=created_at.desc" +
      (studio ? "&customer_id=eq." + params.get("customer") : ""),
  );
  project = projects.find((p) => p.id === params.get("project")) || projects[0];
  if(staff&&params.get("create")==="project")project=null;
  picker.replaceChildren(...projects.map((p) => new Option(p.title, p.id)));
  picker.hidden = !projects.length;
  if(!project)picker.selectedIndex=-1;
  if (project) picker.value = project.id;
  picker.onchange = () => switchTo(picker.value, "Overview");
  await load();
}
const themeKey=staff?"pp-editor-mode":"pp-client-theme";
function theme(dark) {
  document.body.classList.toggle("light",!dark);
  document.documentElement.classList.toggle("dark", dark);
  $("#theme").textContent = dark ? "Light theme" : "Dark theme";
  localStorage.setItem(themeKey, dark ? "dark" : "light");
}
theme(
  (localStorage.getItem(themeKey) ||
    ((staff||matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light")) ===
    "dark",
);
$("#theme").onclick = () =>
  theme(!document.documentElement.classList.contains("dark"));
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
addEventListener("storage", (e) => {
  if (e.key === "pp-session" || e.key === null) {dirty=false;content.replaceChildren();nav.replaceChildren();location.reload()}
});
if (account) {
  const expiry = session().exp;
  setTimeout(() => {if (!session() || session().id !== account) {dirty=false;content.replaceChildren();nav.replaceChildren();location.reload()}}, Math.min(2147483647,Math.max(0,expiry-Date.now())+80));
}
run(boot);
