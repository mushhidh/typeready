import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { checksum, runMigrations } from '../scripts/migrate.mjs';
import { applyReviewedMigrationsInCi } from './run-reviewed-migrations.mjs';

const path = await mkdtemp(join(tmpdir(), 'typeready-migrations-'));
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
const cmd = (command, manual) => runMigrations(client, { command, manual, path });
const get = async (sql) => (await client.query(sql)).rows[0];
const tracked = async (name) => (await client.query(
  'SELECT 1 FROM public.typeready_migrations WHERE filename = $1', [name])).rowCount;
const exists = async (name) => (await client.query('SELECT to_regclass($1) IS NOT NULL AS present', ['public.' + name])).rows[0].present;
const first = '018-runner-fixture.sql';
const second = '019-runner-retry.sql';
const firstSql = 'CREATE TABLE runner_first (id int);';
const goodSql = 'CREATE TABLE runner_second (id int); ALTER TABLE runner_second ADD COLUMN body text;';
const brokenSql = 'CREATE TABLE runner_second (id int); ALTER TABLE runner_missing ADD COLUMN body text;';

async function reviewed(one, two) {
  await writeFile(join(path, 'migration-policy.json'), JSON.stringify({
    [first]: { mode: 'automatic', checksum: checksum(one), reason: 'Isolated test fixture' },
    [second]: { mode: 'automatic', checksum: checksum(two), reason: 'Isolated test fixture' },
  }));
}

try {
  await cp(new URL('../database/', import.meta.url), path, { recursive: true });
  // Only test the 017 reference plus our own disposable fixture migrations.
  for (const name of await readdir(path)) {
    const match = /^(\d{3})-.*\.sql$/.exec(name);
    if (match && Number(match[1]) > 17) await rm(join(path, name));
  }
  await writeFile(join(path, 'migration-policy.json'), '{}');

  await client.connect();
  const lockHolder = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await lockHolder.connect();
  try {
    await lockHolder.query('SELECT pg_advisory_lock(181540310, 342720653)');
    await assert.rejects(cmd('baseline'), /advisory lock/);
  } finally {
    await lockHolder.end();
  }

  await client.query('ALTER TABLE learners RENAME COLUMN is_suspended TO runner_hidden_column');
  await assert.rejects(cmd('baseline'), /column learners.is_suspended/);
  assert.equal(await exists('typeready_migrations'), false);
  await client.query('ALTER TABLE learners RENAME COLUMN runner_hidden_column TO is_suspended');
  const aircraftSubject = await get(`
    SELECT s.id FROM subjects s JOIN aircraft_types a ON a.id = s.aircraft_id
    WHERE a.code = 'ATR72-600' AND lower(trim(s.name)) = 'aircraft general'
  `);
  await client.query("UPDATE subjects SET name = 'Runner missing 015 fixture' WHERE id = $1", [aircraftSubject.id]);
  await assert.rejects(cmd('baseline'), /Migration 015 data missing: ATR72-600 has no Aircraft general subject/);
  assert.equal(await exists('typeready_migrations'), false);
  const subjectName = async () => (await client.query('SELECT name FROM subjects WHERE id = $1', [aircraftSubject.id])).rows[0].name;
  assert.equal(await subjectName(), 'Runner missing 015 fixture');
  await client.query("UPDATE subjects SET name = '  AIRCRAFT GENERAL  ' WHERE id = $1", [aircraftSubject.id]);
  await cmd('baseline');
  await cmd('baseline');
  assert.equal(await subjectName(), '  AIRCRAFT GENERAL  ');
  assert.equal((await get('SELECT count(*)::int AS count FROM typeready_migrations')).count, 17);
  assert.equal((await get("SELECT is_admin FROM learners WHERE email = 'upgrade@example.test'")).is_admin, true);

  await writeFile(join(path, first), firstSql);
  await writeFile(join(path, second), brokenSql);
  await assert.rejects(cmd('apply'), /review required/);
  assert.equal(await exists('runner_first'), false);
  await reviewed(firstSql, brokenSql);
  await assert.rejects(cmd('apply'), /019-runner-retry.sql rolled back/);
  assert.equal(await tracked(first), 1);
  assert.equal(await tracked(second), 0);
  assert.equal(await exists('runner_second'), false);

  await writeFile(join(path, second), goodSql);
  await reviewed(firstSql, goodSql);
  await cmd('apply');
  await cmd('apply');
  assert.equal(await tracked(second), 1);
  assert.equal(await exists('runner_second'), true);

  const fixtures = [
    ['020-create-manual-fixture.sql', 'automatic', 'CREATE TABLE runner_manual (id int);'],
    ['021-manual-not-null.sql', 'manual', 'ALTER TABLE runner_manual ALTER COLUMN id SET NOT NULL;'],
    ['022-after-manual.sql', 'automatic', 'ALTER TABLE runner_manual ADD COLUMN body text;'],
  ];
  const policy = JSON.parse(await readFile(join(path, 'migration-policy.json'), 'utf8'));
  async function reviewFixture([name, mode, sql]) {
    await writeFile(join(path, name), sql);
    policy[name] = { mode, checksum: checksum(sql), reason: 'Isolated test fixture' };
    await writeFile(join(path, 'migration-policy.json'), JSON.stringify(policy));
  }
  for (const fixture of fixtures) await reviewFixture(fixture);
  await assert.rejects(cmd('apply', fixtures[1][0]), /must be the next pending file/);
  await assert.rejects(cmd('apply'), /021-manual-not-null.sql blocked: manual/);
  assert.equal(await exists('runner_manual'), false);
  await applyReviewedMigrationsInCi(client, { path });
  for (const [name] of fixtures) assert.equal(await tracked(name), 1);
  assert.equal((await get("SELECT is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'runner_manual' AND column_name = 'id'")).is_nullable, 'NO');
  await cmd('apply');

  const unsupported = '023-index-concurrently.sql';
  await reviewFixture([unsupported, 'nontransactional', 'CREATE INDEX CONCURRENTLY runner_manual_idx ON runner_manual (id);']);
  await assert.rejects(cmd('apply'), /023-index-concurrently.sql blocked: nontransactional/);
  await assert.rejects(cmd('apply', unsupported), /matching manual review entry/);
  await assert.rejects(applyReviewedMigrationsInCi(client, { path }), /CI blocked migration 023-index-concurrently.sql: nontransactional/);
  assert.equal(await tracked(unsupported), 0);
  assert.equal(await exists('runner_manual_idx'), false);

  await writeFile(join(path, first), firstSql + ' -- modified after apply');
  await assert.rejects(cmd('status'), /Applied migration checksum changed/);
  console.log('Verified baseline schema and seed data, advisory locking, reviewed manual ordering, nontransactional blocking, rollback, retry, and checksums.');
} finally {
  await client.end();
  await rm(path, { recursive: true, force: true });
}
