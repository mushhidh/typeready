import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { runMigrations } from '../scripts/migrate.mjs';

export async function applyReviewedMigrationsInCi(client, options = {}) {
  const run = (command, selection = {}) => runMigrations(client, { ...options, command, ...selection });
  const pending = (await run('status')).filter(({ state }) => state !== 'applied');
  for (const { name, state } of pending) {
    if (state === 'nontransactional') {
      throw new Error(`CI blocked migration ${name}: nontransactional SQL needs a separate reviewed deployment procedure.`);
    }
    if (state !== 'automatic' && state !== 'manual') {
      throw new Error(`CI cannot apply migration ${name}: ${state}.`);
    }
  }

  const firstManual = pending.find(({ state }) => state === 'manual');
  if (firstManual) {
    await assert.rejects(run('apply'), (error) =>
      error.message.includes(`Migration ${firstManual.name} blocked: manual.`));
    console.log('Verified unattended apply blocks ' + firstManual.name);
  }
  for (const { name, state } of pending) {
    if (state === 'manual') await run('apply', { manual: name });
    else await run('apply', { nextAutomatic: name });
  }
}

async function main() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    await applyReviewedMigrationsInCi(client);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
