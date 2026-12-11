# TypeReady private beta

The development preview listens on loopback at http://127.0.0.1:3000. Host a pilot beta behind an HTTPS access gate for invited testers. Set `TYPEREADY_BETA_INVITE` to a private value to require an invitation code at registration. This setting limits new registrations. Use the hosting access gate to restrict who can reach TypeReady.

Build the production app with `npm run build` and start it with `npm start`. The production server listens on loopback at port 3000 for a same-host reverse proxy. Set `DATABASE_URL` for the production PostgreSQL connection. Keep the database and its backups outside the public web root.

## Windows VPN preview

The TypeReady Apache directory serves `/typeready` through a loopback-only Next.js instance on port 3001. It allows the current VPN client `10.8.0.70` and host `10.8.0.71`. If VPN addresses change, update the allowlist in both `.htaccess` and `mobile-gateway.php`. The gateway protects the source tree and leaves the shared WAMP configuration alone. Run the VPN preview with this separate build:

```powershell
$env:TYPEREADY_VPN_PREVIEW = '1'
npm run build
npx --no-install next start --hostname 127.0.0.1 --port 3001
```

VPN preview mode uses `.next-mobile` and HTTP cookies scoped to `/typeready`. Keep this mode within the private VPN. Use the HTTPS production configuration for an externally hosted deployment.

## Administrators

Create the administrator’s learner account, then run this from the project directory with Node.js:

```powershell
node scripts/set-admin.mjs administrator@example.com admin
```

Use `learner` in place of `admin` to remove the role. Once an administrator exists, question editing, imports, and publishing require the administrator role. A fresh local development installation permits loopback editing while the administrator role is being set up.

Learners generate a one-time recovery code on their account page. A password reset invalidates that code and all existing logins.

## PostgreSQL backups

On the Windows development host, run:

```powershell
powershell -NoProfile -File .\scripts\backup-database.ps1
```

The script saves a PostgreSQL custom archive under `%LOCALAPPDATA%\TypeReady\Backups` and verifies that PostgreSQL can read the full archive. Use `-BackupDirectory` for a private directory outside the WAMP document root. Archives contain the application data and credential hashes.

Before inviting testers, restore an archive into a separate disposable database and verify its row counts. Use a restore role with permission to create objects in that database:

```powershell
pg_restore --exit-on-error --no-owner --no-privileges --dbname typeready_restore_check "C:\path\typeready.dump"
```

The Windows setup script applies `database/schema.sql` and then the numbered migrations. For an existing installation, apply only the pending scripts in order with `psql -X -v ON_ERROR_STOP=1` after making a backup, then run `npm run db:generate`.

## Study AI

**Live testing is pending.** The VPN preview has no AI key or model configured.
Once configured, test Question Studio with one authorized excerpt and verify
that it creates a staff-review draft. Check Tutor answers for source attribution
and for a clear response when the available material is insufficient.

The Tutor and AI Question Studio are disabled unless the server has
`TYPEREADY_ENABLE_STUDY_AI=1`, `OPENAI_API_KEY`, and `TYPEREADY_AI_MODEL`.
Set these on the server process. The Tutor sends the learner's question and
relevant published explanations to the configured OpenAI model. It does not
send the original PDF. Only enable this for study content authorized for that
processing. Studio sends only the excerpt entered by a staff member. The staff
member must verify its page and provenance before publishing any generated
draft through the existing question editor. Check the cited revision and add
the verified PDF link via the editor.

The systems explorer groups published practice questions by the existing
aircraft taxonomy. Links to verified figures are subject to the same document
access controls as Study Mode.
