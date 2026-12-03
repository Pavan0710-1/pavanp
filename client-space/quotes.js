import { tag } from "../assets/studio/model.js";
const money = (cents) =>
  new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(
    cents / 100,
  );
function cents(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(value))
    throw Error("Use an AUD amount with at most two decimal places.");
  const [whole, decimal = ""] = value.split(".");
  return Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
}
export async function quotations(
  parent,
  { project, staff, readOnly, read, rpc, form, button, load },
) {
  const quotes = await read(
    "ops_quotes",
    "select=*&project_id=eq." +
      project.id +
      "&order=version.desc" +
      (readOnly ? "&state=neq.Draft" : ""),
  );
  if (!quotes.length)
    parent.append(tag("p", "No quotations available for this project."));
  for (const q of quotes) {
    const sheet = tag("article", null, "card quote");
    parent.append(sheet);
    sheet.append(
      tag("small", "PAVANP · " + project.title),
      tag("h2", "Quotation v" + q.version + " · " + q.state),
      tag("p", "Valid until " + q.valid_until),
      tag("p", q.scope),
    );
    const table = tag("table", null, "quote-items");
    table.setAttribute("aria-label", "Quoted items");
    const header = table.createTHead().insertRow();
    for (const label of ["Item", "Quantity", "Unit price", "Billing"])
      header.append(tag("th", label));
    const body = table.createTBody();
    for (const i of q.items) {
      const row = body.insertRow();
      for (const value of [i.name, i.qty, money(i.cents), i.cycle])
        row.insertCell().textContent = value;
    }
    sheet.append(table);
    if (q.discount_cents)
      sheet.append(tag("p", "One-off discount " + money(q.discount_cents)));
    sheet.append(
      tag(
        "strong",
        money(q.once_cents) +
          " one-off · " +
          money(q.monthly_cents) +
          " monthly",
      ),
      tag("p", q.terms),
    );
    if (q.decided_at)
      sheet.append(
        tag(
          "small",
          "Decision recorded " + new Date(q.decided_at).toLocaleString("en-AU"),
        ),
      );
    sheet.append(
      button("Print / save PDF", () => {
        sheet.classList.add("printing");
        try {
          window.print();
        } finally {
          sheet.classList.remove("printing");
        }
      }),
    );
    const choices =
      staff && q.state === "Draft" && q === quotes[0]
        ? ["Shared"]
        : !staff && !readOnly && q.state === "Shared"
          ? ["Accepted", "Declined"]
          : [];
    for (const choice of choices)
      sheet.append(
        button(
          {
            Shared: "Share with customer",
            Accepted: "Accept quotation",
            Declined: "Decline quotation",
          }[choice],
          async () => {
            if (
              !confirm(
                "Record " +
                  choice.toLowerCase() +
                  " for quotation v" +
                  q.version +
                  "?",
              )
            )
              return;
            await rpc("ops_quote_action", { quote: q.id, decision: choice });
            await load();
          },
        ),
      );
  }
  if (!staff) return;
  const prev = quotes[0],
    box = tag("section", null, "card"),
    items = tag("div", null, "quote-editor");
  parent.append(box);
  box.append(
    tag("h2", prev ? "Prepare revised quotation" : "Prepare quotation"),
  );
  const draft = form(
    box,
    "Save new draft revision",
    [
      [
        "Scope, milestones, revisions and schedule",
        { multi: true, required: true, value: prev?.scope },
      ],
      [
        "One-off discount (AUD)",
        { value: ((prev?.discount_cents || 0) / 100).toFixed(2) },
      ],
      ["Terms", { multi: true, value: prev?.terms }],
      [
        "Valid until",
        { type: "date", required: true, value: prev?.valid_until },
      ],
    ],
    (v) => {
      const lines = Array.from(items.querySelectorAll("fieldset"), (row) => ({
        name: row.elements.namedItem("description").value.trim(),
        qty: row.elements.namedItem("quantity").value,
        cents: cents(row.elements.namedItem("price").value),
        cycle: row.elements.namedItem("billing").value,
      }));
      return rpc("ops_quote_draft", {
        project: project.id,
        prior: prev?.version || 0,
        scope_text: v["Scope, milestones, revisions and schedule"],
        terms_text: v.Terms,
        lines,
        discount: cents(v["One-off discount (AUD)"]),
        expiry: v["Valid until"],
      });
    },
  );
  const add = button("Add line item", () => {
    const row = addLine();
    row.querySelector("input").focus();
    draft.dispatchEvent(new Event("input"));
  });
  draft.children[1].before(items, add);
  function synchronise() {
    const rows = Array.from(items.children);
    rows.forEach((row, i) => {
      row.querySelector("legend").textContent = "Line item " + (i + 1);
      row.querySelector("button").disabled = rows.length === 1;
    });
  }
  function addLine(item = {}) {
    const row = tag("fieldset");
    row.append(tag("legend"));
    const columns = [
      ["Description", "description", "text", item.name],
      ["Quantity", "quantity", "number", item.qty ?? 1],
      [
        "Unit price (AUD)",
        "price",
        "number",
        item.cents == null ? "" : (item.cents / 100).toFixed(2),
      ],
      ["Billing", "billing", "select", item.cycle || "Once"],
    ];
    for (const [label, name, type, value] of columns) {
      const wrap = tag("label", label),
        input = tag(type === "select" ? "select" : "input");
      input.name = name;
      input.required = true;
      if (type === "select")
        for (const cycle of ["Once", "Monthly"])
          input.add(new Option(cycle, cycle));
      else input.type = type;
      if (type === "number") {
        input.min = name === "quantity" ? "1" : "0";
        input.step = name === "quantity" ? "1" : "0.01";
        input.max = name === "quantity" ? "999" : "9999999.99";
      }
      input.value = value ?? "";
      wrap.append(input);
      row.append(wrap);
    }
    row.append(
      button("Remove item", () => {
        row.remove();
        synchronise();
        add.focus();
        draft.dispatchEvent(new Event("input"));
      }),
    );
    items.append(row);
    synchronise();
    return row;
  }
  for (const item of prev?.items?.length ? prev.items : [{}]) addLine(item);
}
