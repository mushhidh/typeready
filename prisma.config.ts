import { defineConfig } from 'prisma/config';
import { databaseUrl } from './config/postgres';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url: databaseUrl() },
});
