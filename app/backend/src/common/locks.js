import { sql } from 'drizzle-orm';
const NS = 7301;

export const lockDistrict = (tx, cls, district) =>
  tx.execute(sql`select pg_advisory_xact_lock(${NS + 1}::int, hashtext(${`${+cls}|${String(district ?? '').trim().toUpperCase()}`}))`);

export const lockClass = (tx, cls, { exclusive = false } = {}) =>
  tx.execute(exclusive ? sql`select pg_advisory_xact_lock(${NS}::int, ${+cls}::int)` : sql`select pg_advisory_xact_lock_shared(${NS}::int, ${+cls}::int)`);
