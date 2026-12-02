import { tag } from "../../assets/studio/model.js";
import { fields, day, publicUrl } from "./model.js";
export function link(text, href) {
  const a = tag("a", text);
  a.href = href;
  return a;
}
export function button(text, fn) {
  const b = tag("button", text);
  b.type = "button";
  b.onclick = fn;
  return b;
}
export function options(values, value = "") {
  const s = tag("select");
  for (const item of values) {
    const [label, id] = Array.isArray(item) ? item : [item, item];
    s.add(new Option(label, id));
  }
  if (value !== "" || values.some((v) => v[1] === "")) s.value = value;
  return s;
}
export function labelled(label, control) {
  const l = tag("label");
  l.append(tag("span", label), control);
  control.setAttribute("aria-label", label);
  return l;
}
export function download(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = link("Download", url);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function recordEditor({
  r,
  sites,
  projects,
  records,
  tasks,
  save,
  close,
}) {
  const dialog = tag("dialog", null, "operations-dialog"),
    f = tag("form");
  dialog.append(f);
  document.body.append(dialog);
  let dirty = false,
    busy = false;
  const guard = (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  };
  window.addEventListener("beforeunload", guard);
  function dismiss(saved = false) {
    if (busy || (!saved && dirty && !confirm("Discard unsaved edits?"))) return;
    window.removeEventListener("beforeunload", guard);
    dialog.close();
    dialog.remove();
    close();
  }
  dialog.oncancel = (e) => {
    e.preventDefault();
    dismiss();
  };
  f.oninput = () => {
    dirty = true;
  };
  const heading = tag(
    "h2",
    (r.revision ? "Edit " : "New ") + r.kind.toLowerCase(),
  );
  heading.id = "op-edit-title";
  dialog.setAttribute("aria-labelledby", heading.id);
  f.append(heading);
  const input = (type, value) => {
    const c = tag(type === "textarea" ? "textarea" : "input");
    if (type !== "textarea") c.type = type;
    c.value = value ?? "";
    return c;
  };
  const add = (label, c, required = false) => {
    c.required = required;
    f.append(labelled(label, c));
    return c;
  };
  const title = add("Name", input("text", r.title), true);
  title.maxLength = 180;
  const site = add(
    "Website",
    options(
      [["Business-wide", ""], ...sites.map((s) => [s.name, s.id])],
      r.site_id || "",
    ),
  );
  if (r.site_id && !sites.some((s) => s.id === r.site_id)) {
    site.add(
      new Option("Website reference · " + r.site_id, r.site_id, true, true),
    );
  }
  site.disabled = !!r.revision;
  const project = add("Project", options([])),
    related = add("Related operations record", options([])),
    task = add("Related Care task or incident", options([]));
  function fill(s, rows, value) {
    s.replaceChildren(
      new Option("None", ""),
      ...rows.map((row) => new Option(row.title, row.id)),
    );
    if (
      value &&
      !rows.some((row) => row.id === value) &&
      (r.revision || site.value === r.site_id)
    )
      s.add(new Option("Stored reference · " + value, value));
    s.value = value || "";
    if (s.selectedIndex < 0) s.selectedIndex = 0;
  }
  function scope() {
    fill(
      project,
      projects.filter((p) => !site.value || p.website_id === site.value),
      r.project_id,
    );
    project.disabled = !!r.revision;
    fill(
      related,
      records.filter(
        (x) => x.id !== r.id && x.site_id === (site.value || null),
      ),
      r.related_id,
    );
    fill(
      task,
      tasks.filter((t) => t.site_id === site.value),
      r.task_id,
    );
  }
  scope();
  site.onchange = scope;
  const inputs = {};
  for (const [key, label, type] of fields[r.kind]) {
    const value =
      r.attributes[key] ??
      { incurred: day(), observed: day(), threshold: "80" }[key];
    const c = Array.isArray(type)
      ? options(type, value ?? type[0])
      : input(type || "text", value);
    if (type === "number") {
      c.min = 0;
      c.max = key === "threshold" ? 100 : 999999999.99;
      c.step = ".01";
    }
    if (type === "url") c.placeholder = "https://";
    inputs[key] = add(
      label,
      c,
      ["amount", "used", "unit", "incurred", "observed"].includes(key),
    );
  }
  const due = add("Renewal, review or due date", input("date", r.due_on)),
    days = add(
      "Show reminder this many days ahead",
      input("number", r.reminder_days ?? 30),
      true,
    );
  days.min = 0;
  days.max = 365;
  const notes = add(
    r.kind === "Article" ? "Article (Markdown)" : "Private notes",
    input("textarea", r.notes),
  );
  notes.maxLength = 30000;
  notes.rows = r.kind === "Article" ? 12 : 4;
  if (r.kind === "Article") {
    const preview = tag("details"),
      article = tag("article");
    preview.append(tag("summary", "Preview Markdown"), article);
    f.append(preview);
    function render() {
      article.replaceChildren();
      let code = null,
        list = null;
      for (const line of notes.value.split("\n")) {
        if (line.startsWith("```")) {
          if (code) {
            code = null;
          } else {
            code = tag("pre");
            article.append(code);
          }
          list = null;
          continue;
        }
        if (code) {
          code.append(document.createTextNode(line + "\n"));
          continue;
        }
        if (line.startsWith("- ")) {
          if (!list) {
            list = tag("ul");
            article.append(list);
          }
          list.append(tag("li", line.slice(2)));
          continue;
        }
        list = null;
        const heading = /^(#{1,3}) (.+)$/.exec(line);
        if (line.trim())
          article.append(
            heading
              ? tag("h" + (heading[1].length + 1), heading[2])
              : tag("p", line),
          );
      }
    }
    preview.ontoggle = () => {
      if (preview.open) render();
    };
    notes.addEventListener("input", () => {
      if (preview.open) render();
    });
  }
  f.append(
    tag(
      "small",
      "Use non-secret references. Keep passwords, signed links and tokens in their provider’s secure settings.",
    ),
  );
  const archived = add("Archived", input("checkbox"));
  archived.checked = !!r.archived;
  const error = tag("p");
  error.setAttribute("role", "alert");
  const footer = tag("div", null, "web-actions"),
    submit = tag("button", "Save record");
  submit.type = "submit";
  footer.append(
    submit,
    button("Cancel", () => dismiss()),
  );
  f.append(error, footer);
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    f.inert = true;
    error.textContent = "";
    try {
      for (const c of Object.values(inputs))
        if (c.type === "url" && c.value && !publicUrl(c.value))
          throw Error("Enter a public HTTPS reference.");
      await save({
        kind: r.kind,
        title: title.value.trim(),
        site_id: site.value || null,
        project_id: project.value || null,
        related_id: related.value || null,
        task_id: task.value || null,
        due_on: due.value || null,
        reminder_days: Number(days.value),
        notes: notes.value,
        archived: archived.checked,
        attributes: Object.fromEntries(
          Object.entries(inputs).map(([k, c]) => [k, c.value.trim()]),
        ),
      });
      busy = false;
      dismiss(true);
    } catch (err) {
      error.textContent = err.message;
      busy = false;
      f.inert = false;
    }
  };
  dialog.showModal();
  title.focus();
}
