# PAVANP Studio Operations

Sign in with your verified Studio administrator account and open **Studio → Operations**. For a customer website, open **Websites → select website → Operations**. The website filter applies across sections. Overview search includes private record titles, notes and attributes. The customer link opens the associated CRM client workspace. Customer-facing support continues through Client Space.

## Activation

Run the [read-only installation check](../../supabase/installation-check.sql) in the existing Supabase project. Compare its markers with migration history. Back up the database before applying outstanding migrations in order. Apply [017 Studio Operations](../../supabase/migrations/202612020017_studio_operations.sql) after 001–016. It adds five private tables, RLS and the administrator-only save operation. A missing source is named in the interface. Refresh after activation. No additional environment variables, subscriptions or AI credentials are required.

## Daily operation

| Workspace | How to use it |
| --- | --- |
| Overview | Use the action queue for observed downtime, failures, threshold warnings and dated work. Today includes overdue work. Upcoming and Calendar list stored dates. Each record has a configurable reminder window. Open the originating record to act. |
| Domains & hosting | Use the registry for the primary URL and hosting provider. Create a Domain record for a registrar, subdomain or renewal and a Hosting record for a plan or preview reference. Link them to the registered website. The due date is the next renewal. Existing Care observations supply measured availability and TLS expiry. Use Care's existing expiry record when it already covers the same renewal. |
| Integrations | Keep non-secret capability, permission, configuration and dashboard references here. For a registered GitHub repository, **Check GitHub deployments** reads recent public production or Pages deployment statuses directly from GitHub. The result relates to that deployment environment. Verify the custom domain separately. Connect installation state and the last observation come from the existing extension registry. Other providers use manual records with an observation date and error details. |
| Resources & expenses | Record the amount in AUD, date, category, basis and frequency. Actual totals count the dated expense once. Estimates appear separately. Annual recurring forecast annualises currently active recurring records, including estimates. Each recurring agreement should have one active recurring record. Archive a superseded charge when entering its replacement to retain dated spending. Domain cost is a renewal reference. Create an expense when you need it in the spending ledger. |
| Budgets and usage | A budget compares actual spending in the selected month for its website and/or project. A business-wide budget covers all records. Usage and allowances are manual observations in matching units. When the observation reaches the warning threshold it appears in the action queue. Update the observation on a new provider reading. |
| Releases & changes | Record a planned change and advance its state. Link pull requests, test results and related Care tasks. An administrator marking a production change verified must supply an HTTPS evidence URL and test result. Content publications have their own revision entries in the timeline. Use the website backup workspace to review and restore supported content to a draft. Use the source host's reviewed rollback procedure for code. |
| Knowledge | Write Markdown, preview headings, lists and code blocks, then save. Add a folder, comma-separated tags and a favourite flag. Matching tags suggest articles beside related records. Open a record to copy the article or export Markdown. Version history exports its snapshots as JSON. To restore earlier text, copy it into an edit and save a new revision. |
| Support & incidents | Open customer requests in their existing project thread. Open Care to record or resolve technical issues, add checklist items, evidence and private notes. Care's customer summary is explicitly shared on completion. A completed Care task with a resolution can prefill a troubleshooting article. Review and save the draft. |

## Automation, evidence and recovery

**Create a Care issue on failure** is an opt-in rule on a website change. Saving a failed release creates one high-priority Care issue in the same database transaction. Further saves reuse the action history. A failed transaction rolls back both writes. Correct the reported problem and retry from the same form. The link on the change records the successful run's time. Other reminders and expense totals are calculated when you view or refresh Operations. External email delivery needs separate infrastructure. Care's scheduler, host allowlist and runner token are documented in the [platform guide](../../supabase/README.md#pavanp-care).

Successful edits archive the previous information in the administrator-only revision history. Conflicting edits require review before saving. Archive old records to preserve evidence. Download version history for a single record as a JSON backup. Include the five infrastructure tables in your regular Supabase backups. Test restoration in an isolated project. This feature uses the existing Supabase storage, API bandwidth and hosting allowances. History adds one snapshot per changed save. Public GitHub API checks use GitHub's unauthenticated rate limit. Keep provider credentials and signed access URLs in their provider settings.

## Verification

In a disposable database with the Supabase fixture and migrations installed, run `psql -v ON_ERROR_STOP=1 -f supabase/tests/infrastructure.sql`. The test rolls back its data. Run the browser fixture with `python3 checks/operations-centre-browser.py http://localhost:3000` against a local static server.

In **Support & incidents**, select a website and enable its downtime rule to create an urgent Care issue on a new observed downtime transition. The existing Care scheduler must produce the observation. Each transition has its own timestamped execution record. Failed runs retain the database error code and allow up to five attempts, including the initial attempt. Reassignment or a changed domain prevents applying the old observation to a new customer. Recovery remains visible in Care. Review and resolve the issue there.

In Calendar, choose a month and select a marked day to focus its agenda. The number below a marked date counts matching scheduled items. In Resources & expenses, the category breakdown shows where actual recorded spending went in the selected month and website scope. Estimated costs are displayed separately.
