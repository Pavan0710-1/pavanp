# Running PAVANP

Start your working day in [Today](https://pavanp.me/studio-admin/?today). Choose the enquiry, approval, deadline or Care issue that needs attention. An unavailable source means Studio could not load that part of the queue.

## Find work in Studio

Sign in with your existing administrator account. Use **Search** or **Ctrl K** (**⌘ K** on Mac) to find a workspace, customer, project or website. **Create** opens the customer, project, website or content page form. **Notifications** shows due follow-ups and recorded maintenance alerts. On a phone, the button at the top left opens the workspace navigation.

To invite a customer, open **Client workspaces**, choose their CRM record and create or select their project. Choose **Invite customer**, then **Create secure invitation** and **Copy invitation**. Share that link privately with the customer at the email shown. They use their matching verified PAVANP account. **Preview customer portal** opens a read-only preview. Customers can return directly to [Client Space](https://pavanp.me/client-space/).

## Activate and check the installation

1. Open the SQL Editor in the existing Supabase project. Run the read-only [installation check](supabase/installation-check.sql). Compare the object markers with the project's migration history. A marker identifies a schema object. Check deployed definitions if an installation was interrupted or applied manually.
2. Back up the database and private Storage objects. Rehearse outstanding changes on an isolated copy. Apply only missing files in [migration order](supabase/migrations/). The project-to-website workflow requires **016**, after **001–015**. Do not run the test fixtures in production.
3. Enrol your verified user UUID using the [Studio activation instructions](supabase/README.md). Sign in through the normal account screen. Keep Studio membership restricted to staff. For a customer, use the CRM invitation or verified account association. To revoke customer access, unlink the account and cancel outstanding invitations.
4. Exercise a controlled customer project before accepting orders. Confirm a stored enquiry, owner-only records, customer access, private downloads, publishing and restoration. Use a second account to check isolation. If the schema exists but Studio reports it missing, verify project identity, grants and the PostgREST schema cache before retrying.

## Take a project from enquiry to delivery

| Step | Where to work | Result |
| --- | --- | --- |
| Scope the work | [Planner](https://pavanp.me/plan/) or [Website Intelligence](https://pavanp.me/intelligence/) → enquiry | A confirmed stored request can enter CRM. An email draft needs sending separately. |
| Start a project | Today → lead → **Convert to project** | CRM customer and project are associated. Repeated conversion reuses the project. |
| Issue the quote | Project → **Quotations** | Enter actual AUD amounts and terms. Review, share, then let the customer record a decision in [Client Space](https://pavanp.me/client-space/). Print the issued revision to PDF if needed. |
| Collect requirements | Client Space → **Brief** and **Documents** | The customer saves business details, industry information, design references and assets. Record intended public introduction copy under Website content. |
| Approve development | Studio CRM → customer → project → **Build website** | Review the saved requirements, then approve that revision. Download its private package with the accepted quote as it stood at approval. For changed scope, save a new intake revision and review it before approving again. |
| Plan delivery | Build website → **Create internal tasks from accepted items** | Each quotation line produces one internal task per quote version. Repeating the action skips existing tasks. Review earlier tasks when a revised quotation supersedes a version. |
| Prepare the site | Build website → choose industry, brand and sections → **Register website for this project** | The site belongs to this CRM customer and project. A repeat reuses its registration. Review the configuration and download the private package for development. |
| Generate files | **Generate a website starter** → edit public copy → **Preview draft** → download index.html and fields.js | Host both on your authorised domain. Set the permanent homepage before generating the connected version. Keep the private JSON with the project, outside the hosting directory. The HTML contains only the public text entered in the starter. |
| Review and launch | Project → **Design review**, **Delivery** | Share version-specific preview URLs, collect approval, complete the checklist, deploy through the website's host and independently verify its live domain. Share handover documents in Client Space. |
| Maintain | Studio → **Websites** → selected site → Care | Assign an agreed plan, record work and share customer-visible maintenance summaries. Handle customer requests through Support. |

## Publishing, extensions and recovery

Select the website by name and domain in [Websites](https://pavanp.me/studio-admin/?websites). Check its adapter status. Registering a site gives it a management record. For independent sites, the owner must install and verify the adapter before Studio can deliver content. Review the supported fields, preview the draft and explicitly publish. Restrict any customer editing to approved field keys. [Adapter and publishing guide](supabase/README.md#connecting-an-independent-website)

Use [Extensions](https://pavanp.me/studio-admin/?extensions) to configure supported forms and bookings per website. Review their records in that website's workspace. Use the [Connect guide](connect/README.md) for installation and capacity rules. Open [Studio Intelligence](https://pavanp.me/studio-admin/?intelligence) for audit history. The [measurement guide](intelligence/README.md) documents actual inspection limits, caching and source availability.

Restore a website snapshot to a draft, inspect the website identity, preview it, then confirm publication. Keep independent copies of source, media binaries and database backups. Rehearse database restoration in a separate project and verify permissions and private file access before considering a backup recoverable. On a stale revision, reload, compare and reapply the intended edits. On a failed registration, reopen the same project and retry. [Recovery and maintenance guide](supabase/README.md#publishing-backups-and-maintenance)

## Infrastructure and costs

The approved build workflow runs in the browser and existing Supabase database. It requires no AI key, worker or new subscription. Custom source changes and initial independent-site deployment still need a developer or an authorised host operator. Studio publishes supported content through the installed adapter.

Care scheduling uses GitHub Actions, the secret `CARE_RUNNER_TOKEN` and the repository variable `CARE_HOSTS`. Scheduled Intelligence also requires `INTELLIGENCE_SCHEDULE=enabled` and a per-site schedule. Confirm a successful workflow **and** a stored observation. Check Supabase storage and egress, Actions usage and hosting quotas in the owner's actual provider plans. [Scheduler setup](supabase/README.md#activate-the-database-and-scheduler)

Open [Studio Operations](https://pavanp.me/studio-admin/?operations) for renewals, provider references, expenses, changes, internal documentation and incidents. Apply migration 017 after the 16 core migrations and follow the [Operations Centre guide](studio-admin/operations/README.md).

In **Today**, use **Due dates** to focus on overdue work or the next seven Sydney calendar days. Open a lead or reminder to go directly to the CRM customer. Open a quotation, support request or design review to reach the relevant tab in the project workspace.

Open [CRM](https://pavanp.me/studio-admin/?crm), select a customer, then expand **Prepare outreach draft** under Customer leads. Enter your own observation, suggest a service and optionally select a published portfolio concept. Review and edit the message before saving it to private customer activity. Reopening the composer loads the latest saved draft. Copy the reviewed message if contact is appropriate. Record actual communication separately and schedule the follow-up on the same profile.

For proposals and billing, start in [Business setup](https://pavanp.me/studio-admin/?setup), then configure [Finance](https://pavanp.me/studio-admin/?finance). Use the project’s Quotations and Invoices tabs to share approved scope, issue a milestone invoice, record payments and review the balance. [Proposal and billing operating guide](FINANCE.md)
