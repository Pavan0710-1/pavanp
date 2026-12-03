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
const proposalFields = [
  "Introduction",
  "Objectives",
  "Manual observations",
  "Recommended solution",
  "Pages and features",
  "Design direction",
  "Deliverables",
  "Payment milestones",
  "Maintenance options",
];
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
  let supportsProposal = quotes.length
    ? Object.hasOwn(quotes[0], "proposal")
    : false;
  if (!quotes.length && staff) {
    try {
      await read("ops_quotes", "select=proposal&limit=0");
      supportsProposal = true;
    } catch (error) {
      if (!["42703", "PGRST204"].includes(error.code)) throw error;
    }
  }
  if (staff && !supportsProposal)
    parent.append(
      tag(
        "p",
        "Structured proposals require migration 019. Standard quotations are available.",
      ),
    );
  if (!quotes.length)
    parent.append(tag("p", "No quotations available for this project."));
  for (const q of quotes) {
    const expired =
      ["Shared", "Draft"].includes(q.state) &&
      q.valid_until < new Date().toISOString().slice(0, 10);
    const sheet = tag("article", null, "card quote");
    parent.append(sheet);
    sheet.append(
      tag("small", "PAVANP · " + project.title),
      tag(
        "h2",
        "Quotation v" +
          q.version +
          " · " +
          (expired
            ? "Expired"
            : q.revision_request && q.state === "Shared"
              ? "Revision requested"
              : q.state),
      ),
      tag("p", "Valid until " + q.valid_until),
      tag("p", q.scope),
    );
    for (const key of proposalFields)
      if (q.proposal?.[key])
        sheet.append(tag("h3", key), tag("p", q.proposal[key]));
    if (q.audit_snapshot) {
      const a = q.audit_snapshot;
      sheet.append(
        tag("h3", "Website Intelligence observations"),
        tag(
          "p",
          a.url +
            " · " +
            a.device +
            " · report saved " +
            new Date(a.savedAt).toLocaleDateString("en-AU"),
        ),
      );
      for (const finding of a.findings)
        sheet.append(tag("strong", finding.title), tag("p", finding.evidence));
    }
    if (q.revision_request)
      sheet.append(
        tag("h3", "Requested changes"),
        tag("p", q.revision_request),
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
    if (q.state === "Accepted") {
      const a = tag(
        "a",
        staff ? "Prepare an invoice" : "Continue project onboarding",
      );
      const url = new URL(location.href);
      url.searchParams.set("section", staff ? "invoices" : "brief");
      url.searchParams.set("project", project.id);
      a.href = url.href;
      parent.append(a);
    }
    if (
      supportsProposal &&
      !staff &&
      !readOnly &&
      q.state === "Shared" &&
      !expired &&
      !q.revision_request
    ) {
      const box = tag("details");
      box.append(tag("summary", "Request a revised proposal"));
      parent.append(box);
      form(
        box,
        "Submit revision request",
        [["Requested changes", { multi: true, required: true, max: 2000 }]],
        (v) =>
          rpc("agency_request_revision", {
            quotation: q.id,
            reason: v["Requested changes"],
          }),
      );
    }
    const choices =
      staff && !expired && q.state === "Draft" && q === quotes[0]
        ? ["Shared"]
        : !staff && !readOnly && !expired && q.state === "Shared"
          ? q.revision_request
            ? ["Declined"]
            : ["Accepted", "Declined"]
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
  let reports = [];
  if (supportsProposal && project.website_id) {
    try {
      reports = await read(
        "intelligence_reports",
        "select=id,created_at&shared=eq.true&site_id=eq." +
          project.website_id +
          "&customer_id=eq." +
          project.customer_id +
          "&order=created_at.desc&limit=100",
      );
    } catch {
      box.append(
        tag(
          "p",
          "Shared audit reports could not be loaded. You can still prepare a proposal with manual observations.",
        ),
      );
    }
  }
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
      ...(supportsProposal
        ? proposalFields.map((k) => [
            k,
            { multi: true, max: 3500, value: prev?.proposal?.[k] },
          ])
        : []),
      ...(reports.length
        ? [
            [
              "Shared audit evidence",
              {
                choices: [
                  ["None", ""],
                  ...reports.map((r) => [
                    new Date(r.created_at).toLocaleString("en-AU"),
                    r.id,
                  ]),
                ],
                value: prev?.audit_snapshot?.reportId || "",
              },
            ],
          ]
        : []),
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
      return rpc(
        supportsProposal ? "agency_proposal_draft" : "ops_quote_draft",
        {
          ...(supportsProposal
            ? {
                sections: Object.fromEntries(
                  proposalFields.filter((k) => v[k]).map((k) => [k, v[k]]),
                ),
                audit: v["Shared audit evidence"] || null,
              }
            : {}),
          project: project.id,
          prior: prev?.version || 0,
          scope_text: v["Scope, milestones, revisions and schedule"],
          terms_text: v.Terms,
          lines,
          discount: cents(v["One-off discount (AUD)"]),
          expiry: v["Valid until"],
        },
      );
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
  if (supportsProposal && project.source_lead) {
    const importAssessment = button(
      "Use saved opportunity assessment",
      async () => {
        let source;
        try {
          [source] = await read(
            "agency_assessments",
            "select=observations,solution&lead_id=eq." +
              project.source_lead +
              "&limit=1",
          );
        } catch (error) {
          if (error.code === "PGRST205")
            throw Error(
              "Opportunity assessments require database migration 020.",
            );
          throw error;
        }
        if (!source?.observations && !source?.solution)
          throw Error(
            "No customer-facing assessment is saved on the source lead.",
          );
        const updates = [
          ["Manual observations", source.observations],
          ["Recommended solution", source.solution],
        ]
          .filter(([, v]) => v)
          .map(([k, v]) => {
            const field = draft.querySelector('[aria-label="' + k + '"]');
            const value = field.value.includes(v)
              ? field.value
              : [field.value, v].filter(Boolean).join("\n\n");
            if (value.length > field.maxLength)
              throw Error(
                "Shorten the assessment or existing draft text before appending.",
              );
            return [field, value];
          });
        for (const [field, value] of updates) field.value = value;
        draft.dispatchEvent(new Event("input"));
        updates[0][0].focus();
      },
    );
    draft.before(importAssessment);
  }
  if (supportsProposal) {
    const templates = tag("details");
    templates.append(tag("summary", "Reuse a proposal section"));
    draft.before(templates);
    templates.addEventListener("toggle", async () => {
      if (!templates.open || templates.dataset.loaded) return;
      templates.dataset.loaded = "yes";
      try {
        const articles = await read(
          "infrastructure_records",
          "select=title,notes&kind=eq.Article&archived=eq.false&site_id=is.null&project_id=is.null&attributes->>folder=eq.Proposal%20templates&order=title,id&limit=100",
        );
        if (!articles.length) {
          templates.append(
            tag(
              "p",
              "Save a business-wide Knowledge article in the folder “Proposal templates” to reuse its customer-facing text.",
            ),
          );
          return;
        }
        const selection = tag("select"),
          section = tag("select"),
          preview = tag("p");
        selection.setAttribute("aria-label", "Saved proposal text");
        section.setAttribute("aria-label", "Add to proposal section");
        articles.forEach((a, i) => selection.add(new Option(a.title, i)));
        proposalFields.forEach((k) => section.add(new Option(k, k)));
        selection.onchange = () => {
          preview.textContent = articles[Number(selection.value)].notes;
        };
        selection.onchange();
        templates.append(
          selection,
          preview,
          section,
          button("Append to draft section", () => {
            const field = draft.querySelector(
              '[aria-label="' + section.value + '"]',
            );
            const value = [field.value, preview.textContent]
              .filter(Boolean)
              .join("\n\n");
            if (value.length > field.maxLength)
              throw Error(
                "This text exceeds the section limit. Shorten the template or the draft first.",
              );
            field.value = value;
            field.dispatchEvent(new Event("input", { bubbles: true }));
            field.focus();
          }),
        );
      } catch (error) {
        delete templates.dataset.loaded;
        templates.append(tag("p", "Templates unavailable. " + error.message));
      }
    });
  }
  const catalog = tag("details");
  catalog.append(tag("summary", "Use published planner pricing"));
  draft.before(catalog);
  catalog.addEventListener("toggle", async () => {
    if (!catalog.open || catalog.dataset.loaded) return;
    catalog.dataset.loaded = "yes";
    try {
      const [record] = await read(
        "studio_live",
        "select=revision,sales:document->site->sales&limit=1",
      );
      const rules = record?.sales?.pricing;
      if (!rules?.enabled) {
        catalog.append(
          tag(
            "p",
            "No enabled published rate card. Set quote amounts manually.",
          ),
        );
        return;
      }
      const values = [
        ...Object.entries(rules.base || {}),
        ...Object.entries(rules.styles || {}),
        ...Object.entries(rules.features || {}),
        ["Additional page", rules.page],
      ].filter(([, v]) => Number.isFinite(v) && v >= 0);
      if (!values.length) {
        catalog.append(tag("p", "No published prices available."));
        return;
      }
      const select = tag("select");
      select.setAttribute("aria-label", "Published rate");
      values.forEach(([name, price], idx) =>
        select.add(
          new Option(name + " · " + money(Math.round(price * 100)), idx),
        ),
      );
      catalog.append(
        tag(
          "p",
          "Published revision " +
            record.revision +
            ". Review the amount and billing frequency in your draft.",
        ),
        select,
        button("Add published rate", () => {
          const [name, price] = values[Number(select.value)];
          const first = items.firstElementChild;
          if (
            items.children.length === 1 &&
            !first.elements.namedItem("description").value &&
            !first.elements.namedItem("price").value
          )
            first.remove();
          addLine({
            name,
            cents: Math.round(price * 100),
            qty: 1,
            cycle: "Once",
          });
          draft.dispatchEvent(new Event("input"));
        }),
      );
    } catch (error) {
      delete catalog.dataset.loaded;
      catalog.append(tag("p", "Rate card unavailable. " + error.message));
    }
  });
}
