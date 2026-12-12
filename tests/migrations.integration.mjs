import assert from 'node:assert/strict';
import { cp, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { checksum, runMigrations } from '../scripts/migrate.mjs';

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
  await cmd('baseline');
  await cmd('baseline');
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

  await writeFile(join(path, first), firstSql + ' -- modified after apply');
  await assert.rejects(cmd('status'), /Applied migration checksum changed/);
  console.log('Verified baseline drift, advisory locking, review gating, rollback, retry, and checksum enforcement.');
} finally {
  await client.end();
  await rm(path, { recursive: true, force: true });
}
