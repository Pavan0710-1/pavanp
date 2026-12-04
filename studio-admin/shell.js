// Only mounted after the existing administrator RPC has authorised this session.
import { tag } from "../assets/studio/model.js";

const base = "/studio-admin/";
const destinations = [
  ["Overview", "Today", "?today", "today"],
  ["Sales and CRM", "Project requests", "#requests", "inbox"],
  ["Sales and CRM", "Customers & leads", "?crm", "people"],
  [
    "Customers and projects",
    "Client workspaces",
    "client-space.html",
    "project",
  ],
  ["Websites and content", "Website directory", "?websites", "sites"],
  ["Websites and content", "Visual editor", "", "editor"],
  ["Websites and content", "Adaptive experiences", "?panel=adaptive", "adaptive"],
  ["Extensions", "Connect library", "?extensions", "connect"],
  [
    "Intelligence and analytics",
    "Website intelligence",
    "?intelligence",
    "chart",
  ],
  ["Care and maintenance", "PAVANP Care", "?care", "pulse"],
  ["Business operations", "Operations centre", "?operations", "ops"],
  ["Business operations", "Finance", "?finance", "finance"],
  ["Settings", "Business setup", "?setup", "setup"],
  ["Settings", "Site settings", "?panel=design", "settings"],
];
const strokes = {
  adaptive: "M3 4h18v16H3z M3 10h18 M10 10v10",
  finance: "M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8 M8 12h8",
  setup: "M3 4h18v16H3z M6 11l4 4 8-8",
  today: "M3 4h7v7H3z M14 4h7v4h-7z M14 12h7v8h-7z M3 15h7v5H3z",
  inbox: "M3 14l3-9h12l3 9v5H3z M3 14h5l2 3h4l2-3h5",
  people:
    "M4 20v-2a5 5 0 0110 0v2 M13 5a3 3 0 010 6 M17 14a4 4 0 014 4 M12 8a3 3 0 11-6 0 3 3 0 016 0",
  project: "M3 7V5h7l2 3h9v12H3z",
  sites: "M3 4h18v15H3z M3 9h18 M6 6.5h1",
  editor: "M3 4h18v16H3z M8 4v16 M16 12l-4-2 1 6z",
  connect: "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M17 13v8 M13 17h8",
  chart: "M3 4v16h18 M7 16v-4 M12 16V8 M17 16v-6",
  pulse: "M2 12h5l3-8 4 16 3-8h5",
  ops: "M3 8h18v12H3z M8 8V4h8v4 M3 12l9 2 9-2",
  settings: "M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6",
  menu: "M3 5h18v14H3z M9 5v14",
  search: "M16 10a6 6 0 11-12 0 6 6 0 0112 0 M15 15l6 6",
  bell: "M5 17h14l-2-4V9a5 5 0 00-10 0v4z M10 20h4",
  plus: "M12 5v14 M5 12h14",
};
function icon(key) {
  const ns = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(ns, "svg"),
    path = document.createElementNS(ns, "path");
  for (const [name, value] of Object.entries({
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.6",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  }))
    svg.setAttribute(name, value);
  path.setAttribute("d", strokes[key]);
  svg.append(path);
  return svg;
}
function link(label, path, glyph) {
  const a = tag("a");
  a.href = base + path;
  a.title = label;
  if (glyph) a.append(icon(glyph));
  a.append(tag("span", label));
  return a;
}
function control(label, key, run) {
  const b = tag("button");
  b.type = "button";
  b.append(icon(key));
  b.title = label;
  b.setAttribute("aria-label", label);
  b.onclick = run;
  return b;
}
function current() {
  const q = new URLSearchParams(location.search);
  if (location.pathname.endsWith("client-space.html")) return "project";
  if (location.hash.startsWith("#request")) return "inbox";
  if (
    location.hash.startsWith("#crm") ||
    location.hash.startsWith("#customer-for")
  )
    return "people";
  if (q.has("website")) return "sites";
  if (q.has("panel"))
    return q.get("panel") === "adaptive" ? "adaptive" : q.get("panel") === "design" ? "settings" : "editor";
  return (
    destinations.find(
      ([, , path]) => path.startsWith("?") && q.has(path.slice(1)),
    )?.[3] || "editor"
  );
}
export function mountShell(api, accountId) {
  const body = document.body,
    bar = document.querySelector(".studio-top");
  const rail = tag("aside", null, "app-rail");
  rail.id = "app-rail";
  const brand = link("PAVANP", "?today");
  brand.className = "app-brand";
  brand.prepend(tag("b", "P."));
  brand.append(tag("small", "Studio"));
  rail.append(brand);
  const navigation = tag("nav");
  navigation.setAttribute("aria-label", "Studio workspaces");
  rail.append(navigation);
  const crumb = tag("span", null, "app-crumb"),
    actions = tag("div", null, "app-actions");
  const dialog = tag("dialog", null, "command-dialog"),
    heading = tag("h2"),
    close = tag("button", "Close"),
    tools = tag("div", null, "command-title"),
    panel = tag("div");
  heading.id = "command-heading";
  dialog.setAttribute("aria-labelledby", heading.id);
  close.onclick = () => dialog.close();
  tools.append(heading, close);
  dialog.append(tools, panel);
  let generation = 0,
    timer;
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.close();
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      dialog.close();
  });
  dialog.onclose = () => {
    generation++;
    clearTimeout(timer);
    panel.replaceChildren();
  };
  function open(title) {
    clearTimeout(timer);
    generation++;
    heading.textContent = title;
    panel.replaceChildren();
    if (!dialog.open) dialog.showModal();
  }
  function group(title) {
    const box = tag("div", null, "command-group");
    box.append(tag("h3", title));
    panel.append(box);
    return box;
  }
  // Session history is per signed-in identity and contains only registered workspace paths or record IDs.
  const historyKey = "pp-workspaces:" + accountId;
  const validRecord =
    /^(?:\?(?:crm&customer|website)=[a-f\d-]{36}|client-space\.html\?customer=[a-f\d-]{36}&project=[a-f\d-]{36})$/i;
  function recent() {
    if (!accountId) return [];
    try {
      return JSON.parse(sessionStorage.getItem(historyKey) || "[]")
        .filter(
          (path) =>
            destinations.some((d) => d[2] === path) || validRecord.test(path),
        )
        .slice(0, 6);
    } catch {
      return [];
    }
  }
  function remember(path) {
    if (accountId)
      try {
        sessionStorage.setItem(
          historyKey,
          JSON.stringify(
            [path, ...recent().filter((v) => v !== path)].slice(0, 6),
          ),
        );
      } catch {}
  }
  function context(label) {
    crumb.querySelector("em")?.remove();
    if (label) {
      const item = tag("em", label);
      item.title = label;
      crumb.append(item);
    }
  }
  addEventListener("studio-context", (event) => {
    context(event.detail?.label);
    if (validRecord.test(event.detail?.path)) remember(event.detail.path);
  });
  function refresh() {
    const active = destinations.find((d) => d[3] === current());
    navigation.replaceChildren();
    let last = "";
    for (const [section, label, path, key] of destinations) {
      if (section !== last) navigation.append(tag("h2", section));
      last = section;
      const a = link(label, path, key);
      if (key === active[3]) a.setAttribute("aria-current", "page");
      navigation.append(a);
    }
    crumb.replaceChildren(
      tag("span", "Studio"),
      tag("i", "/"),
      tag("strong", active[1]),
    );
    const q = new URLSearchParams(location.search);
    const here =
      current() === "project"
        ? "client-space.html?customer=" +
          q.get("customer") +
          "&project=" +
          q.get("project")
        : location.search;
    remember(validRecord.test(here) ? here : active[2]);
  }
  function commands() {
    open("Search Studio");
    const input = tag("input");
    input.type = "search";
    input.placeholder = "Workspace, customer, project or website";
    input.setAttribute("aria-label", "Search workspaces and records");
    panel.append(input);
    const results = tag("div", null, "command-results");
    panel.append(results);
    function draw() {
      const turn = ++generation;
      clearTimeout(timer);
      const term = input.value.trim().slice(0, 120);
      results.replaceChildren();
      const routes = destinations.filter((d) =>
        (d[0] + " " + d[1]).toLowerCase().includes(term.toLowerCase()),
      );
      for (const [, label, path, key] of routes)
        results.append(link(label, path, key));
      if (!term) {
        const previous = recent().slice(1);
        if (previous.length) results.append(tag("h3", "Recent"));
        for (const path of previous) {
          const route = destinations.find((d) => d[2] === path);
          if (route) {
            results.append(link(route[1], path, route[3]));
            continue;
          }
          const project = path.startsWith("client-space"),
            customer = path.startsWith("?crm");
          const query = new URL(path, location.origin + base).searchParams;
          const id = query.get(
            project ? "project" : customer ? "customer" : "website",
          );
          const column = project ? "title" : "name",
            table = project
              ? "client_projects"
              : customer
                ? "crm_customers"
                : "studio_websites";
          const item = link(
            project
              ? "Project record"
              : customer
                ? "Customer record"
                : "Website record",
            path,
          );
          results.append(item);
          api("/rest/v1/" + table + "?select=" + column + "&id=eq." + id)
            .then(([row]) => {
              if (turn !== generation) return;
              if (row) {
                item.textContent = row[column];
                item.title = row[column];
              } else item.remove();
            })
            .catch(() => {});
        }
        return;
      }
      if (term.length < 2) return;
      timer = setTimeout(async () => {
        const contains = "ilike.*" + term.replace(/[%_*\\]/g, "\\$&") + "*";
        const read = (table, select, column) =>
          api(
            "/rest/v1/" +
              table +
              "?" +
              new URLSearchParams({
                select,
                [column]: contains,
                limit: "8",
                order: column,
              }),
          );
        const batches = await Promise.allSettled([
          api("/rest/v1/rpc/crm_find_customers", {
            method: "POST",
            body: JSON.stringify({
              term,
              include_archived: false,
              sort_by: "name",
              page_offset: 0,
            }),
          }),
          read("client_projects", "id,customer_id,title", "title"),
          read("studio_websites", "id,name", "name"),
        ]);
        if (turn !== generation || !dialog.open) return;
        for (const [index, batch] of batches.entries()) {
          const name = ["Customers", "Projects", "Websites"][index];
          if (batch.status === "rejected") {
            results.append(tag("p", name + " search unavailable."));
            continue;
          }
          if (!batch.value.length) continue;
          results.append(tag("h3", name));
          for (const r of batch.value.slice(0, 8))
            results.append(
              link(
                r.name || r.title,
                [
                  "?crm&customer=" + r.id,
                  "client-space.html?customer=" +
                    r.customer_id +
                    "&project=" +
                    r.id,
                  "?website=" + r.id,
                ][index],
              ),
            );
        }
        if (!results.childElementCount)
          results.append(tag("p", "No matching workspaces or records."));
      }, 220);
    }
    input.oninput = draw;
    input.onkeydown = (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        results.querySelector("a")?.focus();
      }
    };
    draw();
    input.focus();
  }
  function create() {
    open("Create in Studio");
    const box = group("Choose a record");
    box.append(
      link("Add customer", "?crm&create=customer", "people"),
      link(
        "Create project for a customer",
        "client-space.html?create=project",
        "project",
      ),
      link("Register website", "?websites&create=website", "sites"),
      link("Add content page", "?panel=new-page", "editor"),
    );
  }
  async function alerts() {
    open("Notifications");
    const turn = generation;
    const load = tag("p", "Loading recent alerts…");
    panel.append(load);
    const sources = await Promise.allSettled([
      api(
        "/rest/v1/care_checks?select=site_id,alert,checked_at&alert=not.is.null&order=checked_at.desc&limit=8",
      ),
      api(
        "/rest/v1/crm_reminders?select=title,customer_id,due_on&done=eq.false&due_on=lte." +
          new Intl.DateTimeFormat("en-CA", {
            timeZone: "Australia/Sydney",
          }).format(new Date()) +
          "&order=due_on&limit=8",
      ),
    ]);
    if (!dialog.open || turn !== generation) return;
    load.remove();
    for (const [i, result] of sources.entries()) {
      const box = group(i ? "Due follow-ups" : "Recent maintenance alerts");
      if (result.status === "rejected") {
        box.append(tag("p", "This source is unavailable."));
        continue;
      }
      if (!result.value.length)
        box.append(tag("p", i ? "No follow-ups due." : "No recorded alerts."));
      for (const r of result.value)
        box.append(
          link(
            i
              ? r.title + " · " + r.due_on
              : r.alert + " · " + new Date(r.checked_at).toLocaleDateString(),
            i ? "?crm&customer=" + r.customer_id : "?care&site=" + r.site_id,
          ),
        );
    }
  }
  const menu = control("Toggle workspace navigation", "menu", () => {
    const mobile = matchMedia("(max-width:760px)").matches;
    body.classList.toggle(mobile ? "rail-open" : "rail-small");
    if (!mobile)
      try {
        sessionStorage.setItem(
          "pp-studio-compact",
          String(body.classList.contains("rail-small")),
        );
      } catch {}
    syncMenu();
  });
  menu.setAttribute("aria-controls", rail.id);
  function syncMenu() {
    const mobile = matchMedia("(max-width:760px)").matches,
      open = mobile && body.classList.contains("rail-open");
    try {
      body.classList.toggle(
        "rail-small",
        !mobile && sessionStorage.getItem("pp-studio-compact") === "true",
      );
    } catch {}
    menu.setAttribute(
      "aria-expanded",
      String(mobile ? open : !body.classList.contains("rail-small")),
    );
    for (const node of body.querySelectorAll(
      ":scope > main,:scope > .shell,:scope > .studio-top",
    ))
      node.inert = open;
    if (open) {
      rail.setAttribute("role", "dialog");
      rail.setAttribute("aria-modal", "true");
      rail.setAttribute("aria-label", "Workspace navigation");
    } else {
      rail.removeAttribute("role");
      rail.removeAttribute("aria-modal");
      rail.removeAttribute("aria-label");
    }
    if (open) rail.querySelector("[aria-current]")?.focus();
  }
  const dismiss = tag("button", null, "rail-dismiss");
  dismiss.setAttribute("aria-label", "Close navigation");
  dismiss.onclick = () => {
    body.classList.remove("rail-open");
    syncMenu();
    menu.focus();
  };
  const search = control("Search Studio", "search", commands);
  search.append(tag("span", "Search"), tag("kbd", "⌘ / Ctrl K"));
  const quick = control("Create record", "plus", create);
  quick.append(tag("span", "Create"));
  actions.append(search, quick, control("Notifications", "bell", alerts));
  const appearance =
    document.querySelector("#appearance") || document.querySelector("#theme");
  const account = tag("a", "Account ↗");
  account.href = "/#/account";
  const foot = tag("footer");
  foot.append(appearance, account);
  rail.append(foot);
  const exitMenu = tag("button", "Close navigation");
  exitMenu.className = "rail-close";
  exitMenu.onclick = () => dismiss.click();
  foot.prepend(exitMenu);
  rail.addEventListener("keydown", (event) => {
    if (!body.classList.contains("rail-open") || event.key !== "Tab") return;
    const targets = rail.querySelectorAll("a,button");
    if (event.shiftKey && document.activeElement === targets[0]) {
      event.preventDefault();
      targets[targets.length - 1].focus();
    } else if (
      !event.shiftKey &&
      document.activeElement === targets[targets.length - 1]
    ) {
      event.preventDefault();
      targets[0].focus();
    }
  });
  const scope = document.querySelector("#site-switch-wrap");
  bar.replaceChildren(menu, crumb);
  if (scope) bar.append(scope);
  bar.append(actions);
  body.prepend(rail, dismiss);
  body.append(dialog);
  body.classList.add("managed");
  refresh();
  syncMenu();
  matchMedia("(max-width:760px)").addEventListener("change", () => {
    body.classList.remove("rail-open");
    syncMenu();
  });
  addEventListener("hashchange", () => {
    body.classList.remove("rail-open");
    syncMenu();
    refresh();
  });
  navigation.addEventListener("click", () => {
    if (body.classList.contains("rail-open")) dismiss.click();
  });
  addEventListener("keydown", (e) => {
    if (
      (e.metaKey || e.ctrlKey) &&
      e.key.toLowerCase() === "k" &&
      !body.classList.contains("rail-open") &&
      !document.querySelector("dialog[open]:not(.command-dialog)")
    ) {
      e.preventDefault();
      dialog.open ? dialog.close() : commands();
    }
    if (e.key === "Escape" && body.classList.contains("rail-open"))
      dismiss.click();
  });
}
