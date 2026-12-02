// Field definitions also drive the edit form and readable record detail.
export const fields = {
  Domain: [
    ["registrar", "Registrar"],
    ["owner", "Registered owner"],
    ["registered", "Registration date", "date"],
    ["cost", "Renewal cost (AUD)", "number"],
    ["dns", "DNS zone reference"],
    ["dashboard", "Registrar dashboard", "url"],
  ],
  Hosting: [
    ["provider", "Hosting provider"],
    ["plan", "Hosting plan"],
    ["reference", "Provider project reference"],
    ["dashboard", "Hosting dashboard", "url"],
    ["preview", "Preview URL", "url"],
  ],
  Integration: [
    [
      "provider",
      "Provider",
      [
        "GitHub",
        "Cloudflare",
        "Supabase",
        "Registrar",
        "Hosting",
        "Analytics",
        "Email",
        "PAVANP Connect",
        "Other",
      ],
    ],
    [
      "state",
      "Recorded status",
      ["Pending setup", "Manually checked", "Action needed"],
    ],
    ["capabilities", "Supported capabilities"],
    ["permissions", "Required permissions"],
    ["verified", "Last manual check", "date"],
    ["error", "Last observed error"],
    ["dashboard", "Provider dashboard", "url"],
    ["docs", "Setup documentation", "url"],
  ],
  Expense: [
    [
      "category",
      "Category",
      [
        "Domain",
        "Hosting",
        "Database",
        "API",
        "Software",
        "Tools",
        "Project",
        "Other",
      ],
    ],
    ["amount", "Amount (AUD)", "number"],
    ["incurred", "Expense or estimate date", "date"],
    ["basis", "Basis", ["Actual", "Estimate"]],
    ["cycle", "Frequency", ["Once", "Monthly", "Annually"]],
  ],
  Budget: [["amount", "Monthly budget (AUD)", "number"]],
  Resource: [
    ["provider", "Provider"],
    ["used", "Usage", "number"],
    ["capacity", "Allowance", "number"],
    ["unit", "Unit"],
    ["threshold", "Warning threshold (%)", "number"],
    ["observed", "Observation date", "date"],
  ],
  Change: [
    [
      "state",
      "Release status",
      [
        "Planned",
        "In development",
        "Awaiting review",
        "Awaiting deployment",
        "Deployed",
        "Verified live",
        "Failed",
      ],
    ],
    [
      "category",
      "Change type",
      [
        "Source code",
        "Content",
        "Design",
        "Functionality",
        "Bug fix",
        "Security",
      ],
    ],
    ["version", "Version or commit"],
    ["evidence", "Evidence or pull request URL", "url"],
    ["tests", "Test result or verification evidence"],
    ["autoTask", "Create a Care issue on failure", ["No", "Yes"]],
  ],
  Article: [
    ["folder", "Folder or category"],
    ["tags", "Tags (comma separated)"],
    ["favourite", "Favourite", ["No", "Yes"]],
  ],
};
export const groups = {
  Overview: [],
  "Domains & hosting": ["Domain", "Hosting"],
  Integrations: ["Integration"],
  "Resources & expenses": ["Expense", "Resource", "Budget"],
  "Releases & changes": ["Change"],
  Knowledge: ["Article"],
  "Support & incidents": [],
};
export const money = (cents) =>
  new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(
    cents / 100,
  );
export function cents(value) {
  const [dollars, decimal = ""] = String(value).split(".");
  return Number(dollars) * 100 + Number(decimal.padEnd(2, "0"));
}
export function day(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function withinReminder(record, today) {
  const days = (Date.parse(record.due_on) - Date.parse(today)) / 86400000;
  return days <= record.reminder_days;
}
export function spend(records, month) {
  const total = { monthly: 0, yearly: 0, estimate: 0, annualRunRate: 0 };
  for (const r of records.filter((r) => r.kind === "Expense")) {
    const a = r.attributes,
      amount = cents(a.amount);
    if (a.incurred.startsWith(month))
      total[a.basis === "Actual" ? "monthly" : "estimate"] += amount;
    if (a.basis === "Actual" && a.incurred.startsWith(month.slice(0, 4)))
      total.yearly += amount;
    if (r.archived) continue;
    if (a.cycle === "Annually") total.annualRunRate += amount;
    if (a.cycle === "Monthly") total.annualRunRate += 12 * amount;
  }
  return total;
}
export function resourceWarning(a) {
  return (
    a.capacity !== "" &&
    a.capacity != null &&
    Number(a.used) > 0 &&
    Number(a.used) >= (Number(a.capacity) * Number(a.threshold || 80)) / 100
  );
}
export function publicUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
}
