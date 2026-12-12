#!/bin/sh
set -eu

# Preserve the legacy fresh-install path through 017. Future SQL is run by the Node runner.
for migration in /opt/typeready/sql/schema.sql /opt/typeready/sql/00[2-9]-*.sql /opt/typeready/sql/01[0-7]-*.sql; do
  psql -X --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --file "$migration"
done
