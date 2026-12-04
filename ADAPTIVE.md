# PAVANP Adaptive v1

On the homepage, open **Choose your studio experience**. A selection changes the hero copy and the order of recommended destinations. Business visitors can choose an industry to see a matching published concept when available and carry the industry into the existing planner. A previously entered planner industry takes precedence. Customers use the existing verified-account workspace. Quick browse reduces motion and skips the philosophy sequence. Reset restores the standard homepage.

The page holds choices in memory. **Remember in this tab** writes only the selected mode and industry to session storage. Reset clears that entry. The engine reads no customer records and emits no analytics. The static homepage remains available when the module fails. Existing public services, prices and enquiry submission controls apply to every mode.

## Edit a release

Open [Studio → Adaptive experiences](https://pavanp.me/studio-admin/?panel=adaptive) with an enrolled administrator account. Expand **Adaptive experiences**. Edit a headline, introduction and first and second recommendations. Under **Business industry recommendation**, enable or disable matching, select its industry scope and choose whether the planner or matching concept leads. Review the homepage in the existing Studio preview at each viewport size and switch experiences inside the preview. Save and explicitly publish using the existing Studio controls. Restore a prior version to a draft, review and republish to reverse changes.

Settings use the existing versioned public sales configuration at `site.sales.adaptive`. The sales publishing projection requires existing migration 008. Keep the entire sales configuration within its existing 16,000-byte limit. Configuration includes public copy and approved destination identifiers. Private notes belong in CRM.

## Integrate another site

Import `createEngine` from `assets/adaptive/engine.js`. Register a map of component IDs to trusted host-owned renderers or content descriptors. Pass the default component ID list as the second argument. Call the returned resolver with a version 1 document and the visitor's voluntary signals. The result contains the selected components in display order and an explanation. The standalone workshop example uses its own registry and content. [Working SDK example](https://pavanp.me/adaptive-demo/)

```json
{"version":1,"rules":[{"when":{"purpose":"Learn"},"priority":1,"components":["lesson"]}]}
```

Conditions match all supplied keys exactly. Disabled rules are ignored. A tie at the highest matching priority, an unknown or duplicate component, an incompatible version or an oversized ruleset uses the host fallback. Up to 64 rules and six components per layout are supported. Resolution is synchronous and single-pass. Only host code renders approved components. On PAVANP, public copy uses text nodes and navigation comes from an allowlist. A future provider may propose this same document for owner review; publishing uses Studio administrator permissions.

Run `node tests/adaptive.mjs` for the rule contract and `python3 checks/adaptive-browser.py http://localhost:PORT` against the served site. The browser test needs Chromium and Python Playwright. Run `supabase/tests/adaptive.sql` only in an isolated migration fixture.
