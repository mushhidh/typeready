#!/bin/sh
set -eu

for migration in /opt/typeready/sql/schema.sql /opt/typeready/sql/0*.sql; do
  psql -X --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --file "$migration"
done
