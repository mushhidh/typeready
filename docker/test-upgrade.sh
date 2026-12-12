#!/usr/bin/env bash
set -euo pipefail

# Use an isolated database in the disposable CI container.
baseline=85a0060cdb08400ffee9a4e645dbe76b4e4bbed2
upgrade_db=typeready_upgrade
query() {
  docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U typeready -d "$upgrade_db" "$@"
}

docker compose exec -T db createdb -U typeready "$upgrade_db"
release_db=typeready_release_upgrade
cleanup() {
  docker compose exec -T db dropdb -U typeready --if-exists "$release_db"
  docker compose exec -T db dropdb -U typeready --if-exists "$upgrade_db"
}
trap cleanup EXIT

git show "$baseline:database/schema.sql" | query
for migration in $(git ls-tree -r --name-only "$baseline" -- database | grep -E '^database/0[0-9]+-.*\.sql$'); do
  git show "$baseline:$migration" | query
done

query -c "INSERT INTO learners (email, display_name, is_admin) VALUES ('upgrade@example.test', 'Existing admin', true)"
test "$(query -Atc "SELECT to_regclass('public.question_reports') IS NULL")" = t

for migration in database/014-*.sql database/015-*.sql database/016-*.sql database/017-*.sql; do
  query < "$migration"
done

test "$(query -Atc "SELECT display_name FROM learners WHERE email = 'upgrade@example.test' AND is_admin AND NOT is_suspended")" = 'Existing admin'
test "$(query -Atc "SELECT count(*) FROM subjects s JOIN aircraft_types a ON a.id = s.aircraft_id WHERE a.code='ATR72-600' AND lower(s.name)='aircraft general'")" = 1
test "$(query -Atc "SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='question_reports' AND column_name='note' AND is_nullable='NO'")" = 1

network="$(docker inspect "$(docker compose ps -q app)" --format '{{range $key, $_ := .NetworkSettings.Networks}}{{$key}}{{end}}')"
docker run --rm --network "$network" -e "DATABASE_URL=${DATABASE_URL%/*}/$upgrade_db" \
  -v "$PWD:/src:ro" -w /src node:26-bookworm-slim npm run test:db

docker compose exec -T db createdb -U typeready --template="$upgrade_db" "$release_db"
export TARGET_DATABASE_URL="${DATABASE_URL%/*}/$release_db"
docker compose run --rm --no-deps -e "DATABASE_URL=$TARGET_DATABASE_URL" app node scripts/migrate.mjs baseline
docker compose run --rm --no-deps -e "DATABASE_URL=$TARGET_DATABASE_URL" -v "$PWD/tests:/app/tests:ro" app node tests/run-reviewed-migrations.mjs
docker compose run --rm --no-deps -e "DATABASE_URL=$TARGET_DATABASE_URL" app node scripts/migrate.mjs apply
docker run --rm --network "$network" -e "DATABASE_URL=$TARGET_DATABASE_URL" -v "$PWD:/src:ro" -w /src node:26-bookworm-slim npm run test:db
test "$(docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U typeready -d "$release_db" -Atc "SELECT display_name FROM learners WHERE email = 'upgrade@example.test' AND is_admin AND NOT is_suspended")" = 'Existing admin'

# The fixture uses the upgraded 017 database and tests the first future migration.
docker run --rm --network "$network" -e "DATABASE_URL=${DATABASE_URL%/*}/$upgrade_db" \
  -v "$PWD:/src:ro" -w /src node:26-bookworm-slim node tests/migrations.integration.mjs
