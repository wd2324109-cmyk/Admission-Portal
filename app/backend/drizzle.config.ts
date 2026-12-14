import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

if (process.argv.some(a => ['push', 'migrate', 'drop'].includes(a))) throw new Error('This config only reads the live database. Use "pull".');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing. Add it to app/backend/.env first.');

const url = new URL(process.env.DATABASE_URL);
if (process.env.DATABASE_SSL === 'true') url.searchParams.set('sslmode', process.env.DATABASE_SSL_INSECURE === 'true' ? 'no-verify' : 'require');

export default defineConfig({
  schema: './src/schema/*.schema.js',
  out: './drizzle/live',
  dialect: 'postgresql',
  schemaFilter: [process.env.DB_SCHEMA || 'core'],
  tablesFilter: ['enrollment_*'],
  dbCredentials: { url: url.toString() },
});
