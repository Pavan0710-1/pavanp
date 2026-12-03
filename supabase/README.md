# Activate the content studio

Apply migrations/202612010001_studio.sql once in the SQL Editor of the existing Supabase project (ttpyqevanhmndzmegaje). In Authentication → Users, verify the owner's account and copy its UUID. Enrol that identity in the SQL Editor:

    insert into public.studio_admins(user_id) values ('YOUR-VERIFIED-USER-UUID');

Sign in through pavanp.me and open /studio-admin/. Publish a first draft and verify the chosen page in a signed-out window. The editor uses the normal Supabase session. Authorisation is enforced in Postgres and Storage. Removing the membership row revokes administrative access.

The editor supports native page section overrides and independent editions. The originals ship with the site. A disabled native customisation falls back to the original. Restoring history loads an earlier document into the editor; Save draft or Publish commits it. A stale revision is rejected to protect concurrent edits. Removed media remains stored for version restoration. Media uploads consume the existing project's storage quota. Check quota before adding large files.

The contact form stores requests in the administrator inbox when its submission endpoint is available. Visitors can open an email draft if delivery cannot be confirmed.

For a disposable PostgreSQL test database, run tests/platform-fixture.sql, the migration, then tests/permissions.sql using psql with ON_ERROR_STOP=1. The fixture stands in for Supabase roles and schemas and belongs only in a fresh test database.

## Visual builder upgrade

After the base Studio migration, apply `migrations/202612010002_studio_builder.sql` to the same project. It retains administrator enrollment, the current draft, enquiry history, prior releases and stored media. The dashboard detects the schema version. Existing publishing remains available before the upgrade.

New editions have shareable URLs such as `/edition/?p=project-journal`. Existing edition IDs continue to work. Site navigation can link to enabled pages. Custom-code sections are opt-in and execute in an opaque sandboxed iframe with a restrictive content security policy. Use inline CSS, JavaScript and embedded data media. Avoid entering credentials or private material in content intended for publication.

To test both migrations, run the platform fixture, apply both migration files in order, and run `tests/permissions.sql` and `tests/builder.sql` with `ON_ERROR_STOP=1` against a disposable database.

## Project enquiries and discovery calls

Apply `migrations/202612010003_studio_sales.sql` after the first two migrations. It adds structured project details and private follow-up fields to the existing enquiries table. Existing enquiries and the previous submission endpoint remain available. If only the previous endpoint is installed, the contact form can deliver a plain-text brief and the inbox still shows it.

Open **Studio → Project requests** to review briefs, propose a call time in an email draft, record the agreed time, and set follow-up dates and statuses. The email link opens your mail app. Send the reply there and use **Mark contacted** to record the contact. A customer’s preferred date and time window are a request. The owner confirms the actual time by email.

The public site and inbox use the same Supabase project, without a ChatGPT or calendar-service dependency. Run `tests/sales.sql` after all three migrations in the disposable fixture database.

## Studio CRM

Apply `migrations/202612010004_studio_crm.sql` once in the same Supabase project after migrations 001–003. The migration runs in a transaction, converts past Project requests into leads and copies their initial pipeline stage from the current request status. Future enquiries create leads through a database trigger. Existing request records, briefs, private notes and administrator permissions stay in place. Request status tracks enquiry handling, while CRM pipeline status tracks the sales relationship. Changes to the request, call confirmation and contact are recorded in the CRM timeline. Request follow-ups are shown in both views and can be completed or reopened in CRM.

Sign in to PAVANP with the same verified account added to `studio_admins`, then open `/studio-admin/#crm` or choose **Business → CRM** in Studio. The **Project requests** inbox also links each request to its customer. In **Pipeline settings** you can rename, reorder, add and archive statuses. The intake status is always active. Move a lead to a status of type **Paying client** to count that customer as a client. Follow-ups are shown on the dashboard in Sydney time.

Open a customer record to keep private notes, log email, call or chat summaries, schedule reminders and export the record as JSON. The export includes private CRM information. To send a project update, link the customer’s confirmed PAVANP account by matching its verified email, then compose the update in the customer record. Customers receive it in **Account → Project updates**, with a read control. Edits to the contact email unlink the account. These are persistent in-account notifications. Regular PAVANP chat and email stay separate.

For a dedicated test database, run `tests/platform-fixture.sql`, apply migrations 001–003 in order, then use `psql -v ON_ERROR_STOP=1 -f supabase/tests/crm.sql`. The CRM test seeds a pre-migration request and applies migration 004 itself. In a separate, empty test database, apply all four migrations and run `permissions.sql`, `builder.sql` and `sales.sql` to check the existing systems with CRM installed.

## Editing the current website

Sign in with the enrolled administrator account and open `/studio-admin/`. Choose a page in the navigation. Click content in the preview, or choose it from **Select website content**. The inspector shows its current copy, link, image description and design. Select a heading and double-click it to type on the canvas. Choose **Select section** for the section background and spacing.

Draft changes save to the existing Supabase draft after a short pause. Check the status before leaving the editor. Use **Full preview** to follow links, then **Publish site** after reviewing the result. Under **Published versions**, restore a revision, inspect it and publish to roll back. **Content backup** exports the draft as JSON. Stored media files stay in Supabase.

Apply `migrations/202612010005_studio_visual_media.sql` in the existing Supabase project to allow public visitors to load uploaded replacements assigned directly to built-in elements. The policy reads references from the published release. Authorised previews continue to use the administrator session.

## Managing multiple websites

Sign in and choose **Websites** in Studio. PAVANP opens its original visual editor, CRM, media library and version history. The registry links to these existing records in place. No copying or rewriting of the production draft is necessary. External websites retain their repositories, hosting and designs.

Apply `migrations/202612010006_studio_websites.sql` in the **existing** Supabase project's SQL Editor after migrations 001–005. It can be run again without resetting records. Before activation, administrators see the inspected website directory and the native editor. Opening an external record shows its connection state and the date of its availability check. GitHub deployment checks use public GitHub data on demand. A deployment to a preview environment does not verify a custom domain.

Open [Studio Websites](https://pavanp.me/studio-admin/?websites) with an enrolled administrator account. Use **View** to switch between cards and a table. Search by name, domain, industry, repository or customer. Filter by category or integration and group by category or industry. **Last published** refers to a Studio content release. **Check latest GitHub deployment** reports a separate source-code deployment and its named environment.

Choose **Register website**, or choose **Use as starting point** on a demonstration. Enter the new website's own identity, HTTPS homepage, repository and hosting provider. Choose its industry and planned adapter capabilities. A starting point copies its content structure, proposed capabilities and brand preferences. The new record receives its own identifier. Choose a CRM customer at registration or later in **Customer ownership**. To grant site access, obtain the verified account UUID from Supabase Authentication → Users. Choose **reader** or **editor** on the site record. CRM association alone grants no access. The PAVANP native editor continues to require platform administrator privileges.

### Publishing, backups and maintenance

Check the existing project's SQL migration ledger. Apply missing prerequisites through 008 in numeric order, then [009 website management](migrations/202612020009_website_management.sql). The registry, membership policies and shared field renderer require 006. Migration 009 adds FORGE, per-site onboarding capabilities, atomic registration with a CRM customer, maintenance notes and administrator-only content snapshots. It reads the existing saved draft in place. Keep the existing Supabase project, owner identity and storage buckets.

1. Select the site under **Current website**. Check its name and domain. For PAVANP, choose **Edit PAVANP website** or open **Pages**, **Content and SEO**, **Design and navigation** or **Media library** directly.
2. Edit a supported element in the preview. Review desktop, tablet and phone widths. Wait for the saved-draft confirmation or use **Save draft**. Select **Publish** to make the reviewed changes available from the public content endpoint. Open the site's own domain to check the release.
3. **Version history** tracks publications. Restore a version to the draft, review it, then publish when ready. For a checkpoint between publications choose **Content backups → Back up saved draft**. **Restore selected backup to draft** leaves the published version active. A revision conflict means someone saved a newer draft. Reopen the workspace before deciding which revision to use.
4. Use **Download backup** to keep an offline JSON copy. In the same site's editor, use the import control to review and restore it to a draft. Snapshot files identify the site and adapter. Older native Studio exports remain readable. Older field-adapter exports need their original `website-<site UUID>.json` filename. Snapshots keep media references. Back up the underlying storage files separately if you need disaster recovery.
5. Add maintenance tasks or dated observations under the chosen site. Tick completed tasks. The dashboard shows open task counts, recorded publications and the latest stored backup. Homepage observations have a date. Certificate expiry, continuous uptime and broken-link scans have no connected data source.

### Connecting an independent website

An owner-approved, one-time source integration is required on each independent site. Use **Website settings** to record its permanent HTTPS homepage. In its **Integration checklist**, choose **Download fields.js** and **Download homepage adapter**. Put the two files together in that site's static assets and load `studio-home.js` as a module after the homepage renders. The generated module contains the selected site's UUID, homepage and supported DOM selectors. A binding skips missing or ambiguous elements. A separately hosted site needs its own copy. For client-rendered sites, run the integration after mounting the relevant public page.

The repository supplies homepage bindings for AquaFlow, VERDANT Landscaping, EMBER, APEX, ESTATE, FORGE, VYRA and Verdant Landscape Studio. These sites remain pending until their owners install and verify the integration. A new website starts with a description binding. Extend the starter for further pages and fields. On public pages, mark editable leaf elements with a globally unique `data-studio-key`, a friendly `data-studio-label` and optional `data-studio-group`. The default kind is plain text. Supported kinds are text, link, image, video, alt, colour, background, font, padding, hidden and description. Annotate individual menu prices, service areas or listing fields with stable keys. Leave account, checkout and private content outside this contract. Only supported edits are offered.

Copy `assets/studio/sites/fields.js` to that site's static assets. Initialise it after the page is rendered:

```js
import {connectWebsite} from './fields.js';
connectWebsite({site: 'YOUR-REGISTERED-SITE-UUID', pages: [location.pathname]});
```

Supply actual same-origin page URLs for navigation. Each page must initialise the adapter. Allow the PAVANP Studio origin in the site's frame-ancestors policy and allow Supabase in its connect-src policy. Only use hosting origins trusted to handle that site's draft content. No service-role or GitHub credential belongs in the integration. After deployment, open the registered website and choose **Verify installed adapter**. Studio checks the selected origin and site UUID before offering to connect it. Administrators may also activate a verified connection in Supabase:

```sql
update public.studio_websites set adapter='fields-v1'
where id='YOUR-REGISTERED-SITE-UUID' and adapter='registered';
```

Open the site in Studio. Its preview reports the original field values and available pages. Click a marked element to edit it. **Publish** records a release for that UUID. Reload the independent site's URL to verify its public renderer. **Restore to draft** loads a historical release; publishing creates a new revision. **Export content** downloads a backup of the selected fields. New page structures and new field types require an adapter change in the independent repository.

Per-site media uses the private `website-media` bucket, a UUID-prefixed path, a 20 MiB per-file limit and release-scoped read rules. Uploads, historical releases, database usage, storage and egress count towards the owner's actual Supabase plan. GitHub public API rate limits and the individual hosting plans also apply. No monitoring subscription, model API or paid provisioning is required. Certificate expiry, link crawling and performance reports require a separate data source; Studio labels these as unavailable.

## Portfolio demonstrations

### Operating the native PAVANP editor

Sign in at `https://pavanp.me/#/login` with your enrolled PAVANP account, then open `https://pavanp.me/studio-admin/`. Choose a built-in page in the sidebar. Click its text or image in the preview, or search for its current text under the preview and choose the matching element. Use the selection inspector to change copy, a destination, an image description or design. For uploaded images and videos, open **Media library**, upload the file, select the original element and choose **Replace from media library**. Use the desktop, tablet and mobile buttons to review the result.

Use **Site settings and navigation** for the wordmark, footer description, portfolio, sales settings and menus. With a built-in page selected, **Edit existing header links** or **Edit existing footer links** copies the current links into an editable menu. Publishing a replacement footer menu displays those links as a custom group. Use **Built-in sections** to reorder or toggle supported native sections. Use **Content sections** to add or duplicate builder blocks. Games, account forms and other application logic remain code-managed.

Wait for **Saved draft** and a revision number before closing Studio or switching devices. **Publish site** releases the draft to the public renderer. Under **Published versions**, restore a revision to the draft, review it, then publish to roll back. **Content backup → Export draft JSON** downloads the content and media references. Back up uploaded files separately.

No new migration is required for the content finder or media replacement fixes. To check production, open the existing Supabase project → **SQL Editor → New query** and run `select public.studio_builder_version();`. Version 4 enables the existing sales publishing format. Check the project's migration records for 001–008, including 005 for visual media. In an installation with missing migrations, run only the missing repository SQL files in numeric order, using the migration-specific instructions below and above. Do not rerun the initial table creation on an existing installation.

Apply `migrations/202612010007_portfolio_media.sql` after migrations 001–006. This keeps the existing draft, releases, media, website registry and administrator memberships. It updates the five demonstration records to their permanent custom domains and extends the existing native publishing transaction; it does not create a separate CMS.

In **Studio → Site settings → Portfolio demonstrations**, administrators can edit the project name, URL slug, industry, planner defaults, live link, overview, design explanation, feature and technology lists, visibility, featured status and order. Desktop and phone images can use the included current screenshots or images uploaded to the existing Media Library. **Add demonstration** creates a new editable record. Save a draft to keep private changes, use the preview controls at desktop, tablet and phone sizes, then publish when ready. Published entries feed the homepage, Work page, project detail view, sales case studies, Ask PAVANP, scope planner, enquiry attachment and command palette.

The database validates unique safe slugs, HTTPS links, field sizes and Media Library references. Only a signed-in member of `studio_admins` can save or publish. Uploaded portfolio screenshots remain in the private bucket and become readable through the existing signing endpoint only while an enabled published project references them. Static built-in screenshots stay under `/assets/studies/`.

For a disposable database, load `tests/platform-fixture.sql`, apply migrations 001–007 in order, then run `tests/permissions.sql`, `tests/builder.sql`, `tests/sales.sql`, `tests/visual-media.sql`, `tests/website-isolation.sql` and `tests/portfolio.sql`. `portfolio.sql` verifies administrator enforcement, unsafe-input rejection, release sanitisation, registry upgrades and release-scoped screenshot access.

## Website configurator and sales activity

Apply `migrations/202612010008_sales_conversion.sql` after 001–007 in the existing project. It retains the Studio publish transaction and adds public sales settings and aggregate activity. Use the existing Supabase migration ledger to confirm prerequisites. When 004 is active, the existing enquiry trigger associates each stored request with a CRM lead.

In **Studio → Site settings and navigation**, open **Website configurator pricing**. Turn estimates on only after approving the rates. Base rates cover one page. Enter the additional page rate, design adjustments and optional feature rates in AUD. Enter zero for included items and leave unpriced items blank. The configurator shows **Request a quote** when any selected component lacks an approved rate. Existing package copy and prices remain under **Services → Packages**. Treat estimates as indicative and check the scope before issuing a quote.

Use **Industry recommendations**, **Configurator option labels**, and **Sales FAQs** in the same settings screen to update public sales content. Save the draft, preview the Plan or Services page, then publish. To roll back, load a version from history and publish it. **Project requests** shows the full brief, contact details, enquiry status, call preferences and follow-up date. Open its CRM link for the associated lead. **Sales activity** shows recorded actions and stored enquiries over the last 30 Sydney calendar days, with no personal details in the activity table. Activity counts represent actions and can include repeat visits.

For a disposable database, apply 001–008 in order and run `tests/sales-conversion.sql` to check publishing, restoring, enquiry idempotency and access rules. The public preview, recommendations and guide run in the browser without a model provider.

## Operating Client Space

Use [Client Space](https://pavanp.me/client-space/) for customers. Administrators can open **Studio → Business → Client workspaces**, search for a CRM customer, or choose **Manage Client Space** on their CRM profile. Both use the existing PAVANP sign-in. The customer portal has no deployment or repository credentials.

### Activate the portal

In the existing Supabase project, check the migration ledger, apply any missing migrations 001–009 in order and then apply [010 Client Space](migrations/202612020010_client_space.sql). Then apply [011 Client access and reporting](migrations/202612020011_client_access_reporting.sql). Migration 010 creates the customer-facing projects and the private `client-files` bucket. Migration 011 adds one-time invitations, stored feedback locations, launch history and aggregate reporting.

If you use the Supabase dashboard, open your existing **Pavanp** project, choose **SQL Editor → New query**, click the blank editor beside line 1, paste the SQL file contents and click **Run**. Use a separate new query for each missing migration. On GitHub, click the file's **Raw** button before copying so the paste contains only SQL. To check which portal scripts are installed, run this read-only query in the same editor.

```sql
select
  to_regprocedure('public.studio_register_website(uuid,jsonb,uuid)') is not null as website_management_009,
  to_regprocedure('public.client_website(uuid)') is not null as client_space_010,
  to_regprocedure('public.client_pin(uuid,uuid,text,text,integer,integer)') is not null as client_access_011;
```

If all three values are true, open Client workspaces. If 009 is true and 010 and 011 are false, run 010 followed by 011. If only 011 is false, run 011. If 009 is false, check the earlier migrations against the existing database first. Migration 010 is transactional and should be applied once. Use the existing verified Studio administrator enrollment. Account chat uses the existing `pp_messages` table and its sender/recipient policies documented with the account messaging code in `index.html`. The project workspace detects a missing messaging table. Browser calls run in the existing account communication screen and require its usual signalling and device permissions.

### Run a customer project

1. Create or open the customer's CRM record with their contact email. Open **Manage project → Account access** (on a new workspace, Account access is already visible), click **Create secure invitation**, copy the selected URL and send it privately. The customer opens that URL, signs in with the matching verified email, and returns to Client Space. A new invitation supersedes the previous link and expires after seven days. **Cancel pending invitation** invalidates it immediately. For customers who already have verified accounts you can use **Link verified account** directly. Google sign-in and email/password both use the existing Supabase identity.
2. Give the project a title, business name, optional public HTTPS logo, stage, optional percentage and target date. The creator is the project chat contact. Create additional projects from **Manage project**. Customers select their assignment in the workspace header. Their **Brief** is a resumable checklist tied to that project and its CRM customer. **Documents** accepts private PDFs and supported images up to 10 MiB.
3. Use **Timeline** to share meetings, milestones, completion and updates. Use **Design review** to share a named deliverable with an immutable HTTPS preview URL for each revision. A mutable URL will continue to show the latest hosted design. Customers can open previews in a separate tab, compare versions, record viewport coordinates, request changes and approve a particular version. Share a separately named final version to collect final approval.
4. Share quotes, invoices, agreements and payment records as documents. Use actual AUD documents from your billing system. The portal stores these records and provides authorised downloads. Use Quotations for structured customer acceptance. Payment collection and accounting reconciliation stay with your billing provider. Keep private internal notes in Studio CRM.
5. Under **Studio → Websites**, associate the delivered Customer-category website with the same CRM customer. Select it in **Manage project**. To allow direct content publishing on a connected fields-v1 website, enter only approved existing **plain-text** field keys, one per line. Leave the list empty for read-only access. The customer sees these values from the current publication. Publishing checks the site, key and revision and stops if an unpublished Studio draft exists. Content changes appear in the existing website release history. Granting Studio membership is unnecessary for customer portal editing.
6. Record the actual launch date and maintenance arrangement in project settings. Changes are added to the project timeline. Handle requests in **Support**, attach files and record resolutions. Use **Preview customer view** to inspect a read-only project presentation. Unlink the CRM account to revoke portal access; separately granted Studio memberships and historical direct messages remain in their respective systems. Replacement owners should receive a new CRM customer record and project.
7. Notifications live inside the existing CRM notification centre. Customers can mark records read and mute project notifications. In-app notifications require no email service. Under **Website → Website analytics → Import a provider report**, administrators can load actual daily metrics for the linked Customer website from a JSON file. Select a report period to inspect daily metrics and rankings. Missing measurements stay empty. Sources and dates display alongside the data.

   The import format is a JSON array with one object per calendar day, up to 366 days. Each object requires an ISO `day` and a measured field. Supported integer fields are `visitors`, `page_views`, `enquiries` and `conversions`. `availability` is a percentage. Optional `popular_pages`, `traffic_sources` and `devices` are objects mapping aggregate labels to whole counts. Omit unknown fields. Importing a date again replaces that day's report for the same customer and website. Use aggregate page paths without query strings and exclude personal identifiers. Automatic provider collection requires a separate provider connection.

### Verification

In a disposable database, apply the repository platform fixture and migrations in order and run `supabase/tests/client-space.sql`. It uses two customers and an administrator. With the site served locally and Playwright Chromium installed, run `python3 checks/client-space-browser.py http://localhost:PORT` for the fixture browser journey. Keep test accounts, files and notifications out of the production database.

## PAVANP Care

Open **Studio → Business → PAVANP Care** with an enrolled administrator account. The health table includes all registered sites. **Needs attention** includes overdue checks, failures, confirmed broken links, near-expiry dates and outstanding work. Open a website to see its evidence, maintenance settings, tasks and completion history. [Open Care](https://pavanp.me/studio-admin/?care)

### Activate the database and scheduler

1. In the existing Pavanp Supabase project, open **SQL Editor → New query**. After migrations 001–011, paste the raw contents of [012 Care](migrations/202612020012_care.sql) in the blank editor and click **Run**. The migration is transactional and repeatable. It starts with all sites unmonitored. It creates no subscriptions or prices.
2. In **Care → Scheduler setup**, choose **Generate or replace runner token**. Copy it and open the GitHub repository's **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Name it `CARE_RUNNER_TOKEN` and paste the token as its value. Generating a replacement immediately invalidates the old one. The database stores its hash. The token only authorises claiming work and recording observations.
3. In the same GitHub settings, choose **Variables → New repository variable**. Name it `CARE_HOSTS`. Enter the exact, comma-separated public DNS names that you administer or have permission to monitor, for example `pavanp.me` for the main website. Use the registered canonical HTTPS hostname. Leave the allowlist empty to suspend the workflow.
4. In **Care → Website health**, select a site, set **Monitoring interval**, then **Save settings**. In GitHub **Actions → PAVANP Care → Run workflow**, select **main** to start a run now. Check the workflow result, then refresh Studio and check **Last scheduler contact** and the site's observation time. Duplicate runs lease only due sites. Site settings, plan management and maintenance work operate independently of the scheduler.

GitHub Actions runs the schedule at minute 23 of each UTC hour on the default branch, including when browsers are closed. Actions must be enabled. Each run claims at most eight due sites, prioritising the oldest due time, with three concurrent probes and a six-minute job timeout. Intervals are 1, 6, 12, 24 or 168 hours. GitHub can delay or skip scheduled jobs, including on inactive public repositories. Off, awaiting-first-check and overdue states remain visible. Check Actions and the heartbeat if observations stop. Standard hosted runners are free for public repositories subject to GitHub's policies. For private repositories check your plan's included minutes and spending limits before enabling the schedule. Supabase storage, database and transfer quotas apply. Observations and incident transitions are retained for 90 days and pruned by the active runner.

### Evidence and alerts

The runner uses one public IPv4 vantage point. It resolves and validates the approved hostname, pins the connection to a public address, verifies TLS hostname and chain, and follows up to two same-host HTTPS redirects on port 443. The measured duration includes DNS, TLS, response headers and an initial bounded HTML sample. Care checks up to three distinct same-host links with HEAD and records confirmed 404/410 paths. Restricted responses, off-scope redirects, unsupported addresses and missing observations display their own status. Browser rendering metrics, a full crawl and geographically distributed uptime require additional measurement.

Two consecutive failed observations open a downtime alert. Further failures leave that incident open. A successful response records one recovery. View transitions under **Maintenance alerts** in Studio. These alerts are in-app. Record the registrar's verified expiry date and evidence manually. **Check GitHub deployments** looks for recent successful production or GitHub Pages deployment records in the registered repository using GitHub's public API. It reports unavailable records and access or rate-limit errors. A successful deployment record does not verify which origin serves a custom domain.

### Run maintenance and share reports

- In **Maintenance plans**, enter the included services and limits. Prices are optional monthly AUD amounts with an illustrative or approved label. Assign a plan in the site's settings. Billing stays in your existing business process.
- Open **Add task or issue** to set a priority, deadline, checklist and optional repeat interval. Save the work to start checking items. Complete the checklist, add a private resolution note and optionally write a customer-facing summary. Completing recurring work creates one successor with a fresh checklist. Ordinary website management sees the same tasks.
- Use **Content snapshots, export and restore** on supported sites to open the existing Studio backup workspace. Restores create drafts for review. Snapshots store content and media references. Source archives, media binaries and database recovery are separate. Care shows their status as unverified unless evidence is available.
- In **Client Space → Care**, a verified customer sees a branded 30-day report for their linked Customer-category website. It includes the assigned plan, scoped health observations and explicitly shared completed work. Choose **Print / save report as PDF** for a copy, or **Project support requests** for the existing support conversation. The report excludes private task titles, resolutions and notes. Website reassignment does not transfer the previous customer's observations or shared work.

## Running business operations

Sign in as the Studio administrator and open [Today](https://pavanp.me/studio-admin/?today). Use the search and record-type selector to find enquiries, leads, deadlines, approvals, quotations, support requests and Care tasks. Dates sort first. Recent CRM activity covers seven days and website observations cover 24 hours. Unavailable sources are named above the workspace. Reads use the existing access policies. Loading Today reads live records and consumes Supabase requests and bandwidth; it does not schedule monitoring.

1. From Today, choose **Convert to project** on the appropriate lead. Conversion reuses the CRM customer and returns the same project on retry. For projects manually created before conversion was available, open the existing project directly; there is no automatic historical match.
2. In that project's **Quotations** tab, enter item descriptions, quantities, AUD unit prices and either Once or Monthly. Record selected options, inclusions, revisions, milestones and timing in scope. Supply your own terms and expiry. The discount applies to the one-off subtotal. No tax or payment collection is inferred. Save a draft revision, inspect the totals, then explicitly share. The customer can accept or decline the issued version through Client Space. Printing supports the browser's Save as PDF destination. Revised quotations prefill the latest version and retain prior decisions.
3. Under **Brief**, select design references and record the audience, features, content and requirements. Edits autosave after a pause. Copy or export the saved brief. In Studio Websites, select **Use as starting point** on a demonstration or register a Customer or Development website with an industry structure. **Generate a website starter** exports a new one-page HTML file. Host the file with the supplied fields.js, then verify the installed adapter. Choose the associated website in project settings. Hosting and source deployment stay with the owner.
4. **Delivery** contains internal tasks and an idempotent launch checklist. After completing all checks, verify the deployed domain yourself and explicitly share the launch date, observation and handover instructions. Customers can print their handover. Configure the delivered site in the existing Care workspace for maintenance and monitoring.
5. Enable **support task automation** on Today to create an internal work item when a customer posts a new support request. Resolving the request completes the corresponding task. Both operations run in the same database transaction as the support event. They have no separate scheduler, email delivery or retry queue. Existing CRM intake, portal notifications and Care monitoring continue through their original integrations.

Apply any missing migrations 001–012 in order to the existing Supabase project, then apply [013 business operations](migrations/202612020013_business_operations.sql). Use the project's migration history first. New records are private by default. The owner can run the operations SQL test after the platform fixture and migrations in an isolated database. Existing Supabase storage, bandwidth and database quotas and any configured Care runner limits apply.

## PAVANP Connect

After migrations 001–014, apply [015 Connect](migrations/202612020015_connect.sql) once to enable Studio → Extensions and Client Space → Extensions. The [Connect integration guide](../connect/README.md) covers installation, tenant access, public APIs, previews and disposable database checks.

## Approved development briefs

Apply migration 016 after Connect. Follow the [operating guide](../OPERATIONS.md) to approve a saved revision, import accepted scope as delivery tasks and prepare the linked website.

## Agency proposals and finance

After verifying migrations 001–017, apply **018 Project finance** followed by **019 Structured proposals** and **020 Sales assessments** in the same Supabase project. Each migration is transactional. The [billing guide](../FINANCE.md) covers backup, installation, permissions, financial configuration and recovery. The [psql installer](install-agency.psql) is intended for a verified 017 baseline. Run [installation-check.sql](installation-check.sql) to inspect schema markers without changing data.
