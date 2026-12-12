# PostgreSQL migration runner and Unraid adoption

Production at `c034654` already has the schema through `017`. Baseline it once before enabling database-aware updates. Do not replay `schema.sql` or `002`–`017` against the existing database. Baseline compares the required tables, columns, constraints, indexes, sequences, triggers and functions against the checksum-pinned scripts in an isolated reference schema. It also checks migration 015: if ATR72-600 exists, one of its subjects must have a name that trims and lowercases to Aircraft general. It records checksums only after both checks pass. It does not rewrite application rows. If it reports drift, investigate against a restored copy before proceeding.

Use a direct PostgreSQL connection (or a session-mode pooler) with a role that can create schemas and own or alter the TypeReady tables in `public`. A transaction-mode pooler cannot preserve the session advisory lock. Keep database URLs and backups out of Git. The runner uses an advisory lock shared by all three commands, applies each numbered file and its history row in one transaction, and checks applied SHA-256 checksums on every run. CRLF line endings are normalized to LF before hashing.

## Adopt the runner on Unraid

From the TypeReady clone, obtain the exact commit with a successful **push** run of the container workflow on `main`. Set the shell values below to the tested SHA and the existing private Compose env file. The production example assumes the documented Compose services `app` and `db`.

```sh
revision='<full CI-passed main SHA>'
envfile=/mnt/user/appdata/typeready/compose.env
test -z "$(git status --porcelain)" || exit 1
git fetch origin main
git switch --detach "$revision"
test "$(git rev-parse HEAD)" = "$revision" || exit 1
export TYPEREADY_IMAGE="typeready:sha-$revision"
docker build --build-arg TYPEREADY_RELEASE="$revision" -t "$TYPEREADY_IMAGE" .

docker compose --env-file "$envfile" run --rm --no-deps app node scripts/migrate.mjs status
docker compose --env-file "$envfile" run --rm --no-deps app node scripts/migrate.mjs baseline
docker compose --env-file "$envfile" run --rm --no-deps app node scripts/migrate.mjs status
```

Rehearse those commands on a restored copy first and verify a fresh backup before baselining production. If the production app uses the Unraid XML instead of Compose, run the same image as a temporary container on the app's database network, with a permission-restricted env file containing `DATABASE_URL`:

```sh
docker run --rm --network '<database network>' \
  --env-file /mnt/user/appdata/typeready/migrate.env \
  "$TYPEREADY_IMAGE" node scripts/migrate.mjs status
```

Use the same command with `baseline` or `apply` in place of `status`. For an existing Unraid template, update the app's **Repository** to the exact locally built tag only after migration succeeds. Leave the database container running.

For a fresh installation with Compose, start `db` first. Its initializer installs the historical schema through `017`. Run `baseline`, then `apply`, from the new image before starting `app`. Database initialization does not automatically run newer numbered SQL.

## Review policy for new scripts

Add the next numbered SQL file under `database/`. Keep previously applied SQL intact. For an unattended candidate, commit a matching entry to `database/migration-policy.json` with `mode: "automatic"`, `checksum`, and a `reason` explaining why the previous app can continue to run during and after the change. Compute the checksum from the clone:

```sh
node --input-type=module -e 'import {readFileSync} from "node:fs"; import {checksum} from "./scripts/migrate.mjs"; console.log(checksum(readFileSync(process.argv[1],"utf8")))' database/018-example.sql
```

Treat this checksum-bound entry as an approval by the migration reviewer. The updater consumes the reviewed, CI-passed commit as-is and should never fix or insert an approval entry on Unraid. Automatic SQL is limited to reviewed table creation, non-unique index creation without `CONCURRENTLY`, and simple nullable column additions. Review lock time, size and runtime on a realistic copy even for additive SQL. Keep transaction wrappers and psql commands out of new scripts.

Mark destructive or breaking transactional scripts `"manual"` and handle them in a scheduled maintenance window after reviewing rollback. The runner accepts `apply --manual NNN-name.sql` only for the next pending file with a matching manual review entry. Mark nontransactional SQL `"nontransactional"`. It is blocked by the runner and needs a separate, explicitly reviewed deployment procedure. CI reports the filename and fails its migration check when a nontransactional migration is pending. It does not run or skip past that file. For reviewed transactional manual migrations, CI verifies unattended apply rejects the release, then applies automatic and explicitly selected manual migrations in order on a disposable database. Prefer rewriting nontransactional changes as transactional migrations where feasible. An unreviewed file or a changed applied checksum blocks the deployment.

## Updater sequence for compatible database changes

1. Fetch `main`, verify the exact push run succeeded for its full SHA, and build that SHA with the immutable local tag shown above. Keep the previous image tag and deployed revision available. If the candidate moves before deployment, repeat verification for the new SHA rather than silently substituting it.
2. Check migration status with the candidate image. Restore a recent production dump into a separate PostgreSQL instance or database, use credentials and a network that cannot reach production from the rehearsal app, and run `status` and `apply` there. Run `apply` again and confirm no pending migrations. Start the same candidate image against the migrated copy and verify the dashboard and PWA.
3. Take a fresh production backup immediately before applying migrations. With the documented Compose stack:

   ```sh
   umask 077
   backup="/mnt/user/appdata/typeready/pre-${revision}.dump"
   docker compose --env-file "$envfile" exec -T db pg_dump -U typeready -d typeready -Fc > "$backup"
   test -s "$backup"
   docker compose --env-file "$envfile" exec -T db pg_restore --list < "$backup"
   ```

   Require successful exit codes and restore this fresh dump into a disposable database to verify it is usable. Stop the deployment if any check fails. Use the equivalent backup and restore commands for an external database.
4. Run the candidate migrator against production. Require successful exit codes from both commands:

   ```sh
   docker compose --env-file "$envfile" run --rm --no-deps app node scripts/migrate.mjs apply
   docker compose --env-file "$envfile" run --rm --no-deps app node scripts/migrate.mjs status
   ```

5. Recreate only the app and leave PostgreSQL and its volume untouched:

   ```sh
   docker compose --env-file "$envfile" up -d --no-deps --force-recreate app
   curl -fsS https://typeready.home.arpa/study/readiness >/dev/null
   curl -fsS https://typeready.home.arpa/manifest.webmanifest >/dev/null
   curl -fsS https://typeready.home.arpa/sw.js >/dev/null
   ```

   Use the trusted production hostname and CA. Check app logs and confirm the dashboard, a signed-in learner flow, manifest and service worker are healthy. Verify the container image and PWA release match the candidate SHA. Only then write the updater's deployed revision. Do not treat a successful build or a successful migration as an app health check.

## Recover from a failed deployment

- **Migration failed:** The failed file and its history entry roll back together. Earlier successful files remain applied. Leave the deployed revision unchanged, inspect the failure and `status`, keep serving the previous compatible app, and retry the corrected, reviewed build. Preserve successful files and their checksums. If the connection dropped during commit, check history before retrying to resolve the transaction outcome.
- **App startup or health check failed:** Keep the deployed revision unchanged and recreate the app with the recorded previous tag. Reviewed automatic migrations must permit the previous app to run against the new schema. Do not automatically run down migrations or restore over production.
- **Database restore needed:** Pause the updater and writes. Restore the verified backup into a separate database, validate it with the previous app, reconcile writes made after the backup, then deliberately switch traffic or the database URL. Keep the original database until recovery is verified.

This PR provides the commands and release contract for the existing updater. Its configuration on the live Unraid server is separate.
