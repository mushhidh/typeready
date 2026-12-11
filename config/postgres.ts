import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  // The Windows setup script writes this local credential file.
  const config = readFileSync(resolve('config/database.local.php'), 'utf8');
  const settings = config.match(/'host'=>'(127\.0\.0\.1)','port'=>([0-9]+),'database'=>'([a-z_]+)','user'=>'([a-z_]+)','password'=>'([a-f0-9]{64})'/);
  if (!settings) throw new Error('Set DATABASE_URL or run the TypeReady database setup.');

  const [, host, port, database, user, password] = settings;
  return `postgresql://${user}:${password}@${host}:${port}/${database}`;
}
