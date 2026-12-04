export const destinations = {
  services: ["Compare website services", "/#/services"],
  work: ["Explore the portfolio", "/#/work"],
  plan: ["Build my website brief", "/#/plan"],
  lab: ["Try a Lab instrument", "/#/lab"],
  games: ["Play a game", "/#/games"],
  intelligence: ["Analyse a website", "/intelligence/"],
  connect: ["Explore PAVANP Connect", "/connect/"],
  project: ["Open my project", "/client-space/"],
  support: ["Request project support", "/client-space/?section=support"],
  contact: ["Contact Pavan", "/#/contact"],
};
export const experiences = {
  business: [
    "Business",
    "Plan a business website",
    "Choose a starting scope and see how it works in a website concept.",
    "plan",
    "services",
  ],
  creative: [
    "Creative",
    "Explore interactive design",
    "Move from the studio’s experiments to the projects behind the work.",
    "lab",
    "work",
  ],
  technology: [
    "Technology",
    "Inspect the technology",
    "Measure a website or explore the tools that connect it to a business.",
    "intelligence",
    "connect",
  ],
  customer: [
    "Existing customer",
    "Return to your project",
    "Sign in to your project workspace to review progress or ask for help.",
    "project",
    "support",
  ],
  essential: [
    "Quick browse",
    "Find what you need",
    "Go directly to website services, examples and contact details.",
    "services",
    "contact",
  ],
};
export function variant(id, settings) {
  const [, heading, intro, first, second] = experiences[id];
  const custom = settings?.[id] || {};
  const text = (value, limit, defaultValue) =>
    typeof value === "string" && value.trim() && value.length <= limit
      ? value
      : defaultValue;
  const primary = Object.hasOwn(destinations, custom.first)
    ? custom.first
    : first;
  const next = [custom.second, second, first, "work", "contact"].find(
    (key) => Object.hasOwn(destinations, key) && key !== primary,
  );
  return {
    heading: text(custom.heading, 80, heading),
    intro: text(custom.intro, 240, intro),
    components: [primary, next],
  };
}
