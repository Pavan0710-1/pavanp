import { tag } from "../assets/studio/model.js";
import { cents } from "./operations/model.js";
import { labelled, options, download } from "./operations/editor.js";

const fields = [
  ["industry", "Industry", 120],
  ["source", "Lead source", 160],
  [
    "qualification",
    "Qualification",
    ["To review", "Qualified", "On hold", "Unsuitable"],
  ],
  [
    "outreach",
    "Outreach status",
    [
      "Not contacted",
      "Draft prepared",
      "Contacted",
      "Replied",
      "No further contact",
    ],
  ],
  ["value_cents", "Opportunity value (AUD)", 0],
  ["tags", "Tags", 400],
  ["lost_reason", "Private reason for closing", 1000],
  ["observations", "Customer-facing website observations", 3500],
  ["solution", "Recommended improvements", 3500],
];
export async function assessment(box, { lead, customer, read, rpc }) {
  const [record] = await read("agency_assessments", {
    lead_id: "eq." + lead.id,
    limit: "1",
  });
  const controls = {},
    form = tag("form", null, "crm-form"),
    status = tag("p");
  status.setAttribute("role", "status");
  let revision = record?.revision || 0,
    saved = record;
  for (const [key, label, kind] of fields) {
    const c = Array.isArray(kind)
      ? options(kind, record?.[key] || kind[0])
      : tag(kind >= 1000 ? "textarea" : "input");
    if (key === "value_cents") {
      c.type = "number";
      c.min = "0";
      c.max = "999999999.99";
      c.step = "0.01";
      c.value =
        record?.value_cents == null
          ? ""
          : (record.value_cents / 100).toFixed(2);
    } else if (!Array.isArray(kind)) {
      c.maxLength = kind;
      c.value = record?.[key] || "";
    }
    controls[key] = c;
    form.append(labelled(label, c));
  }
  const save = tag("button", "Save assessment", "crm-primary");
  form.append(save);
  const report = tag("section");
  function preview() {
    report.replaceChildren();
    if (!saved?.observations && !saved?.solution) return;
    const sheet = tag("article", null, "crm-panel");
    sheet.append(
      tag("small", "PAVANP · Website opportunity assessment"),
      tag("h3", customer || lead.title),
      tag("p", "Owner review · version " + revision),
    );
    for (const [title, value] of [
      ["Manual website observations", saved.observations],
      ["Recommended improvements", saved.solution],
    ]) {
      if (value) sheet.append(tag("h4", title), tag("p", value, "crm-text"));
    }
    const doc = document.implementation.createHTMLDocument(
      "PAVANP website opportunity assessment",
    );
    doc.documentElement.lang = "en-AU";
    doc.head.append(
      Object.assign(doc.createElement("meta"), {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      }),
    );
    doc.head.append(
      tag(
        "style",
        "body{margin:3em auto;padding:0 1em;max-width:42em;font:17px/1.5 system-ui;color:#20252a}small{color:#335e55}p{white-space:pre-wrap;overflow-wrap:anywhere}h3{font-size:2em}",
      ),
    );
    doc.body.append(sheet.cloneNode(true));
    const exportButton = tag("button", "Download printable assessment");
    exportButton.type = "button";
    exportButton.onclick = () =>
      download(
        "<!doctype html>" + doc.documentElement.outerHTML,
        "pavanp-opportunity-assessment.html",
        "text/html",
      );
    report.append(sheet, exportButton);
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (save.disabled) return;
    const values = Object.fromEntries(
      Object.entries(controls).map(([k, c]) => [k, c.value.trim()]),
    );
    if (
      values.value_cents &&
      !/^\d{1,9}(\.\d{1,2})?$/.test(values.value_cents)
    ) {
      status.textContent =
        "Enter a value in AUD with up to two decimal places.";
      return;
    }
    values.value_cents =
      values.value_cents === "" ? null : cents(values.value_cents);
    form.inert = true;
    save.disabled = true;
    try {
      revision = await rpc("agency_assess", {
        lead: lead.id,
        expected: revision,
        fields: values,
      });
      saved = values;
      preview();
      status.textContent = "Assessment saved · v" + revision;
    } catch (e) {
      status.textContent = e.message;
    } finally {
      form.inert = false;
      save.disabled = false;
    }
  };
  box.append(form, status, report);
  preview();
}
