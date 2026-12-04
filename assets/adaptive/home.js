import { createEngine } from "./engine.js";
import { experiences, destinations, variant } from "./catalog.js";
import { industries } from "../sales-options.js";
import { portfolioDefaults } from "../portfolio-data.js";

const bar = document.querySelector("#adaptive"),
  select = bar.querySelector("[name=experience]"),
  industry = bar.querySelector("[name=industry]"),
  remember = bar.querySelector("[type=checkbox]"),
  answer = bar.querySelector("output"),
  panel = document.querySelector("#adaptive-hero");
const key = "pavanp-adaptive-v1";
select.add(new Option("Standard homepage", ""));
for (const [id, [label]] of Object.entries(experiences))
  select.add(new Option(label, id));
industry.add(new Option("All industries", ""));
for (const name of Object.keys(industries))
  industry.add(new Option(name, name));
let visitorInteracted = false;
let settings = window.PPAdaptiveContent;
try {
  const saved = JSON.parse(sessionStorage.getItem(key));
  if (saved && Object.hasOwn(experiences, saved.mode)) {
    select.value = saved.mode;
    industry.value = Object.hasOwn(industries, saved.industry)
      ? saved.industry
      : "";
    remember.checked = true;
  }
} catch {}
const requested = new URLSearchParams(location.search).get("experience");
if (Object.hasOwn(experiences, requested)) select.value = requested;
function render() {
  const mode = select.value,
    active = Object.hasOwn(experiences, mode);
  const study = document.querySelector("#adaptive-study");
  study.hidden = true;
  study.replaceChildren();
  document.querySelector("#hero").dataset.experience = mode;
  const motion = mode === "essential" ? "minimal" : "";
  if (document.documentElement.dataset.adaptiveMotion !== motion) {
    document.documentElement.dataset.adaptiveMotion = motion;
    window.dispatchEvent(new Event("adaptive:motion"));
  }
  industry.parentElement.hidden = mode !== "business";
  document.querySelector("#hero").classList.toggle("adaptive-active", active);
  panel.hidden = !active;
  panel.replaceChildren();
  answer.textContent = "";
  if (!active) return;
  const model = variant(mode, settings);
  const registry = { ...destinations };
  const rules = [{ when: { mode }, priority: 1, components: model.components }];
  const selectedIndustry = industry.value;
  const rule = settings?.industryRule;
  if (
    mode === "business" &&
    Object.hasOwn(industries, selectedIndustry) &&
    rule?.enabled !== false &&
    (!rule?.industry || rule.industry === selectedIndustry)
  ) {
    const [id] = industries[selectedIndustry];
    const projects = Array.isArray(window.PPPortfolio)
      ? window.PPPortfolio
      : portfolioDefaults;
    const project = projects.find(
      (p) => p.enabled !== false && p.id === id && /^[a-z0-9-]+$/.test(p.id),
    );
    registry.plan = [
      "Plan my " + selectedIndustry.toLowerCase() + " website",
      "/?industry=" + encodeURIComponent(selectedIndustry) + "#/plan",
    ];
    if (project) {
      const href = "/#/work/" + project.id;
      registry.study = ["Inspect " + project.name, href];
      const caption = document.createElement("small"),
        link = document.createElement("a"),
        decision = document.createElement("p");
      caption.textContent = "Featured concept";
      link.href = href;
      link.textContent = project.name;
      decision.textContent = project.design || project.overview || "";
      if (
        /^\/assets\/studies\/[a-z0-9-]+\.(webp|png|jpg)$/.test(
          project.desktopMedia,
        )
      ) {
        const image = document.createElement("img");
        image.alt = "";
        image.src = project.desktopMedia;
        study.append(image);
      }
      study.append(caption, link, decision);
      study.hidden = false;
    }
    rules.push({
      when: { mode, industry: selectedIndustry },
      priority: 2,
      components: [
        ...new Set([
          ...(rule?.lead === "plan" ? ["plan"] : []),
          ...(project ? ["study"] : []),
          "plan",
          ...model.components,
        ]),
      ],
    });
  }
  const resolved = createEngine(registry, ["services", "work"])(
    { version: 1, rules },
    { mode, industry: selectedIndustry },
  );
  const h = document.createElement("h2"),
    p = document.createElement("p"),
    links = document.createElement("nav");
  h.textContent = model.heading;
  p.className = "hero-intro";
  p.textContent = model.intro;
  links.className = "hero-actions";
  links.setAttribute("aria-label", "Recommended destinations");
  for (const [label, url] of resolved.components) {
    const a = document.createElement("a");
    a.textContent = label;
    a.href = url;
    a.className = "cta";
    links.append(a);
  }
  panel.append(h, p, links);
  answer.textContent = "Based on your choice · " + resolved.reason;
}
function change() {
  visitorInteracted = true;
  const url = new URL(location.href);
  if (url.searchParams.has("experience")) {
    url.searchParams.delete("experience");
    history.replaceState(history.state, "", url);
  }
  try {
    if (remember.checked && select.value)
      sessionStorage.setItem(
        key,
        JSON.stringify({ mode: select.value, industry: industry.value }),
      );
    else sessionStorage.removeItem(key);
  } catch {}
  render();
}
bar.addEventListener("change", change);
bar.querySelector("button").onclick = () => {
  select.value = "";
  industry.value = "";
  remember.checked = false;
  change();
  select.focus();
};
window.addEventListener("adaptive:content", () => {
  settings = window.PPAdaptiveContent;
  const hero = document.querySelector("#hero");
  if (
    new URLSearchParams(location.search).has("studio-preview") ||
    (!visitorInteracted &&
      !hero.contains(document.activeElement) &&
      !hero.matches(":hover"))
  )
    render();
});
bar.hidden = false;
render();
