import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';

const HERE = path.dirname(fileURLToPath(import.meta.url)), BACKEND = path.resolve(HERE, '..');
export const TEST_DB = { host: '127.0.0.1', port: +process.env.TEST_DB_PORT || 54329, user: 'postgres', password: 'test-only-password', database: 'admissions_test' };
const DATA_DIR = process.env.TEST_DB_DIR ? path.resolve(process.env.TEST_DB_DIR) : path.join(BACKEND, '.testdb');

export const testDbUrl = () => `postgres://${TEST_DB.user}:${TEST_DB.password}@${TEST_DB.host}:${TEST_DB.port}/${TEST_DB.database}`;

export function testEnv() {
  return {
    DATABASE_URL: testDbUrl(), DB_PROFILE: 'test', DATABASE_SSL: 'false', DATABASE_SSL_INSECURE: 'false', NODE_ENV: 'test',
    JWT_SECRET: 'test-secret-0123456789abcdefghijklmnopqrstuvwxyzABCDEFGH', DB_POOL_MAX: '10',
  };
}

export function assertLocal(url = process.env.DATABASE_URL) {
  const host = new URL(url).hostname;
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) throw new Error(`Refusing to run tests against ${host}: tests only run on the local test database.`);
}

export async function startTestDb({ fresh = true } = {}) {
  if (fresh) fs.rmSync(DATA_DIR, { recursive: true, force: true });
  const pg = new EmbeddedPostgres({ databaseDir: DATA_DIR, user: TEST_DB.user, password: TEST_DB.password, port: TEST_DB.port, persistent: true, onLog: () => {}, onError: () => {} });
  if (!fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'))) await pg.initialise();
  await pg.start();
  try { await pg.createDatabase(TEST_DB.database); } catch (e) { if (!/already exists/i.test(String(e?.message))) throw e; }

  Object.assign(process.env, testEnv());
  assertLocal();
  const r = spawnSync(process.execPath, ['src/dbSetup.js'], { cwd: BACKEND, env: { ...process.env, ...testEnv() }, encoding: 'utf8' });
  if (r.status !== 0) { await pg.stop(); throw new Error('Creating the test tables failed:\n' + (r.stdout || '') + (r.stderr || '')); }

  return async () => { try { const { pool } = await import('../src/db/index.js'); await pool.end(); } catch {} await pg.stop(); };
}
