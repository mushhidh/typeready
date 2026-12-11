import { PrismaPg } from '@prisma/adapter-pg';
import { databaseUrl } from '../config/postgres';
import { PrismaClient } from '../generated/prisma/client';

const shared = globalThis as typeof globalThis & { typereadyDb?: PrismaClient };

export function database() {
  shared.typereadyDb ??= new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl(), connectionTimeoutMillis: 5000 }),
  });
  return shared.typereadyDb;
}
