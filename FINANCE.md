# PAVANP proposals and billing

## Activate the workspace

1. In the existing Supabase project, make a database backup, retain private Storage and rehearse recovery on a separate project. Compare the migration history with the [read-only installation check](supabase/installation-check.sql). The first seventeen migrations provide the CRM, projects, quotations, Intelligence and expenses.
2. In the Supabase SQL Editor run [018 Project finance](supabase/migrations/202612030018_project_finance.sql) then [019 Structured proposals](supabase/migrations/202612030019_project_proposals.sql) and [020 Sales assessments](supabase/migrations/202612030020_sales_assessments.sql). Run each whole file in its own query. When all 001–017 migrations are installed and all three new ones are absent, an owner with an existing authorised psql connection can instead run `psql -X -f supabase/install-agency.psql` from the repository. Confirm the connected database first. Each migration commits separately. If a later migration fails, check which objects committed, resolve the reported error and run only the missing migration. Keep credentials in your existing secure connection configuration.
3. Run the installation check again. Sign in with your enrolled administrator account and open [Business setup](https://pavanp.me/studio-admin/?setup). Each result describes the evidence returned for this session. A readable table can still be empty. Check the Care heartbeat and observations separately before relying on scheduling.
4. In [Finance](https://pavanp.me/studio-admin/?finance), expand **Invoice issuer settings**. Enter your actual trading name and GST status. Enter the correct ABN where applicable. A registered issuer requires an ABN. Verify these details and the GST treatment with your own records or adviser. Save customer-facing payment instructions, or an optional HTTPS link from your existing provider. Issued documents retain the settings in effect at issue. Routine operation uses the existing site and Supabase. There are no new environment variables or paid services.
5. Rehearse with an authorised administrator and two isolated customer accounts. Check a draft is private, one customer can open their issued invoice and the second customer sees only their own project records. Use a disposable environment for payment entries and fixtures.

## Assess a sales opportunity

Open [CRM → Pipeline](https://pavanp.me/studio-admin/?crm&section=pipeline), expand a lead, then **Website opportunity assessment**. Record qualification, lead source, tags, outreach, estimated AUD value and any private reason for closing. Enter the observed issues and your recommended improvements separately. Save, then preview or download the printable customer assessment. Only the customer name, version and those two customer-facing sections appear in the download.

**Convert to project** preserves the lead association. Within that project’s quotation editor, **Use saved opportunity assessment** appends the two customer-facing sections for review. Keep private observations in private fields. A prospect's estimated value has no effect on the amount quoted or invoiced.

## Make a proposal and collect a decision

Open the project in **Studio → Client workspaces → Quotations**. Enter scope, schedule, optional narrative sections, line items, validity and your own terms. Choose **Use published planner pricing** to copy a published rate into a line. Check the billing frequency and final price. Discounts apply to the one-off subtotal.

For reusable text, create a business-wide article in **Operations → Knowledge** in a folder named **Proposal templates**. Enter customer-facing wording in the article's notes. Leave website and project unassigned. In the proposal editor choose **Reuse a proposal section**, inspect the wording and append it to a draft field. The first 100 active templates are listed in title order.

On a project linked to a customer website, you can select a shared Intelligence report. Up to eight recorded review findings are copied into that quotation version. Enter your own assessment under **Manual observations**. Review the draft and choose **Share with customer**. [Client Space](https://pavanp.me/client-space/?section=quotations) shows the shared document and provides print, accept, decline and revision actions. Sharing creates an in-app project update. The customer can request a revision before expiry. Studio records the request and creates an internal task. Prepare and share a new version for acceptance. Accepted prices and proposal text remain attached to their quotation version.

## Issue a deposit, milestone or monthly invoice

1. In the project choose **Invoices → New invoice from accepted quotation**. Enter a description the customer will recognise, the total AUD amount, the GST component if applicable, and a due date. For a recurring service select **Monthly** and its service month. Save the draft.
2. Check the draft and choose **Issue to customer**. Issuing assigns a number, fixes the issuer and recipient details, and creates an in-app update. The sum of issued milestone invoices for a quote cannot exceed its discounted one-off total. Each service month allows one issued invoice per accepted quote up to the agreed monthly amount. Issue each month's invoice manually.
3. The customer opens **Client Space → Invoices** and can print or save the issued invoice as PDF. A configured payment link opens the external provider. Returning from the provider has no effect on the recorded balance.
4. After confirming a payment or refund occurred, open **Private payment records** under the invoice. Record the amount, date and your private evidence reference. Use **Mark reconciled** once checked against your own evidence. Only the net paid amount and balance appear in the customer's invoice. Keep original payment evidence securely with your business records.
5. Correct or withdraw drafts before issuing. Issued financial details stay fixed. Record only refunds that actually occurred. Issued-invoice cancellation, credit notes, automatic monthly billing, bank reconciliation feeds and provider webhooks require separate workflows. Resolve billing errors with the customer and your accounting records before recording further transactions.

## Review the month and recover from interruptions

[Finance](https://pavanp.me/studio-admin/?finance) shows invoiced totals, manual receipts, refunds, dated actual Operations expenses and all-date outstanding balances. **Project cash flow** subtracts recorded expenses from net receipts. Unassigned costs appear separately. Figures depend on the transactions entered and do not establish tax liability or accounting profit. Choose **Export monthly records** for a private JSON report. Keep exports in authorised storage. [Today](https://pavanp.me/studio-admin/?today) lists outstanding invoice due dates.

On a network interruption, reload the project, inspect the saved draft or ledger and check the original evidence before re-entering a transaction. On a revision conflict, compare with the current version before resaving. If access is denied, check the verified customer association and project identity. Restore database backups in a separate environment and compare invoice numbers, accepted quote revisions, ledger totals, invoice sequence and access policies before planning any production recovery. The monthly export is a report. A database backup is required for recovery.

## Verify changes in an isolated environment

Use PostgreSQL and the repository's disposable Auth and Storage fixture. Apply migrations in order and run the transaction-based SQL checks under `supabase/tests`. Use a separate database for the CRM upgrade fixture, which intentionally retains an older enquiry. The assessment, proposal and finance checks cover replay, stale writes, cross-customer access, quote and billing limits and private ledger entries.

The [persisted browser test](checks/management-workspace-browser.py) uses the [local PostgREST setup](connect/README.md) with migrations 001–020, Chromium, Python Playwright and `pdftotext`. Supply the local site URL, local REST URL and the disposable signing-key file. It exercises a verified-account fixture, invitation redemption, quotation acceptance, invoice issue, partial payment, PDF content and a second customer's access. The [browser service fixture](checks/agency-billing-browser.py) additionally covers assessment export, templates, published pricing, reconciliation, refunds and monthly export. Keep fixture keys and data outside production.
