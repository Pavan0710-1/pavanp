// A host registers its own trusted components. Documents can reference only their IDs.
export function createEngine(registry, fallback = []) {
  const known = new Map(Object.entries(registry));
  function layout(ids) {
    if (
      !Array.isArray(ids) ||
      ids.length > 6 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !known.has(id))
    )
      return null;
    return ids.map((id) => known.get(id));
  }
  return function resolve(document, signals = {}) {
    const base = {
      components: layout(fallback) || [],
      reason: "Default experience",
    };
    if (
      document?.version !== 1 ||
      !Array.isArray(document.rules) ||
      document.rules.length > 64
    )
      return base;
    const matches = document.rules.filter(
      (rule) =>
        rule &&
        rule.enabled !== false &&
        Number.isSafeInteger(rule.priority) &&
        rule.when &&
        Object.keys(rule.when).length &&
        Object.entries(rule.when).every(
          ([key, value]) =>
            Object.hasOwn(signals, key) &&
            typeof value === "string" &&
            value === signals[key],
        ),
    );
    matches.sort((a, b) => b.priority - a.priority);
    if (!matches.length || matches[1]?.priority === matches[0].priority)
      return base;
    const components = layout(matches[0].components);
    return components
      ? { components, reason: Object.values(matches[0].when).join(" · ") }
      : base;
  };
}
