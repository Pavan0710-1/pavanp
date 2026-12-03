import { tag } from "../assets/studio/model.js";
import { money, cents, publicUrl } from "../studio-admin/operations/model.js";

const amountInput = (value) => ({
  value: (value / 100).toFixed(2),
  required: true,
  max: 18,
});
function parseAmount(value) {
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(value))
    throw Error("Enter an AUD amount with up to two decimal places.");
  return cents(value);
}
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Sydney",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const idLabel = (i) =>
  i.number ? "Invoice " + String(i.number).padStart(5, "0") : "Invoice draft";
const details = (parent, title) => {
  const block = tag("details");
  block.append(tag("summary", title));
  parent.append(block);
  return block;
};
function invoiceSheet(inv, project, button) {
  const sheet = tag("article", null, "card quote invoice-sheet");
  sheet.append(
    tag("small", inv.issuer?.business || "PAVANP"),
    tag("h2", idLabel(inv)),
    tag("p", project.title + " · " + inv.title),
  );
  if (inv.issuer?.abn) sheet.append(tag("p", "ABN " + inv.issuer.abn));
  if (inv.bill_to) sheet.append(tag("p", "Bill to " + inv.bill_to));
  sheet.append(
    tag(
      "p",
      [
        inv.issued_on && "Issued " + inv.issued_on,
        "Due " + inv.due_on,
        inv.service_month && "Service month " + inv.service_month.slice(0, 7),
      ]
        .filter(Boolean)
        .join(" · "),
    ),
  );
  sheet.append(
    tag("h3", money(inv.total_cents) + " AUD"),
    tag(
      "p",
      inv.issuer?.gst === "Unregistered"
        ? "No GST charged"
        : "GST included " + money(inv.gst_cents),
    ),
    tag("p", "Net payments recorded " + money(inv.paid_cents)),
    tag("strong", "Balance " + money(inv.total_cents - inv.paid_cents)),
  );
  if (inv.issuer?.instructions) sheet.append(tag("p", inv.issuer.instructions));
  const href = publicUrl(inv.issuer?.payment_url);
  if (href && inv.total_cents > inv.paid_cents) {
    const a = tag("a", "Open external payment provider");
    a.href = href;
    sheet.append(a);
  }
  sheet.append(
    button("Print invoice / save PDF", () => {
      sheet.classList.add("printing");
      try {
        window.print();
      } finally {
        sheet.classList.remove("printing");
      }
    }),
  );
  return sheet;
}
export async function invoices(
  parent,
  { project, staff, read, rpc, form, button, load },
) {
  const where = "project_id=eq." + project.id;
  async function all(table, query) {
    const records = [];
    for (let offset = 0; ; offset += 250) {
      const page = await read(table, query + "&limit=250&offset=" + offset);
      records.push(...page);
      if (page.length < 250) return records;
    }
  }
  let rows;
  try {
    rows = await all(
      "finance_invoices",
      "select=*&" +
        where +
        (staff
          ? ""
          : "&state=eq.Issued&customer_id=eq." + project.customer_id) +
        "&order=created_at.desc,id",
    );
  } catch (e) {
    if (!["42P01", "PGRST205"].includes(e.code)) throw e;
    parent.append(
      tag(
        "p",
        staff
          ? "Finance requires database migration 018. Open Studio → Setup for the installation guide."
          : "Invoice access is awaiting activation. Contact PAVANP for billing documents.",
      ),
    );
    return;
  }
  if (!rows.length)
    parent.append(
      tag(
        "p",
        staff
          ? "No invoices for this project."
          : "No issued invoices available for this project.",
      ),
    );
  if (!staff) {
    for (const i of rows) parent.append(invoiceSheet(i, project, button));
    return;
  }
  const [quotes, profileRows] = await Promise.all([
    all(
      "ops_quotes",
      "select=id,version,once_cents,monthly_cents&state=eq.Accepted&" +
        where +
        "&order=version.desc,id",
    ),
    read("finance_profile", "select=issuer,gst"),
  ]);
  if (!parent.isConnected) return;
  const profile = profileRows[0],
    settings = tag("a", "Issuer profile and financial overview");
  settings.href = "/studio-admin/?finance";
  parent.append(settings);
  function editor(box, q, existing) {
    const receipt = existing?.id || crypto.randomUUID(),
      version = existing?.revision || 0;
    const label = existing ? "Save revised draft" : "Save invoice draft";
    const remaining =
      q.once_cents -
      rows
        .filter(
          (i) =>
            i.quote_id === q.id &&
            i.state === "Issued" &&
            i.cycle === "Milestone",
        )
        .reduce((n, i) => n + Number(i.total_cents), 0);
    const cycle = existing?.cycle || (remaining > 0 ? "Milestone" : "Monthly");
    const f = form(
      box,
      label,
      [
        ["Description", { value: existing?.title, required: true, max: 200 }],
        ["Billing basis", { choices: ["Milestone", "Monthly"], value: cycle }],
        [
          "Service month",
          {
            type: "month",
            value: existing?.service_month?.slice(0, 7) || today().slice(0, 7),
          },
        ],
        [
          "Total including any GST (AUD)",
          amountInput(
            existing?.total_cents ??
              (cycle === "Monthly" ? q.monthly_cents : remaining),
          ),
        ],
        ["GST included (AUD)", amountInput(existing?.gst_cents || 0)],
        ["Due date", { type: "date", required: true, value: existing?.due_on }],
      ],
      (v) =>
        rpc("finance_draft", {
          receipt,
          quotation: q.id,
          expected: version,
          description: v.Description,
          billing: v["Billing basis"],
          period:
            v["Billing basis"] === "Monthly"
              ? v["Service month"] + "-01"
              : null,
          amount: parseAmount(v["Total including any GST (AUD)"]),
          tax: parseAmount(v["GST included (AUD)"]),
          due_date: v["Due date"],
        }),
    );
    const basis = f.querySelector("select"),
      period = f.querySelector("[type=month]");
    function display() {
      period.parentElement.hidden = basis.value !== "Monthly";
      period.required = !period.parentElement.hidden;
    }
    basis.addEventListener("change", display);
    display();
  }
  for (const i of rows) {
    if (i.state === "Withdrawn") {
      parent.append(tag("p", "Withdrawn draft · " + i.title));
      continue;
    }
    const sheet = invoiceSheet(i, project, button);
    parent.append(sheet);
    if (i.state === "Draft") {
      const quote = quotes.find((q) => q.id === i.quote_id);
      if (quote) editor(details(parent, "Edit draft · " + i.title), quote, i);
      for (const [label, decision] of [
        ["Issue to customer", "Issued"],
        ["Withdraw draft", "Withdrawn"],
      ]) {
        parent.append(
          button(label, async () => {
            if (
              !confirm(
                label + " — " + i.title + " (" + money(i.total_cents) + ")?",
              )
            )
              return;
            await rpc("finance_decide", {
              receipt: i.id,
              expected: i.revision,
              decision,
            });
            await load();
          }),
        );
      }
      continue;
    }
    const ledger = details(parent, "Private payment records · " + idLabel(i));
    ledger.addEventListener("toggle", async () => {
      if (!ledger.open || ledger.dataset.loaded) return;
      ledger.dataset.loaded = "yes";
      try {
        const movements = await all(
          "finance_movements",
          "select=*&invoice_id=eq." + i.id + "&order=recorded_at,id",
        );
        for (const m of movements) {
          const row = tag(
            "p",
            m.kind +
              " · " +
              money(m.amount_cents) +
              " · " +
              m.occurred_on +
              " · " +
              m.evidence +
              " · " +
              (m.reconciled_at
                ? "Manually reconciled"
                : "Pending reconciliation"),
          );
          ledger.append(row);
          if (!m.reconciled_at)
            row.append(
              button("Mark reconciled", async () => {
                if (
                  confirm(
                    "Record that you checked this entry against your evidence?",
                  )
                ) {
                  await rpc("finance_reconcile", { entry: m.id });
                  await load();
                }
              }),
            );
        }
      } catch (e) {
        ledger.append(tag("p", e.message));
        delete ledger.dataset.loaded;
      }
    });
    const entry = crypto.randomUUID();
    form(
      ledger,
      "Record manual entry",
      [
        ["Entry type", { choices: ["Payment", "Refund"] }],
        ["Amount (AUD)", { required: true }],
        ["Transaction date", { type: "date", required: true, value: today() }],
        ["Private evidence reference", { required: true, max: 400 }],
      ],
      (v) =>
        rpc("finance_record", {
          entry,
          receipt: i.id,
          action: v["Entry type"],
          cents: parseAmount(v["Amount (AUD)"]),
          event_date: v["Transaction date"],
          reference: v["Private evidence reference"],
        }),
    );
  }
  if (!quotes.length)
    parent.append(
      tag(
        "p",
        "Share a quotation and collect the customer’s acceptance to prepare an invoice.",
      ),
    );
  if (!profile?.issuer || profile.gst === "Unconfigured")
    parent.append(
      tag(
        "p",
        "Configure the issuer and GST status in Finance before issuing.",
      ),
    );
  for (const q of quotes) {
    const box = details(
      parent,
      "New invoice from accepted quotation v" + q.version,
    );
    box.append(
      tag(
        "p",
        "Accepted scope · " +
          money(q.once_cents) +
          " one-off after discount · " +
          money(q.monthly_cents) +
          " monthly",
      ),
    );
    editor(box, q);
  }
}
