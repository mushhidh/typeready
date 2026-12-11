#!/usr/bin/env bash
set -euo pipefail

origin=http://127.0.0.1:3010
ready() {
  curl --fail --silent --show-error --retry 20 --retry-delay 1 \
    --retry-connrefused "$origin/study/readiness" >/dev/null
}
ready
page="$(curl -fsS "$origin/study/readiness")"
grep -q 'rel="manifest"' <<<"$page"
grep -q 'rel="apple-touch-icon"' <<<"$page"
curl -fsS "$origin/manifest.webmanifest" | node --input-type=module -e '
  import assert from "node:assert/strict";
  const manifest = await new Response(process.stdin).json();
  assert.equal(manifest.id, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.icons.length, 3);
'
for icon in icon-192 icon-512 icon-maskable apple-touch-icon favicon unraid; do
  curl -fsSI "$origin/pwa/$icon.png" | grep -qi 'content-type: image/png'
done
curl -fsSI "$origin/sw.js" | grep -qi 'cache-control:.*no-cache'
curl -fsS "$origin/pwa/offline.html" | grep -q 'You are offline'

query() {
  docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U typeready -d typeready -Atc "$1"
}
query "INSERT INTO learners (email, display_name) VALUES ('container-recreate@example.test', 'Container smoke')" >/dev/null
docker compose up -d --wait --force-recreate
ready
test "$(query "SELECT display_name FROM learners WHERE email = 'container-recreate@example.test'")" = 'Container smoke'
query "DELETE FROM learners WHERE email = 'container-recreate@example.test'" >/dev/null
