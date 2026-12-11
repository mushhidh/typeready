import pg from 'pg';
import { databaseUrl } from '../config/postgres.ts';

const [email, role] = process.argv.slice(2);
if (!email || !['admin', 'learner'].includes(role)) {
  throw new Error('Usage: node scripts/set-admin.mjs <registered-email> <admin|learner>');
}
const client = new pg.Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 5000 });
await client.connect();
try {
  const normalized = email.trim().toLowerCase();
  const result = await client.query(
    'UPDATE learners SET is_admin = $2 WHERE email = $1 AND password_hash IS NOT NULL',
    [normalized, role === 'admin'],
  );
  if (!result.rowCount) throw new Error('No registered learner found with that email.');
  console.log(`Role set to ${role}.`);
} finally {
  await client.end();
}
