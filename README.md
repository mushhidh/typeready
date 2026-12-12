# TypeReady

TypeReady is a Next.js aircraft study and exam app backed by PostgreSQL. Its browser install uses a web app manifest, standalone mode, and a service worker. The web server, authentication, learner history, question bank, and manuals remain part of the app.

## Install on Unraid

| Field | Value |
| --- | --- |
| Image / Repository | `ghcr.io/mushhidh/typeready:stable` |
| Network | Bridge |
| Web port | Host `3010` by default → container `3000/tcp` |
| PostgreSQL data, when hosted on Unraid | `/mnt/user/appdata/typeready/postgres` |
| Unraid template | [unraid/typeready.xml](unraid/typeready.xml) |
| Unraid icon source | [unraid/typeready.png](unraid/typeready.png) |
| Icon field | `https://typeready.home.arpa/pwa/unraid.png` |
| WebUI field | `https://typeready.home.arpa/` |

1. Get a GitHub classic personal access token with `read:packages` from an account that has package access. In the Unraid terminal, run `docker login ghcr.io -u YOUR_GITHUB_LOGIN` and paste it at the password prompt. Keep the registry login private. Reauthenticate if Unraid loses the login or GitHub rejects an expired token.
2. Provision PostgreSQL as described below. The database must be reachable from the app container.
3. Copy `unraid/typeready.xml` to `/boot/config/plugins/dockerMan/templates-user/my-TypeReady.xml` on Unraid.
4. Open **Docker → Add Container** and choose the TypeReady user template. Set **PostgreSQL URL** and confirm Bridge and host port 3010. Change the host port if it is occupied and use that port in the reverse proxy.
5. Select **Apply**. Check the logs and open the HTTPS WebUI. The Icon URL serves a direct PNG from TypeReady once the app, LAN DNS, and TLS are working. If Unraid needs the icon before first start, serve only `unraid/typeready.png` from an existing LAN web server and update **Icon** to that direct URL. Keep the repository and container package private.

### Database and configuration

The app container stores no durable files. PostgreSQL stores accounts, progress, reports supported by the installed version, uploaded question images, and technical PDFs. Use your own existing PostgreSQL server or run the database service from [compose.yaml](compose.yaml). An existing database stays on its current server unless you intentionally restore a backup elsewhere.

- `DATABASE_URL` is required. Example format: `postgresql://typeready:URL_ENCODED_PASSWORD@db:5432/typeready`. For the Unraid template, use an address reachable from the app container. The hostname `db` resolves when both services share the Compose network. Use the database provider's TLS settings for a remote database.
- `TYPEREADY_BETA_INVITE` optionally gates new registrations.
- `TYPEREADY_ENABLE_STUDY_AI=1`, `OPENAI_API_KEY`, and `TYPEREADY_AI_MODEL` enable the existing optional study AI. Keep the key in the server environment.
- `TYPEREADY_HOST_PORT`, `TYPEREADY_BIND_IP` and `TYPEREADY_DATA_DIR` configure the Compose example. Compose publishes on loopback by default. If a separate LAN proxy needs access, bind the Unraid LAN IP and restrict access to the proxy or trusted LAN.
- `POSTGRES_PASSWORD` is required by the included database service. For this service, use the same password in `DATABASE_URL`, URL-encoded as needed. Keep production environment files outside the clone, under a permission-restricted directory such as `/mnt/user/appdata/typeready`.

The Compose PostgreSQL container initializes an empty data directory through migration 017. Use the [PostgreSQL migration runner](docs/postgresql-migrations.md) to verify and record the baseline and apply later migrations. On an existing database, back up first and apply only pending migrations in order with `psql -X -v ON_ERROR_STOP=1`. If restoring a complete database dump into an empty database, restore the schema and data from the dump before applying only migrations absent from that backup. Deploy a PostgreSQL version compatible with the source database and dump tools. Check [PRIVATE-BETA.md](PRIVATE-BETA.md) for administrator setup and question bank import. From the container, promote an already registered learner with `docker exec TypeReady node scripts/set-admin.mjs learner@example.test admin`.

If you use the Compose database with the manual Unraid app template, attach the app to the same user-defined bridge network as the database, or use an existing LAN database with access limited to the app host. The default Compose stack keeps PostgreSQL off published host ports.

## LAN HTTPS and phone installation

Keep this service on your LAN. Add a local DNS record for `typeready.home.arpa` pointing to a LAN reverse proxy, and reserve that address in DHCP. Do not add a public DNS record, tunnel, or router port forward. Point the reverse proxy to Unraid port 3010. For example, on a Caddy installation on the same host:

```caddyfile
typeready.home.arpa {
    tls internal
    reverse_proxy 127.0.0.1:3010
}
```

If the proxy runs in its own container or another host, substitute the reachable Unraid LAN IP and published port. Have the proxy forward the original Host and HTTPS scheme. Install the local CA root on each device and enable full trust on iOS under **Settings → General → About → Certificate Trust Settings** when using a private CA. Trust the same CA where Unraid or its browser fetches the icon. Visit the HTTPS URL and verify there are no certificate errors before installing. A plain LAN IP over HTTP cannot activate the service worker.

- **iPhone** Open the HTTPS URL in Safari, then choose **Share → Add to Home Screen**.
- **Android** Open it in Chrome, then choose **Install app** or **Add to Home screen** from the browser menu.
- **Offline** The installed app shows a reconnect screen after it has loaded successfully online once. Previously downloaded question-pack HTML and the standalone cockpit tour still work from your device's downloads. Downloaded packs track local answers where the file viewer permits storage. Accounts, synced history, live study sessions, exams, and manuals require the server. The service worker stores only the public offline shell and its public icon. It leaves downloaded files and browser storage alone.
- **App updates** Reopen the app after deployment. When it shows that an update is ready, save any current work, then choose **Reload to update**. Closing all TypeReady tabs and windows also lets a waiting worker activate.

## Deploy, back up, or roll back

For an installation based on the original Unraid image, follow the [migration 014-017 upgrade runbook](docs/upgrade-017.md).

GitHub Actions runs the source tests, builds the image, and smoke-tests the running container with a disposable database. A successful default-branch push to the private repo publishes `stable` and `sha-<full-commit-sha>` tags. After pushing, wait for **Actions → Test and publish TypeReady** to succeed and verify the package is private. In Unraid, open **Docker → Check for Updates** and apply the TypeReady update manually. Reopen the WebUI and confirm the installed app offers the new release.

Before any database migration, back up PostgreSQL and record the currently deployed image tag. For the Compose example, run:

```sh
docker compose exec -T db pg_dump -U typeready -d typeready -Fc > typeready-before-upgrade.dump
```

Store the dump and private deployment settings separately from the Git repository. Test restores into a disposable database with `pg_restore --exit-on-error --no-owner`. To roll back, change Unraid's **Repository** field to the previous `ghcr.io/mushhidh/typeready:sha-<full-commit-sha>` and apply. If a newer schema is incompatible, restore the matching backup to a separate database, validate it, then repoint `DATABASE_URL`. A backup restore omits writes made after the backup.

### Local Docker build fallback

With authenticated Git access and Docker installed, clone and build:

```sh
git clone https://github.com/mushhidh/typeready.git
cd typeready
docker build --build-arg TYPEREADY_RELEASE="$(git rev-parse HEAD)" -t typeready:local .
TYPEREADY_IMAGE=typeready:local docker compose --env-file /mnt/user/appdata/typeready/compose.env up -d
```

Set `POSTGRES_PASSWORD` and `DATABASE_URL` in that private env file before running Compose. On Unraid's manual template, the locally built tag can also be used as **Repository** if the image was built on the Unraid host.

### Troubleshooting

- **Pull denied** Check GitHub package access and renew the classic `read:packages` registry login.
- **Database unreachable or missing tables** Check the container-to-database network, URL encoding, TLS mode and database initialization. `docker logs TypeReady` or `docker compose logs app db` shows startup errors.
- **Install menu or offline screen missing** Check certificate trust, LAN DNS and `/manifest.webmanifest`. In browser developer tools, confirm `/sw.js` controls the origin. Open the app online once before testing offline. `/pwa/unraid.png` should return a PNG over HTTPS.
- **No container update** Check the GitHub Actions run and GHCR tag first, then re-run Unraid's update check. If pinned to a commit tag, change the pin or switch back to `stable`.
