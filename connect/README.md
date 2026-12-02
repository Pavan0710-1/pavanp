# PAVANP Connect

Studio → Extensions manages reusable widgets for the existing website registry. Client Space → Extensions shows the business records shared with that project. The isolated playground at `/connect/` runs the actual form, booking and calculator renderers with local preview handlers. Its **Test a configured installation** frame calls the live public API and stores real submissions.

## Activate and install

1. Check the migration ledger of the existing PAVANP Supabase project. Apply missing prerequisites through 014, then run [015 Connect](../supabase/migrations/202612020015_connect.sql) once as the database owner. The migration runs in one transaction. Publish the static files from this repository through the usual site deployment.
2. In Studio → Websites, choose a registered website and open **Extensions**. For customer access, link a Client Space project to that website and select it when creating the installation. A Studio-only installation can collect private business records for staff. A project association is permanent for an installation.
3. Choose a working extension. Pick a template or shared preset, edit its fields, appearance and business rules, and try the desktop and mobile previews. Calculator templates start with zero rates. Set your own prices. Save disabled while preparing the configuration.
4. Set client permissions and workflows, enable the widget and save. Expand the installed extension and use **Test public configuration**. Paste its generated iframe into an authorised page on the customer website. The host needs HTTPS and a content policy that permits frames from the PAVANP site. The parent can set iframe width, height and placement; the document inside handles its own responsive layout.
5. Visit the customer page and complete a test there. The manager distinguishes an enabled configuration, a successful API read, a reported matching-origin frame load and a received request. An origin observation depends on referrer policy and is advisory. The snippet itself cannot modify a customer website.
6. Subsequent saves update the same installation. Already-open public forms reject submissions against out-of-date settings. Disabling stops public reads and submissions. Removal retires the link and retains records in the database for staff. Customer or website reassignment invalidates a stale project association; issue a fresh installation for the new business.

Example for any static site or framework that renders HTML:

```html
<iframe title="Request an appointment"
        src="https://pavanp.me/connect/widget.html?v=1&amp;id=INSTALLATION_UUID"
        loading="lazy" referrerpolicy="origin" width="100%" height="620"
        style="border:0"></iframe>
```

A public installation ID is a routing identifier. The iframe uses the existing Supabase publishable key. Studio and Client Space use the existing signed-in session. Only the public configuration, anonymous availability and the caller’s submission receipt are exposed through the widget. Keep all fields in a widget configuration suitable for public display.

## Working extensions

| Extension | Configuration and result |
| --- | --- |
| Forms and enquiries | Contact, quote request, questionnaire, service enquiry and feedback templates. Add questions, choose their steps, require an answer or make it conditional on an earlier answer. Text, long text, email, choices and small UTF-8 text attachments are supported. |
| Appointment bookings | Set named services and durations, business time zone, closure dates, staff working weekdays and opening/closing times, and a daily limit per staff member. The backend offers 15-minute start increments for the next 90 days. Requested and confirmed bookings both reserve time. Use the same stable staff ID across installations that share a calendar on one site. Client Space can review, confirm, reschedule or cancel. Reschedule inputs use the operator’s device time zone; records display the business time zone. |
| Service calculators | Plumbing, landscaping, automotive, beauty and general templates. Add base services, sizes, area or quantity units and extras as separate lines. Zero omits an item. Set prices in AUD cents, a percentage discount and minimum charge. The visitor sees an indicative estimate and may send it with contact details. The server recalculates the saved amount. |

Brand settings cover colours, typeface, button treatment, borders, radius, spacing, layout, alignment and light/dark mode. Saved presets copy settings into independent installations. Standard iframe isolation keeps surrounding styles separate. The reusable renderer also exports `widget(root, config, api)` for a first-party ES module integration. Supply the scoped widget stylesheet and the `slots` and `submit` callbacks as in [embed.js](embed.js). The inherit typeface option adopts the containing document’s font.

## Customer access and workflows

A website’s project and customer must still match the installation. A conflicting customer assignment in the website registry blocks access and public collection. The backend uses the existing verified-account and archived-customer checks.

| Access | Client capabilities |
| --- | --- |
| None | No installation or record access. |
| Read | Read this project's shared installations, submissions, text attachments, booking history, estimates, totals and events. |
| Operate | Also review enquiries, confirm/reschedule/cancel bookings and retry failed workflow events. |
| Configure | Also edit the public settings, branding and notification/follow-up preferences. |

Studio administrators control publication, removal, package prices and client access. Connect events record submissions, optional in-app notifications, follow-up delivery and booking status changes. Enabled notifications appear under Client Space → Notifications when the customer’s project notifications are active. Optional follow-ups use existing private project tasks and a unique source key. If delivery fails, the business record survives, the event records the failure, and an authorised operator can retry from its history.

Existing Support and Care/Intelligence maintenance workflows retain their own project or website associations. Business enquiries do not create PAVANP sales leads. Business information and project intake continue to use Client Space. Select priced extensions in **Service packages and proposals**, enter agreed one-off or monthly amounts in cents, save the package and create a project quotation draft. Review and share through existing Quotations. Creating a draft neither sends external communications nor charges a customer.

## API v1

Use the existing Supabase REST endpoint at `/rest/v1/rpc/<function>` with JSON POST bodies and the public `apikey` header. Authenticated operations also require the user's Bearer token. Widget URLs pin major version 1. A configuration save increments the installation revision. A future incompatible schema needs a new major version and renderer. Fields and enum values for v1 are defined in [catalog.js](catalog.js) and enforced by [migration 015](../supabase/migrations/202612020015_connect.sql).

| Anonymous function | Arguments and response |
| --- | --- |
| connect_open | `{target, v:1, embedding_origin?:string}` → kind, version, revision, public settings. |
| connect_slots | `{target, v:1, service, worker, day:"YYYY-MM-DD"}` → rows with available UTC instants in `slot`. |
| connect_submit | `{target, v:1, expected, request_id, data, trap:""}` → receipt UUID and nullable `amount_cents`. Use the revision from open. Reuse the UUID for an identical retry. |

Form data uses `{"answers":{"field_id":"value"}}`. Omit hidden answers. For file fields send `{"name":"notes.txt","text":"UTF-8 text"}` as the answer. Each upload is limited to 8 KiB and downloaded as an attachment. Each entire submission has a 24,000-byte JSON limit. Booking data uses `{name,email,service,worker,slot}`. Calculator data uses `{name,email,quantities:{item_id:"2.345"}}`. Quantities support three decimal places; each line rounds to cents, then the percentage discount is rounded and the minimum is applied.

Authenticated manager operations are `connect_save`, `connect_remove`, `connect_action`, `connect_retry`, `connect_report` and `connect_notifications`. Read record/event history through RLS-protected REST tables. See [manage.js](manage.js) for complete request bodies and error handling. Public submission and availability return validation errors for obsolete, unavailable or conflicting requests. The widget displays the error and issues a receipt only on success.

## Operation and limits

The runtime needs a static host, an existing Supabase project with Auth, PostgreSQL and PostgREST, and the public configuration in the repository. It uses no AI, payment, calendar or external messaging service. Notifications are in-app. A weekly window per staff member, date closures and single-staff appointments are supported. Form uploads deliberately accept small text files only. Budget storage and backups for retained business records and attachments, and arrange record retention under each business’s policy. No automated purge is scheduled.

Submission transactions serialize competing requests. The endpoint enforces configuration, required/conditional answers, attachment bounds, catalogue prices, a honeypot and a per-installation cap of 60 accepted submissions per rolling five minutes. A shared cap can temporarily throttle legitimate traffic during a flood. Higher-volume sites can add a verified edge challenge and ingress limits using their own infrastructure. The dashboard exposes public configuration health and recent events; it does not promise continuous external uptime monitoring.

## Testing

- Preview locally from the repository root with `python3 -m http.server 3000` and open `/connect/`.
- For a disposable PostgreSQL cluster, apply `supabase/tests/platform-fixture.sql`, apply migrations 001–015 in numeric order and run `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/connect.sql`. The tests use rolled-back fixtures and include isolation, validation, retries, spam limits, booking conflicts and removal.
- For a persisted browser test, load `supabase/tests/fixtures/connect.sql` in a fresh dedicated fixture database. Grant schema usage on `auth` to the test API roles. Run local PostgREST with exposed schema `public`, anonymous role `anon`, a disposable JWT secret, and a login role with membership in `anon` and `authenticated`. Bind to loopback. Serve the repository locally. With Python Playwright and Chromium installed, run `python3 checks/connect-browser.py http://127.0.0.1:3000 http://127.0.0.1:3515 /path/to/disposable-jwt-secret`. This exercises Studio, the real anonymous API, simultaneous booking submissions and Client Space against that database. Use a fresh fixture for repeat runs and discard the database afterwards.
