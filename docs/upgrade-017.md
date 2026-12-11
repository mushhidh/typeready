# Upgrade TypeReady from the original Unraid image

This applies to the original image tagged `sha-85a0060cdb08400ffee9a4e645dbe76b4e4bbed2` (migrations through `013`). Commit `c034654c98846f480f087b7f7ece4f31472791df` added migrations `014`–`017`. This release requires a database upgrade on those existing installations.

## Back up and apply

1. Record the currently running image or Git commit and the database target. Pause the Unraid updater and stop the app so it cannot write during the backup and upgrade. Leave PostgreSQL running.
2. Back up the actual TypeReady database with `pg_dump -Fc`. With the documented Compose stack, run `docker compose exec -T db pg_dump -U typeready -d typeready -Fc > typeready-before-017.dump`. Keep the dump private and validate it by restoring into a disposable database before proceeding.
3. Confirm which numbered scripts were applied. From the original image, apply the four files below in order. If an intermediate upgrade already applied some, apply only the missing ones. Use `psql -X -v ON_ERROR_STOP=1 --single-transaction` against the verified database and pass each file with its own `-f` option in the same invocation.
   1. `database/014-question-reports.sql`
   2. `database/015-aircraft-general.sql`
   3. `database/016-user-management.sql`
   4. `database/017-question-report-notes.sql`
4. Build and start TypeReady from the updated commit. Confirm an existing administrator can sign in and open **Account → Users** and **Reports**. Confirm **Aircraft general** appears for ATR42/72-600. On a disposable test account, submit a question report with a note and confirm the note appears in the admin report. Check that prior study progress is still visible before resuming the updater.

A fresh PostgreSQL installation applies `schema.sql` followed by all numbered migrations automatically when initialized through Compose. The upgrade test reconstructs the original schema in a separate CI database, seeds an existing administrator, applies the four migrations, and checks that existing data and the new schema both work.

## Rollback

If the migration invocation fails, PostgreSQL rolls back that transaction. Check the error and confirm the original app still works before retrying. If the migration succeeded but the upgraded app needs to be rolled back, keep the updater paused, restore the pre-upgrade dump into a separate database, verify the restore, then point the previous image at that database. Keep the upgraded database intact until you reconcile any writes made since the backup. Resume the updater only after confirming which image and database it should use.
