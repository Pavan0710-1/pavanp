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
