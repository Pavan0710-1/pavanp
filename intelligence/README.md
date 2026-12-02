# Website Intelligence

Open `/intelligence/`, enter a public HTTPS page without a query string and select a lab profile. Selecting PageSpeed sends the URL to Google. Document inspection is device-independent. Lab measurements can also be imported from a Lighthouse JSON export. Reports print through the browser's Save as PDF option. The planner and enquiry buttons append a dated summary to the existing editable draft. Submitting the contact form triggers the normal CRM workflow.

## Measurement sources and limits

The public page calls the existing PAVANP Vercel project at `https://pavanp.vercel.app/api/intelligence`. The Python function uses only the standard library. Preserve this function when changing hosting. The inspector accepts default-port HTTPS and DNS hostnames, rejects credentials and query strings, checks all returned DNS addresses, connects to a validated public IPv4 address and verifies TLS against the original hostname. Redirects undergo fresh validation. No browser, JavaScript, cookies or credentials are used to fetch customer pages.

Each document request permits three redirects and up to 512 KiB. A manual inspection has an 18-second overall budget. It checks the page, standard robots and sitemap paths and up to two internal links. One link can supply a second metadata sample. A restricted, oversized or slow page can produce missing results. A valid TLS handshake and observed headers are limited evidence. Accessibility, conversion, ranking and complete link coverage require separate review.

The Vercel process admits two concurrent inspections and twelve new inspections per minute, with up to 64 successful URL results cached for ten minutes. Limits apply per warm instance. They are not an account-wide rate limiter. Hosting invocations and transfer count towards the actual owner's Vercel plan. For increased traffic, configure provider spend controls and a distributed gateway quota.

Google PageSpeed Insights v5 runs a separate browser test. Lighthouse provides category scores, lab metrics and applicable tests. Page-level CrUX percentiles appear only when Google returns them. Google owns browser isolation, quotas and data availability. No paid API or private key is required by PAVANP. Anonymous shared quota can be exhausted (HTTP 429). There is no guaranteed allocation. For a dedicated allocation, use an owner-approved Google Cloud project with a restricted server-side key and the project's displayed API quota. The browser timeout is 95 seconds. Custom checks use categorical outcomes and have no numeric composite score.

## Studio, Care and Client Space

Apply missing prerequisites through 013 and then `supabase/migrations/202612020014_website_intelligence.sql` in the existing Supabase project. In Studio choose **Intelligence**, select a registered website and **Analyse registered homepage**. Save the result privately. Reopen the history, choose an inspection, review previous comparable measurements, copy a starting scope for a proposal or assign an issue to the existing Care task list. Assignment is idempotent per report and finding. Compare equivalent URLs and device profiles; upstream lab versions and measurement variability also affect the results.

Use **Share with assigned customer** to grant access through **Client Space → Intelligence**. Customer access requires a verified CRM account, project website assignment and the site’s matching original customer association. Unsharing withdraws access to the stored report. Customers can create a normal project support request for a finding. PDF copies already downloaded are independent files.

For scheduled static inspection, activate the existing Care runner, set its exact approved `CARE_HOSTS` and existing `CARE_RUNNER_TOKEN`, set the repository variable `INTELLIGENCE_SCHEDULE=enabled`, and choose Weekly or Every 30 days per site in Studio. The existing hourly GitHub workflow claims at most two due sites and sends no runner credentials to them. Reassigned sites cannot receive the previous customer's in-flight report. Failed attempts retry after a day. Scheduled reports are private until shared and contain HTML inspection only. The dashboard exposes the last real attempt. Hosting, Actions and Supabase usage count towards the owner's provider quotas. Studio lists the latest thirty stored reports per site.

## Extension points

The version-one report envelope contains requested URL, device, date, independent page and lab evidence, and per-engine errors. Checks carry a stable ID, category, state, evidence, recommendation, priority and indicative effort. Add new measurements in the engines and keep unavailable data explicit. Other products should consume authorised report projections or request a scoped task through the existing RPC; never expose administrator credentials. Search Console, ranking data, third-party competitive data, complete site crawls and manual accessibility evaluations have no connected source.
