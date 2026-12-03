import { tag } from "../assets/studio/model.js";
import { link, button } from "./operations/editor.js";
import { setupGuide } from "./finance.js";

const checks = [
  [
    "Sales assessments",
    "agency_assessments",
    "revision",
    "?crm&section=pipeline",
    "Open a lead and save an opportunity assessment.",
  ],
  [
    "CRM and sales",
    "crm_customers",
    "id",
    "?crm",
    "Open a prospect, add a follow-up and verify it appears in Today.",
  ],
  [
    "Customer projects",
    "client_projects",
    "id",
    "client-space.html",
    "Verify a customer invitation with the matching account.",
  ],
  [
    "Website registry",
    "studio_websites",
    "id",
    "?websites",
    "Open a registered website and verify its adapter.",
  ],
  [
    "Quotations",
    "ops_quotes",
    "id",
    "client-space.html",
    "Share an approved price and review it in the customer account.",
  ],
  [
    "Proposal builder",
    "ops_quotes",
    "proposal",
    "client-space.html",
    "Apply migration 019 to enable structured proposals and revision requests.",
  ],
  [
    "Service catalogue",
    "studio_live",
    "revision",
    "?panel=design",
    "Review the published catalogue and prices on the public planner.",
  ],
  [
    "Invoices",
    "finance_profile",
    "issuer,gst,abn",
    "?finance",
    "Set the issuer and GST status, then review an invoice before issuing.",
  ],
  [
    "Operations and automation",
    "infrastructure_records",
    "id",
    "?operations",
    "Check an enabled rule and its most recent execution.",
  ],
  [
    "Care runner",
    "care_runner",
    "last_contact",
    "?care&view=setup",
    "Check the runner token, host allowlist and actual observations.",
  ],
  [
    "Intelligence",
    "intelligence_reports",
    "id",
    "?intelligence",
    "Verify a real report and the configured schedule.",
  ],
  [
    "Content recovery",
    "studio_website_backups",
    "created_at",
    "?websites",
    "Rehearse a restore to a draft and inspect the result.",
  ],
];
export async function setup(root, api, status) {
  root.hidden = false;
  root.classList.add("operations-centre");
  root.setAttribute("aria-label", "Business setup");
  root.replaceChildren(
    tag("small", "STUDIO SETTINGS"),
    tag("h1", "Business setup"),
    tag(
      "p",
      "Administrator access verified for this session. Check the evidence below before inviting customers.",
    ),
  );
  const entries = tag("section");
  root.append(entries);
  async function inspect() {
    again.disabled = true;
    status("Checking configuration…");
    try {
      const results = await Promise.allSettled(
        checks.map(([, table, fields]) =>
          table === "care_runner"
            ? api("/rest/v1/rpc/care_heartbeat", { method: "POST", body: "{}" })
            : api("/rest/v1/" + table + "?select=" + fields + "&limit=1"),
        ),
      );
      entries.replaceChildren();
      for (const [index, [name, , , href, next]] of checks.entries()) {
        const r = results[index],
          line = tag("article", null, "operation-line");
        let evidence;
        if (r.status === "rejected")
          evidence = ["PGRST205", "42703", "PGRST204"].includes(r.reason.code)
            ? "Missing from API schema cache"
            : r.reason.code === "42501"
              ? "Insufficient permission"
              : "Check unavailable · " + (r.reason.code || "request error");
        else if (name === "Invoices") {
          const p = r.value[0];
          evidence =
            p?.issuer &&
            p.gst !== "Unconfigured" &&
            (p.gst !== "Registered" || p.abn)
              ? "Issuer configured"
              : "Issuer setup incomplete";
        } else if (name === "Care runner")
          evidence = r.value
            ? "Runner last contacted " + r.value
            : "No runner contact recorded";
        else
          evidence = r.value.length
            ? "Readable · stored record present"
            : "Readable · no records returned";
        line.append(link(name, href), tag("strong", evidence), tag("p", next));
        entries.append(line);
      }
      status("Setup checks completed.");
    } finally {
      again.disabled = false;
    }
  }
  const again = button("Recheck configuration", inspect);
  root.append(again, link("Installation and recovery guide", setupGuide));
  await inspect();
}
