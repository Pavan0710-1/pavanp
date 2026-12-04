import assert from "node:assert/strict";
import { createEngine } from "../assets/adaptive/engine.js";
const resolve = createEngine({ basic: "A", study: "B", plan: "C" }, ["basic"]);
const context = { mode: "business", industry: "Landscaping" };
const general = {
  when: { mode: "business" },
  priority: 1,
  components: ["plan"],
};
const exact = { when: context, priority: 2, components: ["study", "plan"] };
const run = (rules) => resolve({ version: 1, rules }, context).components;
assert.deepEqual(run([general, exact]), ["B", "C"]);
assert.deepEqual(run([general, { ...exact, enabled: false }]), ["C"]);
assert.deepEqual(run([exact, exact]), ["A"]);
assert.deepEqual(run([{ ...exact, components: ["script"] }]), ["A"]);
assert.deepEqual(run([{ ...exact, components: ["study", "study"] }]), ["A"]);
assert.deepEqual(resolve({ version: 2, rules: [exact] }, context).components, [
  "A",
]);
console.log(
  "PASS rule priorities, ties, disabled rules, version and component validation",
);
