import { tag } from "../assets/studio/model.js";
import { money, spend, cents } from "./operations/model.js";
import {
  labelled,
  link,
  button,
  download,
  options,
} from "./operations/editor.js";

export const setupGuide =
  "https://github.com/Pavan0710-1/pavanp/blob/main/FINANCE.md";
export async function finance(root, api, status) {
  root.hidden = false;
  root.setAttribute("aria-label", "Finance");
  root.classList.add("operations-centre");
  const month = tag("input");
  month.type = "month";
  month.value = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Sydney",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  // Some engines format year/month in locale-specific order.
  if (!month.value) month.value = new Date().toISOString().slice(0, 7);
  const filter = options(
      ["All invoices", "Draft", "Outstanding", "Settled", "Withdrawn"],
      "All invoices",
    ),
    search = tag("input");
  search.type = "search";
  async function all(path) {
    const rows = [];
    for (let offset = 0; ; offset += 250) {
      const page = await api(
        "/rest/v1/" + path + "&offset=" + offset + "&limit=250",
      );
      rows.push(...page);
      if (page.length < 250) return rows;
    }
  }
  async function render() {
    root.replaceChildren(
      tag("small", "BUSINESS OPERATIONS"),
      tag("h1", "Finance"),
    );
    let profile, invoices, movements, projects, quotes;
    try {
      [[profile], invoices, movements, projects, quotes] = await Promise.all([
        all("finance_profile?select=*&order=singleton"),
        all(
          "finance_invoices?select=id,project_id,number,title,state,issued_on,due_on,total_cents,paid_cents,cycle&order=created_at.desc,id",
        ),
        all(
          "finance_movements?select=id,invoice_id,kind,amount_cents,occurred_on,reconciled_at&order=id",
        ),
        all("client_projects?select=id,title,customer_id&order=title,id"),
        all(
          "ops_quotes?select=id,project_id,version&state=eq.Accepted&order=version.desc,id",
        ),
      ]);
    } catch (e) {
      const p = tag(
        "p",
        e.code === "PGRST205"
          ? "Finance requires the Operations and billing migrations through 018. "
          : e.message + " ",
      );
      p.append(link("Open setup", "?setup"));
      root.append(p, button("Retry", render));
      status("Finance data unavailable.");
      return;
    }
    if (!profile) {
      root.append(
        tag(
          "p",
          "The invoice issuer settings record is missing or inaccessible.",
        ),
        link("Open business setup", "?setup"),
        button("Retry", render),
      );
      status("Finance configuration needs attention.");
      return;
    }
    const projectById = new Map(projects.map((p) => [p.id, p]));
    const workspace = (p) =>
      "client-space.html?customer=" +
      p.customer_id +
      "&project=" +
      p.id +
      "&section=invoices";
    const issuer = tag("details");
    issuer.open = !profile.issuer;
    issuer.append(tag("summary", "Invoice issuer settings"));
    const f = tag("form", null, "care-form"),
      inputs = {};
    for (const [key, label] of [
      ["issuer", "Business or trading name"],
      ["abn", "ABN, if applicable"],
      ["gst", "GST registration"],
      ["payment_url", "External payment provider URL"],
      ["instructions", "Customer payment instructions"],
    ]) {
      const input =
        key === "gst"
          ? options(["Unconfigured", "Unregistered", "Registered"], profile.gst)
          : tag(key === "instructions" ? "textarea" : "input");
      input.value = profile[key] || "";
      if (key === "payment_url") input.type = "url";
      if (key === "issuer") input.required = true;
      if (key === "abn") input.pattern = "[0-9]{11}";
      inputs[key] = input;
      f.append(labelled(label, input));
    }
    const save = tag("button", "Save issuer settings");
    f.append(save);
    issuer.append(f);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (
        save.disabled ||
        !confirm("Save these issuer and payment details for future invoices?")
      )
        return;
      save.disabled = true;
      try {
        await api("/rest/v1/rpc/finance_settings", {
          method: "POST",
          body: JSON.stringify({
            expected: profile.revision,
            business: inputs.issuer.value,
            identifier: inputs.abn.value,
            registration: inputs.gst.value,
            provider_link: inputs.payment_url.value,
            payment_note: inputs.instructions.value,
          }),
        });
        await render();
        status("Issuer settings saved.");
      } catch (error) {
        status(error.message);
      } finally {
        save.disabled = false;
      }
    };
    root.append(
      issuer,
      link(
        "Record business expenses",
        "?operations&group=Resources+%26+expenses",
      ),
    );
    let expenses = null;
    try {
      expenses = await all(
        "infrastructure_records?select=kind,title,project_id,attributes,archived&kind=eq.Expense&order=id",
      );
    } catch {
      /* Render unavailable separately. */
    }
    const controls = tag("div", null, "op-tools");
    controls.append(
      labelled("Reporting month", month),
      labelled("Invoice status", filter),
      labelled("Find invoice or project", search),
    );
    root.append(controls);
    const view = tag("section");
    root.append(view);
    function draw() {
      view.replaceChildren();
      const period = month.value;
      if (!period) {
        view.append(
          tag("p", "Choose a reporting month to view the register and export."),
        );
        return;
      }
      const issued = invoices.filter((i) => i.state === "Issued"),
        ledger = movements.filter(
          (m) => m.occurred_on.startsWith(period) && period,
        );
      const payments = ledger
          .filter((m) => m.kind === "Payment")
          .reduce((n, m) => n + m.amount_cents, 0),
        refunds = ledger
          .filter((m) => m.kind === "Refund")
          .reduce((n, m) => n + m.amount_cents, 0);
      view.append(tag("h2", "Recorded activity · " + period));
      const metrics = tag("div", null, "op-metrics");
      view.append(metrics);
      for (const [label, value] of [
        [
          "Issued this month",
          issued
            .filter((i) => i.issued_on?.startsWith(period) && period)
            .reduce((n, i) => n + i.total_cents, 0),
        ],
        ["Payments recorded", payments],
        ["Refunds recorded", refunds],
        ["Net recorded receipts", payments - refunds],
        ["Actual expenses", expenses && spend(expenses, period).monthly],
        [
          "Outstanding · all dates",
          issued.reduce((n, i) => n + i.total_cents - i.paid_cents, 0),
        ],
      ]) {
        const card = tag("article", null, "operation-line");
        card.append(
          tag("strong", value === null ? "Unavailable" : money(value)),
          tag("small", label),
        );
        metrics.append(card);
      }
      if (ledger.length || expenses?.length) {
        const breakdown = tag("details");
        breakdown.append(tag("summary", "Project cash flow · " + period));
        view.append(breakdown);
        const sums = new Map();
        const add = (id, amount) => sums.set(id, (sums.get(id) || 0) + amount);
        const invoiceIndex = new Map(invoices.map((i) => [i.id, i.project_id]));
        for (const m of ledger)
          add(
            invoiceIndex.get(m.invoice_id),
            m.kind === "Refund" ? -m.amount_cents : m.amount_cents,
          );
        for (const e of expenses || [])
          if (
            e.attributes.basis === "Actual" &&
            e.attributes.incurred.startsWith(period)
          )
            add(e.project_id, -cents(e.attributes.amount));
        breakdown.append(
          tag(
            "p",
            expenses
              ? "Net manual receipts less dated actual expenses. Business-wide costs are shown separately."
              : "Expense records unavailable. Amounts include manual receipts and refunds only.",
          ),
        );
        for (const [id, value] of sums) {
          const p = projectById.get(id);
          const line = tag("article", null, "operation-line");
          line.append(
            p
              ? link(p.title, workspace(p))
              : tag("strong", "Unassigned / business-wide"),
            tag("small", money(value)),
          );
          breakdown.append(line);
        }
      }
      view.append(
        button("Export monthly records", () =>
          download(
            JSON.stringify(
              {
                currency: "AUD",
                period,
                issued: issued.filter((i) => i.issued_on.startsWith(period)),
                manualEntries: ledger,
                actualExpenses:
                  expenses
                    ?.filter(
                      (x) =>
                        x.attributes.incurred.startsWith(period) &&
                        x.attributes.basis === "Actual",
                    )
                    .map((x) => ({
                      projectId: x.project_id,
                      title: x.title,
                      ...x.attributes,
                    })) ?? null,
              },
              null,
              2,
            ),
            "pavanp-finance-" + period + ".json",
            "application/json",
          ),
        ),
      );
      view.append(tag("h2", "Invoice register · all dates"));
      let count = 0;
      for (const i of invoices) {
        const p = projectById.get(i.project_id);
        if (!p) continue;
        const state =
          i.state === "Issued"
            ? i.total_cents === i.paid_cents
              ? "Settled"
              : "Outstanding"
            : i.state;
        const label =
          (i.number
            ? "Invoice " + String(i.number).padStart(5, "0")
            : "Draft") +
          " · " +
          i.title;
        if (
          (filter.value !== "All invoices" && filter.value !== state) ||
          !(p.title + " " + label)
            .toLowerCase()
            .includes(search.value.toLowerCase())
        )
          continue;
        const row = tag("article", null, "operation-line");
        row.append(
          link(label, workspace(p)),
          tag(
            "small",
            [
              p.title,
              state,
              "Due " + i.due_on,
              money(i.total_cents - i.paid_cents) + " balance",
            ].join(" · "),
          ),
        );
        view.append(row);
        count++;
      }
      if (!count) view.append(tag("p", "No invoices match this view."));
      view.append(tag("h2", "Bill an accepted quotation"));
      for (const p of projects.filter(
        (p) =>
          quotes.some((q) => q.project_id === p.id) &&
          p.title.toLowerCase().includes(search.value.toLowerCase()),
      ))
        view.append(link(p.title, workspace(p)), tag("br"));
      if (!quotes.length)
        view.append(tag("p", "Accepted project quotations appear here."));
    }
    month.onchange = draw;
    filter.onchange = search.oninput = draw;
    draw();
    status("Finance · manual billing records");
  }
  await render();
}
