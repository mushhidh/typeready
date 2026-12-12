import { createHash, randomBytes } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { databaseUrl } from '../config/postgres.ts';
import { verifyLegacySchema } from './migration-baseline.mjs';
import { transactionalStatements } from './migration-sql.mjs';

const directory = fileURLToPath(new URL('../database/', import.meta.url));
const legacyLimit = 17;
const history = 'public.typeready_migrations';
const filename = /^(\d{3})-[a-z0-9-]+\.sql$/;
const lock = [181540310, 342720653];

export function checksum(sql) {
  return createHash('sha256').update(sql.replaceAll('\r\n', '\n')).digest('hex');
}

async function readPlan(path) {
  const legacy = JSON.parse(await readFile(resolve(path, 'baseline-017.json'), 'utf8'));
  const policy = JSON.parse(await readFile(resolve(path, 'migration-policy.json'), 'utf8'));
  const files = (await readdir(path)).filter((name) => name.endsWith('.sql')).sort();
  if (!files.includes('schema.sql')) throw new Error('Missing schema.sql');
  const names = ['schema.sql', ...files.filter((name) => name !== 'schema.sql')];
  let previous = 0;
  const plan = [];
  for (const name of names) {
    const match = filename.exec(name);
    if (!match && name !== 'schema.sql') throw new Error('Invalid SQL migration filename: ' + name);
    const number = match ? Number(match[1]) : 0;
    if (match && (number < 2 || number <= previous)) throw new Error('Duplicate or invalid migration number: ' + name);
    previous = number;
    const sql = (await readFile(resolve(path, name), 'utf8')).replaceAll('\r\n', '\n');
    const digest = checksum(sql);
    const historical = number <= legacyLimit;
    if (historical && legacy[name] !== digest) throw new Error('Shipped migration checksum mismatch: ' + name);
    const review = Object.hasOwn(policy, name) ? policy[name] : undefined;
    if (review && (!['automatic', 'manual', 'nontransactional'].includes(review.mode)
      || !/^[a-f0-9]{64}$/.test(review.checksum) || typeof review.reason !== 'string' || !review.reason.trim())) {
      throw new Error('Invalid migration policy entry: ' + name);
    }
    plan.push({ name, number, sql, digest, historical, review });
  }
  if (plan.filter((item) => item.historical).length !== legacyLimit ||
      Object.keys(legacy).length !== legacyLimit ||
      Object.keys(policy).some((name) => !plan.some((item) => item.name === name && !item.historical))) {
    throw new Error('Historical manifest or migration policy does not match the SQL directory');
  }
  return plan;
}

async function transaction(client, run) {
  await client.query('BEGIN');
  try {
    await run();
    await client.query('COMMIT');
  } catch (error) {
    try { await client.query('ROLLBACK'); }
    catch { throw new Error('Transaction outcome unknown; reconnect and check migration status', { cause: error }); }
    throw new Error('rolled back: ' + error.message, { cause: error });
  }
}

async function readHistory(client, plan) {
  const { rows: [existing] } = await client.query('SELECT to_regclass($1) IS NOT NULL AS present', [history]);
  if (!existing.present) return null;
  const { rows } = await client.query(`SELECT filename, checksum FROM ${history} ORDER BY filename`);
  for (const row of rows) {
    const item = plan.find(({ name }) => name === row.filename);
    if (!item) throw new Error('Applied migration is missing from this image: ' + row.filename);
    if (item.digest !== row.checksum) throw new Error('Applied migration checksum changed: ' + row.filename);
  }
  const applied = new Set(rows.map((row) => row.filename));
  let pendingSeen = false;
  for (const item of plan) {
    if (!applied.has(item.name)) pendingSeen = true;
    else if (pendingSeen) throw new Error('Migration history is out of order: ' + item.name);
  }
  if (plan.some((item) => item.historical && !applied.has(item.name))) {
    throw new Error('Migration history is missing baseline entries');
  }
  return applied;
}

async function record(client, item) {
  await client.query(`INSERT INTO ${history} (filename, checksum) VALUES ($1, $2)`, [item.name, item.digest]);
}

function reviewStatus(item) {
  return item.review?.checksum === item.digest ? item.review.mode : 'review required';
}

export async function runMigrations(client, { command, manual, nextAutomatic, path = directory, log = console.log }) {
  const plan = await readPlan(path);
  const { rows: [{ acquired }] } = await client.query('SELECT pg_try_advisory_lock($1, $2) AS acquired', lock);
  if (!acquired) throw new Error('Another TypeReady migration command holds the database advisory lock');
  try {
    await client.query("SET search_path TO public; SET standard_conforming_strings TO on; SET lock_timeout TO '5s'; SET statement_timeout TO '5min'");
    const applied = await readHistory(client, plan);
    if (command === 'status') {
      if (!applied) log('No migration history. Baseline 017 is required before applying migrations.');
      const status = plan.map((item) => ({ name: item.name,
        state: applied?.has(item.name) ? 'applied' : item.historical ? 'baseline required' : reviewStatus(item),
      }));
      for (const { name, state } of status) log(`${name}\t${state}`);
      return status;
    }
    if (command === 'baseline') {
      if (applied) { log('Baseline 017 already recorded; checksums verified.'); return; }
      await transaction(client, async () => {
        const legacy = plan.filter((item) => item.historical);
        await verifyLegacySchema(client, legacy, 'typeready_reference_' + randomBytes(8).toString('hex'));
        await client.query(`CREATE TABLE ${history} (
          filename text PRIMARY KEY,
          checksum text NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
          applied_at timestamptz NOT NULL DEFAULT now()
        )`);
        for (const item of legacy) await record(client, item);
      });
      log('Verified and recorded baseline through 017.');
      return;
    }
    if (!applied) throw new Error('No migration history. Run status and then baseline before applying migrations.');
    const pending = plan.filter((item) => !applied.has(item.name));
    if (manual && (pending[0]?.name !== manual || reviewStatus(pending[0]) !== 'manual')) {
      throw new Error('Manual migration must be the next pending file with a matching manual review entry');
    }
    if (nextAutomatic && (pending[0]?.name !== nextAutomatic || reviewStatus(pending[0]) !== 'automatic')) {
      throw new Error('CI selection must be the next pending automatic migration');
    }
    const batch = manual || nextAutomatic ? pending.slice(0, 1) : pending;
    const prepared = batch.map((item) => {
      const mode = reviewStatus(item);
      if (mode !== (manual ? 'manual' : 'automatic')) {
        throw new Error(`Migration ${item.name} blocked: ${mode}. Review the deployment plan before continuing.`);
      }
      try { return { item, statements: transactionalStatements(item.sql, mode) }; }
      catch (error) { throw new Error(`${item.name}: ${error.message}`); }
    });
    for (const { item, statements } of prepared) {
      try {
        await transaction(client, async () => {
          for (const statement of statements) await client.query({ text: statement.sql, queryMode: 'extended' });
          await record(client, item);
        });
      } catch (error) {
        throw new Error(`Migration ${item.name} ${error.message}`);
      }
      log('Applied ' + item.name);
    }
    if (!prepared.length) log('No pending migrations.');
  } finally {
    await client.query('SELECT pg_advisory_unlock($1, $2)', lock).catch(() => {});
  }
}

async function main(args) {
  const [command, flag, manual] = args;
  if (!['status', 'baseline', 'apply'].includes(command)
      || !(args.length === 1 || (command === 'apply' && args.length === 3 && flag === '--manual' && filename.test(manual)))) {
    throw new Error('Usage: node scripts/migrate.mjs status | baseline | apply [--manual NNN-name.sql]');
  }
  const client = new pg.Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    await runMigrations(client, { command, manual });
  } finally {
    await client.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
