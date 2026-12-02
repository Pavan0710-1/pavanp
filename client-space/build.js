import { tag } from "../assets/studio/model.js";
import { industries } from "../assets/studio/industries.js";
import { starterForm } from "../studio-admin/site-starter.js";

export async function build(
  parent,
  { project, intake, read, rpc, form, button, load },
) {
  const approvals = await read(
    "build_briefs",
    "select=revision,approved_at,package&project_id=eq." +
      project.id +
      "&order=revision.desc",
  );
  if (!parent.isConnected) return;
  const approved = approvals.find((a) => a.revision === intake?.revision);
  parent.append(tag("h2", "Development brief"));
  if (intake) {
    const review = tag("details");
    review.open = !approved;
    review.append(
      tag("summary", "Review saved requirements · revision " + intake.revision),
    );
    for (const [key, value] of Object.entries(intake.answers)) {
      if (typeof value === "string" && value.trim())
        review.append(tag("h3", key), tag("p", value));
    }
    parent.append(review);
    if (!approved)
      parent.append(
        button("Approve this brief for development", async () => {
          if (
            !confirm(
              "Approve revision " +
                intake.revision +
                " for " +
                project.title +
                "?",
            )
          )
            return;
          await rpc("build_approve", {
            project: project.id,
            expected: intake.revision,
          });
          await load();
        }),
      );
  } else
    parent.append(
      tag("p", "Complete and save the Brief tab to start development."),
    );
  if (approvals.length) {
    const select = tag("select");
    select.setAttribute("aria-label", "Approved development package");
    for (const row of approvals)
      select.add(
        new Option(
          "Revision " +
            row.revision +
            " · " +
            new Date(row.approved_at).toLocaleDateString("en-AU"),
          row.revision,
        ),
      );
    parent.append(
      select,
      button("Download private development package", () => {
        const row = approvals.find((a) => a.revision === Number(select.value));
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(row.package, null, 2)], {
            type: "application/json",
          }),
        );
        const a = tag("a");
        a.href = url;
        a.download = "build-" + project.id + "-r" + row.revision + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }),
    );
  }
  if (approved?.package.acceptedScope) {
    const scope = approved.package.acceptedScope;
    parent.append(
      tag("h2", "Accepted quotation v" + scope.version),
      tag("p", scope.scope),
    );
    const result = tag("output");
    parent.append(
      button("Create internal tasks from accepted items", async () => {
        const count = await rpc("build_scope_tasks", {
          project: project.id,
          approved_revision: approved.revision,
        });
        result.textContent = count + " new tasks. Review them in Delivery.";
      }),
      result,
    );
  }
  if (project.website_id) {
    const [site] = await read(
      "studio_websites",
      "select=id,name,domain,design,industry,category,adapter&id=eq." +
        project.website_id,
    );
    const owners = await read(
      "studio_website_customers",
      "select=customer_id&site_id=eq." + project.website_id,
    );
    if (!site || owners[0]?.customer_id !== project.customer_id) {
      parent.append(
        tag("p", "Review the project’s website association in Studio."),
      );
      return;
    }
    const a = tag("a", "Manage " + site.name + " in Websites");
    a.href = "/studio-admin/?website=" + site.id;
    parent.append(tag("h2", "Registered website"), a);
    if (approved) {
      parent.append(
        button("Export project and website configuration", () => {
          const data = {
            format: "pavanp-build-config-v1",
            brief: approved.package,
            approvedAt: approved.approved_at,
            website: {
              id: site.id,
              name: site.name,
              domain: site.domain,
              adapter: site.adapter,
              industry: site.industry,
              design: site.design,
            },
            integrationGuide:
              "https://github.com/Pavan0710-1/pavanp/blob/main/supabase/README.md#connecting-an-independent-website",
          };
          const url = URL.createObjectURL(
            new Blob([JSON.stringify(data, null, 2)], {
              type: "application/json",
            }),
          );
          const a = tag("a");
          a.href = url;
          a.download = "configuration-" + site.id + ".json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }),
      );
    }
    if (
      site.adapter === "registered" &&
      site.category === "Customer" &&
      approved
    ) {
      parent.append(
        starterForm(site, site.design.sections || industries.General, {
          introduction: approved.package.requirements["Website content"],
        }),
      );
      const runtime = tag("a", "Download fields.js");
      runtime.href = "/assets/studio/sites/fields.js";
      runtime.download = "fields.js";
      parent.append(runtime);
      if (!site.domain)
        parent.append(
          tag(
            "p",
            "Set the permanent HTTPS homepage in Website settings and regenerate the file to enable the field adapter.",
          ),
        );
    }
    return;
  }
  if (!approved) return;
  const req = approved.package.requirements;
  parent.append(
    tag("h2", "Create the project website"),
    tag(
      "p",
      "Review the identity and section structure. Registration creates a private Studio record. Hosting and content publication are separate steps.",
    ),
  );
  const sector = Object.hasOwn(industries, req.Industry)
    ? req.Industry
    : "General";
  const wizard = form(
    parent,
    "Register website for this project",
    [
      [
        "Website name",
        { required: true, value: approved.package.business || project.title },
      ],
      ["Industry", { choices: Object.keys(industries), value: sector }],
      [
        "Sections (one per line)",
        { multi: true, required: true, value: industries[sector].join("\n") },
      ],
      ["Permanent homepage (optional)", { type: "url" }],
      ["Brand colour", { type: "color", value: "#954522" }],
      ["Typeface", { choices: ["System sans", "Georgia"] }],
    ],
    async (v) => {
      const id = await rpc("build_register", {
        project: project.id,
        approved_revision: approved.revision,
        site_name: v["Website name"],
        homepage: v["Permanent homepage (optional)"],
        sector: v.Industry,
        sections: v["Sections (one per line)"]
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
        accent: v["Brand colour"],
        typeface: v.Typeface,
      });
      project.website_id = id;
    },
  );
  const industry = wizard.querySelector("select"),
    sections = wizard.querySelector("textarea");
  let previous = sector;
  industry.onchange = () => {
    if (sections.value === industries[previous].join("\n"))
      sections.value = industries[industry.value].join("\n");
    previous = industry.value;
  };
}
