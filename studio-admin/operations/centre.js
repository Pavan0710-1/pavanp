import { tag } from "../../assets/studio/model.js";
import {
  day,
  fields,
  groups,
  money,
  publicUrl,
  resourceWarning,
  spend,
  withinReminder,
  cents,
} from "./model.js";
import {
  button,
  download,
  labelled,
  link,
  options,
  recordEditor,
} from "./editor.js";
import { lastDeployment } from "../care.js";
const guide =
  "https://github.com/Pavan0710-1/pavanp/blob/main/studio-admin/operations/README.md";
const nativeSite = "00000000-0000-0000-0000-000000000001";
const projectURL = (p) =>
  "client-space.html?customer=" +
  p.customer_id +
  "&project=" +
  p.id +
  "&section=support";
const siteURL = (id) => "?website=" + id;
const careURL = (id) => "?care&site=" + id;
const adminLinks = {
  GitHub: "https://github.com/settings/installations",
  Cloudflare: "https://dash.cloudflare.com/",
  Supabase: "https://supabase.com/dashboard/projects",
};
const summaries = {
  Overview: "Upcoming decisions, renewals and incidents across your websites.",
  "Domains & hosting":
    "Registry settings, registrar references and renewal dates.",
  Integrations: "Recorded configuration and evidence from connected services.",
  "Resources & expenses":
    "Recorded AUD expenses, recurring commitments and usage limits.",
  "Releases & changes":
    "Track source changes alongside published content revisions.",
  Knowledge:
    "Private procedures, troubleshooting notes and reusable instructions.",
  "Support & incidents":
    "Customer conversations, maintenance work and observed outages.",
};
export async function openOperations(root, api, status, query) {
  root.hidden = false;
  root.classList.add("operations-centre");
  let group = Object.hasOwn(groups, query.get("group"))
      ? query.get("group")
      : "Overview",
    scope = query.get("site") || "",
    text = "",
    archived = false,
    period = "Action queue",
    month = day().slice(0, 7);
  let data = {},
    missing = [],
    lastFocus,
    requested = query.get("record");
  const rpc = (name, body = {}) =>
    api("/rest/v1/rpc/" + name, { method: "POST", body: JSON.stringify(body) });
  const paths = {
    sites:
      "studio_websites?select=id,name,domain,hosting,repository,adapter&order=name,id",
    customers: "crm_customers?select=id,name,business&order=id",
    associations:
      "studio_website_customers?select=site_id,customer_id&order=site_id",
    projects:
      "client_projects?select=id,title,customer_id,website_id,due_on&order=id",
    records: "infrastructure_records?select=*&order=updated_at.desc,id",
    rules: "infrastructure_watch_rules?select=site_id,enabled&order=site_id",
    monitor:
      "infrastructure_monitor_runs?select=check_id,site_id,task_id,attempts,error_code,ran_at&order=check_id.desc",
    invoices: "finance_invoices?select=project_id,number,total_cents,paid_cents,due_on&state=eq.Issued&order=id",
    work: "ops_tasks?select=project_id,title,due_on,id&done=eq.false&due_on=not.is.null&order=id",
    runs: "infrastructure_actions?select=*&order=record_id",
    tasks:
      "studio_website_tasks?select=id,title,site_id,due_on,done,care_issue,priority,resolution,completed_at&kind=eq.task&order=id",
    entries:
      "client_entries?select=id,title,project_id,parent_id,kind,created_at&kind=in.(Support,Resolution,Preview,Approval)&order=id",
    installs:
      "connect_installations?select=id,site_id,kind,enabled,observed_at&removed=eq.false&order=id",
    releases:
      "studio_website_releases?select=site_id,revision,published_at&order=published_at.desc,site_id,revision",
    native: "studio_versions?select=revision,published_at&order=revision.desc",
  };
  async function read(path) {
    const all = [];
    for (let offset = 0; ; offset += 250) {
      const page = await api(
        "/rest/v1/" + path + "&limit=250&offset=" + offset,
      );
      all.push(...page);
      if (page.length < 250) return all;
    }
  }
  async function load() {
    status("Loading operations records…");
    const results = await Promise.allSettled([
      ...Object.values(paths).map(read),
      rpc("care_overview"),
    ]);
    missing = [];
    [...Object.keys(paths), "care"].forEach((key, i) => {
      const result = results[i];
      data[key] = result.status === "fulfilled" ? result.value : [];
      if (result.status === "rejected") missing.push(key);
    });
    if (requested) {
      const r = data.records.find((x) => x.id === requested);
      if (r) {
        scope = r.site_id || "";
        archived = r.archived;
        group = Object.keys(groups).find((k) => groups[k].includes(r.kind));
        text = r.title;
      }
    }
    draw();
    requested = null;
    status(
      missing.length
        ? "Unavailable sources · " + missing.join(", ")
        : "Operations records loaded.",
    );
  }
  function siteName(id) {
    return id
      ? data.sites.find((w) => w.id === id)?.name || "Website " + id
      : "Business-wide";
  }
  function selectSite(id) {
    return !scope || scope === id;
  }
  function navigate() {
    const dest = new URL(location.href);
    dest.searchParams.delete("record");
    dest.searchParams.set("group", group);
    if (scope) dest.searchParams.set("site", scope);
    else dest.searchParams.delete("site");
    history.replaceState(null, "", dest);
    draw();
  }
  function edit(r) {
    lastFocus = document.activeElement;
    recordEditor({
      r,
      sites: data.sites,
      projects: data.projects,
      records: data.records,
      tasks: data.tasks,
      save: async (doc) => {
        await rpc("infrastructure_save", {
          record_id: r.id,
          expected: r.revision || 0,
          document: doc,
        });
        await load();
      },
      close: () => {
        (lastFocus?.isConnected ? lastFocus : root.querySelector("h1")).focus();
      },
    });
  }
  function create(kind, preset = {}) {
    edit({
      id: crypto.randomUUID(),
      kind,
      site_id: scope || null,
      title: "",
      notes: "",
      attributes: {},
      ...preset,
    });
  }
  function item(title, detail, href) {
    const a = tag("article", null, "operation-line");
    a.append(href ? link(title, href) : tag("strong", title));
    if (detail) a.append(tag("small", detail));
    return a;
  }
  function info(parent, title, value) {
    if (value != null && value !== "")
      parent.append(item(title, String(value)));
  }
  function panel(parent, title) {
    const section = tag("section", null, "op-section");
    section.append(tag("h2", title));
    parent.append(section);
    return section;
  }
  const matches = (...values) =>
    values.join(" ").toLowerCase().includes(text.toLowerCase());
  function historyFor(r, parent) {
    const b = button("Version history", async () => {
      b.disabled = true;
      try {
        const rows = await read(
          "infrastructure_versions?select=revision,changed_at,snapshot&record_id=eq." +
            r.id +
            "&order=revision.desc",
        );
        const history = tag("section");
        for (const v of rows) {
          const d = tag("details");
          d.append(
            tag(
              "summary",
              "Revision " +
                v.revision +
                " · " +
                new Date(v.changed_at).toLocaleString(),
            ),
            tag("pre", JSON.stringify(v.snapshot, null, 2)),
          );
          history.append(d);
        }
        history.append(
          button("Download version backup", () =>
            download(
              JSON.stringify(rows, null, 2),
              "operations-" + r.id + ".json",
              "application/json",
            ),
          ),
        );
        parent.append(history);
      } catch (e) {
        status(e.message);
        b.disabled = false;
      }
    });
    parent.append(b);
  }
  function showRecord(r, parent) {
    const d = tag("details", null, "op-record"),
      summary = tag("summary");
    summary.append(
      tag("strong", r.title),
      tag(
        "small",
        [
          r.kind,
          siteName(r.site_id),
          r.attributes.state,
          r.due_on,
          r.archived ? "Archived" : "",
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    d.append(summary);
    const body = tag("div", null, "op-record-body");
    d.append(body);
    parent.append(d);
    if (requested === r.id) d.open = true;
    d.ontoggle = () => {
      if (!d.open || body.childElementCount) return;
      for (const [key, name, type] of fields[r.kind]) {
        const value = r.attributes[key];
        if (type === "url" && publicUrl(value))
          body.append(link(name, publicUrl(value)));
        else info(body, name, value);
      }
      if (r.notes) body.append(tag("pre", r.notes));
      if (r.site_id) body.append(link("Website workspace", siteURL(r.site_id)));
      const p = data.projects.find((x) => x.id === r.project_id);
      if (p)
        body.append(
          link(p.title, projectURL(p).replace("&section=support", "")),
        );
      const rel = data.records.find((x) => x.id === r.related_id);
      if (rel)
        body.append(
          button("Open " + rel.title, () => {
            group = Object.keys(groups).find((k) =>
              groups[k].includes(rel.kind),
            );
            text = rel.title;
            archived = rel.archived;
            navigate();
          }),
        );
      const task = data.tasks.find((t) => t.id === r.task_id);
      if (task) body.append(link(task.title, careURL(task.site_id)));
      const run = data.runs.find((x) => x.record_id === r.id);
      if (run)
        body.append(
          link(
            "Failure follow-up created · " +
              new Date(run.ran_at).toLocaleString(),
            careURL(r.site_id),
          ),
        );
      body.append(button("Edit record", () => edit(r)));
      historyFor(r, body);
      if (r.kind === "Resource" && Number(r.attributes.capacity) > 0) {
        const meter = tag("meter");
        meter.min = 0;
        meter.max = Number(r.attributes.capacity);
        meter.value = Number(r.attributes.used);
        meter.setAttribute("aria-label", "Recorded usage against allowance");
        body.append(
          meter,
          tag(
            "small",
            r.attributes.used +
              " of " +
              r.attributes.capacity +
              " " +
              r.attributes.unit +
              (resourceWarning(r.attributes)
                ? " · Warning threshold reached"
                : ""),
          ),
        );
      }
      if (r.kind !== "Article") {
        const terms = (
          r.title +
          " " +
          r.kind +
          " " +
          Object.values(r.attributes).join(" ")
        ).toLowerCase();
        for (const article of data.records
          .filter(
            (a) =>
              !a.archived &&
              a.kind === "Article" &&
              (!a.site_id || a.site_id === r.site_id) &&
              a.attributes.tags
                ?.split(",")
                .some(
                  (t) =>
                    t.trim().length > 1 &&
                    terms.includes(t.trim().toLowerCase()),
                ),
          )
          .slice(0, 3)) {
          body.append(
            button("Read " + article.title, () => {
              group = "Knowledge";
              scope = article.site_id || "";
              text = article.title;
              navigate();
            }),
          );
        }
      }
      if (r.kind === "Article") {
        body.append(
          button("Copy article", async () => {
            try {
              await navigator.clipboard.writeText(r.notes);
              status("Article copied.");
            } catch {
              status(
                "Copy unavailable. Select the article text or download it.",
              );
            }
          }),
          button("Download Markdown", () =>
            download(
              "# " + r.title + "\n\n" + r.notes,
              "article-" + r.id + ".md",
              "text/markdown",
            ),
          ),
        );
      }
      if (r.kind === "Integration" && adminLinks[r.attributes.provider])
        body.append(
          link("Provider settings", adminLinks[r.attributes.provider]),
        );
    };
  }
  function queue(parent, rows) {
    const actions = [];
    const today = day();
    const push = (title, date, detail, href, weight = 3, onOpen = null) =>
      actions.push({ title, date, detail, href, weight, onOpen });
    for (const r of rows.filter((r) => !r.archived)) {
      const open = () => {
        group = Object.keys(groups).find((k) => groups[k].includes(r.kind));
        text = r.title;
        navigate();
      };
      if (
        r.due_on &&
        !["Verified live", "Deployed"].includes(r.attributes.state) &&
        (period !== "Action queue" || withinReminder(r, today))
      )
        push(
          r.title,
          r.due_on,
          r.kind + " reminder · " + siteName(r.site_id),
          null,
          2,
          open,
        );
      if (
        r.kind === "Budget" &&
        spend(
          rows.filter(
            (x) =>
              (!r.site_id || x.site_id === r.site_id) &&
              (!r.project_id || x.project_id === r.project_id),
          ),
          today.slice(0, 7),
        ).monthly > cents(r.attributes.amount)
      )
        push(
          r.title,
          null,
          "Recorded monthly spend over budget",
          null,
          1,
          open,
        );
      if (r.kind === "Resource" && resourceWarning(r.attributes))
        push(
          r.title,
          null,
          "Recorded usage at warning threshold",
          null,
          1,
          open,
        );
      if (
        (r.kind === "Change" && r.attributes.state === "Failed") ||
        (r.kind === "Integration" && r.attributes.state === "Action needed")
      )
        push(r.title, null, r.attributes.state, null, 1, open);
    }
    for (const c of data.care.filter((c) => selectSite(c.site_id))) {
      if (c.outage)
        push(c.name, null, "Care downtime incident", careURL(c.site_id), 0);
      for (const [label, value] of [
        ["Registrar expiry", c.expiry],
        ["Observed TLS expiry", c.tls_until?.slice(0, 10)],
      ])
        if (
          value &&
          (period !== "Action queue" ||
            withinReminder({ due_on: value, reminder_days: 30 }, today))
        )
          push(c.name, value, label, careURL(c.site_id), 2);
    }
    for (const t of data.tasks.filter((t) => !t.done && selectSite(t.site_id)))
      push(
        t.title,
        t.due_on,
        t.priority + " · " + siteName(t.site_id),
        careURL(t.site_id),
        t.priority === "Urgent" ? 0 : 3,
      );
    for(const i of data.invoices){
      const p=data.projects.find(p=>p.id===i.project_id);
      if(p&&selectSite(p.website_id)&&i.paid_cents<i.total_cents)push("Invoice "+i.number,i.due_on,"Balance due · "+p.title,projectURL(p).replace("section=support","section=invoices"));
    }
    for (const t of data.work) {
      const p = data.projects.find((p) => p.id === t.project_id);
      if (p && selectSite(p.website_id))
        push(
          t.title,
          t.due_on,
          "Project task · " + p.title,
          projectURL(p).replace("section=support", "section=delivery"),
        );
    }
    for (const p of data.projects.filter(
      (p) => p.due_on && selectSite(p.website_id),
    ))
      push(
        p.title,
        p.due_on,
        "Project deadline",
        projectURL(p).replace("&section=support", ""),
      );
    for (const { e, p } of pending())
      push(
        e.title,
        null,
        e.kind === "Support" ? "Customer support" : "Awaiting approval",
        projectURL(p).replace(
          "section=support",
          e.kind === "Support" ? "section=support" : "section=review",
        ),
        2,
      );
    const view = options(
      ["Action queue", "Today", "Upcoming", "Calendar"],
      period,
    );
    view.onchange = () => {
      period = view.value;
      draw();
    };
    parent.append(labelled("Schedule view", view));
    if (period === "Calendar") {
      const picker = tag("input");
      picker.type = "month";
      picker.value = month;
      picker.onchange = () => {
        month = picker.value || today.slice(0, 7);
        draw();
      };
      parent.append(labelled("Calendar month", picker));
    }
    const filtered = actions.filter(
      (x) =>
        matches(x.title, x.detail) &&
        (period === "Today"
          ? x.date && x.date <= today
          : period === "Upcoming"
            ? x.date > today
            : period === "Calendar"
              ? x.date?.startsWith(month)
              : true),
    );
    filtered.sort(
      (a, b) =>
        (period === "Action queue" ? a.weight - b.weight : 0) ||
        (a.date || "9999").localeCompare(b.date || "9999") ||
        a.title.localeCompare(b.title),
    );
    if (!filtered.length)
      parent.append(
        tag("p", "No matching actions from the available records."),
      );
    const agenda = tag("div");
    if (period === "Calendar") {
      const days = new Map();
      const calendar = tag("div", null, "op-month");
      for (const weekday of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])
        calendar.append(tag("small", weekday));
      const first = new Date(month + "-01T12:00:00");
      const offset = (first.getDay() + 6) % 7;
      for (let i = 0; i < offset; i++) calendar.append(tag("span"));
      for (
        let date = new Date(first);
        day(date).startsWith(month + "-");
        date.setDate(date.getDate() + 1)
      ) {
        const key = day(date);
        const count = filtered.filter((x) => x.date === key).length;
        if (!count) {
          calendar.append(tag("span", String(date.getDate())));
          continue;
        }
        const heading = tag(
          "h3",
          date.toLocaleDateString("en-AU", {
            weekday: "long",
            day: "numeric",
            month: "long",
          }),
        );
        heading.tabIndex = -1;
        const section = tag("section");
        section.append(heading);
        agenda.append(section);
        days.set(key, section);
        const cell = button(String(date.getDate()), () => heading.focus());
        cell.setAttribute("aria-label", key + " · " + count + " scheduled");
        cell.append(tag("small", String(count)));
        calendar.append(cell);
      }
      parent.append(calendar, agenda);
      for (const x of filtered) appendAction(days.get(x.date), x);
    } else {
      parent.append(agenda);
      for (const x of filtered) appendAction(agenda, x);
    }
    function appendAction(container, x) {
      const row = item(
        x.title,
        [x.date, x.detail].filter(Boolean).join(" · "),
        x.href,
      );
      if (x.onOpen) row.append(button("View record", x.onOpen));
      container.append(row);
    }
  }
  function pending() {
    const closed = new Set(
      data.entries
        .filter((e) => ["Resolution", "Approval"].includes(e.kind))
        .map((e) => e.parent_id),
    );
    return data.entries
      .filter(
        (e) => ["Support", "Preview"].includes(e.kind) && !closed.has(e.id),
      )
      .map((e) => ({ e, p: data.projects.find((p) => p.id === e.project_id) }))
      .filter(({ p }) => p && selectSite(p.website_id));
  }
  function finances(parent, rows) {
    parent.append(link("Invoices and recorded payments","?finance"));
    const section = panel(parent, "Expense summary"),
      pick = tag("input");
    pick.type = "month";
    pick.value = month;
    pick.onchange = () => {
      month = pick.value || day().slice(0, 7);
      draw();
    };
    section.append(labelled("Reporting month", pick));
    const totals = spend(rows, month);
    const grid = tag("div", null, "op-metrics");
    section.append(grid);
    if (!rows.some((r) => r.kind === "Expense")) {
      section.append(tag("p", "Record an expense to see totals."));
      return;
    }
    for (const [label, value] of [
      ["Actual · " + month, totals.monthly],
      ["Actual · " + month.slice(0, 4), totals.yearly],
      ["Estimated · " + month, totals.estimate],
      ["Annual recurring forecast", totals.annualRunRate],
    ])
      grid.append(item(money(value), label));
    const categories = new Map();
    for (const { kind, attributes: a } of rows) {
      if (
        kind !== "Expense" ||
        a.basis !== "Actual" ||
        !a.incurred.startsWith(month)
      )
        continue;
      const category = a.category || "Uncategorised";
      categories.set(
        category,
        (categories.get(category) || 0) + cents(a.amount),
      );
    }
    if (categories.size) {
      const breakdown = panel(section, "Actual spending by category");
      for (const [category, value] of [...categories].sort(
        (a, b) => b[1] - a[1],
      )) {
        const line = item(category, money(value)),
          bar = tag("meter");
        bar.min = 0;
        bar.max = Math.max(totals.monthly, 1);
        bar.value = value;
        bar.setAttribute(
          "aria-label",
          category + " share of recorded spending",
        );
        line.append(bar);
        breakdown.append(line);
      }
    }
    for (const b of rows.filter((r) => r.kind === "Budget" && !r.archived)) {
      const actual = spend(
        rows.filter(
          (r) =>
            (!b.site_id || b.site_id === r.site_id) &&
            (!b.project_id || b.project_id === r.project_id),
        ),
        month,
      ).monthly;
      section.append(
        item(
          b.title,
          money(actual) +
            " of " +
            money(cents(b.attributes.amount)) +
            (actual > cents(b.attributes.amount) ? " · Over budget" : ""),
        ),
      );
    }
  }
  function sources(parent) {
    const sites = data.sites.filter(
      (s) =>
        selectSite(s.id) && matches(s.name, s.domain, s.hosting, s.repository),
    );
    if (group === "Domains & hosting")
      for (const s of sites) {
        const c = data.care.find((c) => c.site_id === s.id);
        parent.append(
          item(
            s.name,
            [
              s.domain,
              s.hosting,
              c?.outcome && "Care · " + c.outcome + " · " + c.checked_at,
              c?.expiry && "Registrar expiry " + c.expiry,
              c?.tls_until && "TLS expiry " + c.tls_until,
            ]
              .filter(Boolean)
              .join(" · "),
            siteURL(s.id),
          ),
        );
      }
    if (group === "Integrations") {
      for (const s of sites) {
        const row = item(
          s.name,
          s.adapter + " · recorded website adapter",
          "?extensions&site=" + s.id,
        );
        parent.append(row);
        if (s.repository) {
          const b = button("Check GitHub deployments", async () => {
              b.disabled = true;
              try {
                output.textContent = await lastDeployment(s.repository);
              } catch (e) {
                output.textContent = e.message;
              } finally {
                b.disabled = false;
              }
            }),
            output = tag("output");
          row.append(b, output);
        }
      }
      for (const i of data.installs.filter(
        (i) => selectSite(i.site_id) && matches(i.kind, siteName(i.site_id)),
      ))
        parent.append(
          item(
            i.kind + " · " + siteName(i.site_id),
            (i.enabled ? "Enabled" : "Disabled") +
              (i.observed_at
                ? " · Observed " + i.observed_at
                : " · Installation unverified"),
            "?extensions&site=" + i.site_id,
          ),
        );
    }
    if (group === "Support & incidents") {
      if (scope && !missing.includes("rules")) {
        const rule = data.rules.find((r) => r.site_id === scope),
          settings = panel(parent, "Downtime follow-up");
        settings.append(
          tag(
            "p",
            "When Care records a new downtime incident, create an urgent issue for " +
              siteName(scope) +
              ".",
          ),
        );
        const toggle = button(
          rule?.enabled ? "Disable downtime rule" : "Enable downtime rule",
          async () => {
            toggle.disabled = true;
            try {
              await rpc("infrastructure_watch", {
                site: scope,
                active: !rule?.enabled,
              });
              await load();
            } catch (e) {
              status(e.message);
              toggle.disabled = false;
            }
          },
        );
        settings.append(toggle);
      } else if (!scope)
        parent.append(
          tag("p", "Choose a website to configure its downtime rule."),
        );
      for (const run of data.monitor.filter(
        (r) =>
          selectSite(r.site_id) && matches(siteName(r.site_id), "downtime"),
      )) {
        const row = item(
          siteName(run.site_id) + " · downtime follow-up",
          (run.task_id ? "Care issue created" : "Failed · " + run.error_code) +
            " · " +
            run.ran_at +
            " · attempts " +
            run.attempts,
          careURL(run.site_id),
        );
        if (!run.task_id && run.attempts < 5) {
          const b = button("Retry follow-up", async () => {
            b.disabled = true;
            try {
              await rpc("infrastructure_retry", { observation: run.check_id });
              await load();
            } catch (e) {
              status(e.message);
              b.disabled = false;
            }
          });
          row.append(b);
        }
        parent.append(row);
      }
      const resolved = new Set(
        data.entries
          .filter((e) => e.kind === "Resolution")
          .map((e) => e.parent_id),
      );
      for (const entry of data.entries.filter((e) => e.kind === "Support")) {
        const project = data.projects.find((p) => p.id === entry.project_id);
        if (
          project &&
          selectSite(project.website_id) &&
          matches(entry.title, project.title)
        )
          parent.append(
            item(
              entry.title,
              (resolved.has(entry.id)
                ? "Resolved request"
                : "Open customer request") +
                " · " +
                project.title,
              projectURL(project),
            ),
          );
      }
      for (const s of sites) {
        const c = data.care.find((c) => c.site_id === s.id);
        parent.append(
          item(
            s.name,
            c?.outage
              ? "Downtime detected"
              : "Manage maintenance and incidents",
            careURL(s.id),
          ),
        );
      }
      for (const t of data.tasks.filter(
        (t) =>
          selectSite(t.site_id) &&
          matches(t.title, t.resolution, siteName(t.site_id)),
      )) {
        const row = item(
          t.title,
          [t.done ? "Resolved" : t.priority, t.due_on, t.resolution]
            .filter(Boolean)
            .join(" · "),
          careURL(t.site_id),
        );
        parent.append(row);
        if (t.done && t.resolution && !missing.includes("records"))
          row.append(
            button("Draft troubleshooting article", () =>
              create("Article", {
                site_id: t.site_id,
                task_id: t.id,
                title: t.title,
                notes: t.resolution,
                attributes: { folder: "Troubleshooting" },
              }),
            ),
          );
      }
    }
  }
  function draw() {
    root.replaceChildren();
    const h = tag("h1", "Operations Centre");
    h.tabIndex = -1;
    root.append(h);
    const nav = tag("nav", null, "op-tabs");
    nav.setAttribute("aria-label", "Operations sections");
    for (const name of Object.keys(groups)) {
      const b = button(name, () => {
        group = name;
        text = "";
        navigate();
      });
      if (name === group) b.setAttribute("aria-current", "page");
      nav.append(b);
    }
    root.append(nav);
    const bar = tag("div", null, "op-tools"),
      site = options(
        [["All websites", ""], ...data.sites.map((s) => [s.name, s.id])],
        scope,
      ),
      search = tag("input");
    search.type = "search";
    search.value = text;
    site.onchange = () => {
      scope = site.value;
      navigate();
    };
    bar.append(
      labelled("Website filter", site),
      labelled("Search records", search),
      button("Refresh", load),
    );
    root.append(bar);
    if (missing.length) {
      const note = tag("p", "Unable to load " + missing.join(", ") + ". ");
      note.append(link("Check database activation", guide));
      root.append(note);
    }
    const body = tag("div");
    root.append(body);
    const rows = data.records.filter((r) => selectSite(r.site_id));
    function results() {
      body.replaceChildren(tag("h2", group), tag("p", summaries[group]));
      if (scope) {
        const customer = data.customers.find(
          (c) =>
            c.id ===
            data.associations.find((x) => x.site_id === scope)?.customer_id,
        );
        if (customer)
          body.append(
            link(
              "Customer · " + (customer.business || customer.name),
              "client-space.html?customer=" + customer.id,
            ),
          );
      }
      if (group === "Overview" && !text) {
        const metrics = tag("div", null, "op-metrics");
        const available = (key, n) =>
          missing.includes(key) ? "Unavailable" : String(n);
        metrics.append(
          item(
            available(
              "sites",
              data.sites.filter((s) => selectSite(s.id)).length,
            ),
            "Registered websites",
            "?websites",
          ),
          item(
            available(
              "installs",
              data.installs.filter((i) => selectSite(i.site_id) && i.enabled)
                .length,
            ),
            "Enabled extensions",
            "?extensions" + (scope ? "&site=" + scope : ""),
          ),
          item(
            available(
              "tasks",
              data.tasks.filter(
                (t) => selectSite(t.site_id) && !t.done && t.care_issue,
              ).length,
            ),
            "Open Care issues",
            scope ? careURL(scope) : "?care",
          ),
        );
        body.append(metrics);
      }
      if (group === "Overview") {
        queue(body, rows);
        if (!text) return;
      }
      if (group === "Resources & expenses" && !missing.includes("records"))
        finances(body, rows);
      const kinds = groups[group];
      if (kinds.length) {
        const actions = tag("div", null, "web-actions");
        if (!missing.includes("records"))
          for (const k of kinds)
            actions.append(button("New " + k.toLowerCase(), () => create(k)));
        body.append(actions);
        const archive = tag("input");
        archive.type = "checkbox";
        archive.checked = archived;
        archive.onchange = () => {
          archived = archive.checked;
          results();
        };
        body.append(labelled("Include archived", archive));
      }
      if (kinds.length || group === "Overview") {
        const list = rows.filter(
          (r) =>
            (kinds.includes(r.kind) || group === "Overview") &&
            (!r.archived || archived) &&
            matches(
              r.title,
              r.kind,
              r.notes,
              siteName(r.site_id),
              ...Object.values(r.attributes),
            ),
        );
        if (group === "Releases & changes") {
          const timeline = [
            ...list.map((r) => ({ date: r.updated_at, record: r })),
            ...[
              ...data.releases,
              ...data.native.map((r) => ({ ...r, site_id: nativeSite })),
            ]
              .filter(
                (r) =>
                  selectSite(r.site_id) &&
                  matches(siteName(r.site_id), "Content", r.revision),
              )
              .map((r) => ({ date: r.published_at, release: r })),
          ].sort((a, b) => b.date.localeCompare(a.date));
          if (!timeline.length)
            body.append(tag("p", "No changes or content versions available."));
          for (const event of timeline) {
            body.append(tag("time", event.date.slice(0, 10)));
            if (event.record) showRecord(event.record, body);
            else {
              const r = event.release;
              body.append(
                item(
                  siteName(r.site_id) + " · content revision " + r.revision,
                  r.published_at,
                  siteURL(r.site_id),
                ),
              );
            }
          }
          return;
        }
        if (!list.length && kinds.length)
          body.append(tag("p", "No matching operations records."));
        list.sort(
          (a, b) =>
            Number(b.attributes.favourite === "Yes") -
            Number(a.attributes.favourite === "Yes"),
        );
        for (const r of list) showRecord(r, body);
      }
      sources(body);
    }
    search.oninput = () => {
      text = search.value;
      results();
    };
    results();
  }
  await load();
}
