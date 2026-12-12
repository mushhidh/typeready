import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitStatements, transactionalStatements } from '../scripts/migration-sql.mjs';

test('PostgreSQL statement splitting retains quoted separators and nested comments', () => {
  const sql = "/* x /* y; */ z */ CREATE TABLE \"a;b\" (x text); SELECT E'a\\';b', $$;$$, 'a'';b';-- ignored;";
  const statements = splitStatements(sql);
  assert.equal(statements.length, 2);
  assert.match(statements[0].code, /^CREATE TABLE/);
  assert.match(statements[1].code, /^SELECT/);
});

test('unattended migrations are additive and never contain transaction control', () => {
  assert.equal(transactionalStatements('CREATE TABLE a (id int); ALTER TABLE a ADD COLUMN b text;', 'automatic').length, 2);
  assert.throws(() => transactionalStatements('DROP TABLE a;', 'automatic'), /additive policy/);
  assert.throws(() => transactionalStatements('ALTER TABLE a ADD COLUMN b int NOT NULL;', 'automatic'), /additive policy/);
  assert.throws(() => transactionalStatements('ALTER TABLE a ADD COLUMN b int, DROP COLUMN x;', 'automatic'), /additive policy/);
  assert.throws(() => transactionalStatements('CREATE INDEX CONCURRENTLY ix ON a (id);', 'manual'), /nontransactional/);
  assert.throws(() => transactionalStatements('CREATE TABLE a(id int); /* comment */ COMMIT;', 'manual'), /Transaction control/);
  assert.throws(() => transactionalStatements('CREATE TABLE a(id int); \\i help.sql', 'manual'), /psql/);
});
