import { sql } from 'drizzle-orm';

export const likeEsc = t => t.replace(/[\\%_]/g, m => '\\' + m);

export const sortOf = (query, allowed) => {
  const key = String(query?.sort ?? '');
  return Object.hasOwn(allowed, key) ? { key, desc: String(query?.dir ?? '').toLowerCase() === 'desc' } : null;
};
export const orderSql = (s, allowed, fallback) => (s ? [sql`${allowed[s.key]} ${sql.raw(s.desc ? 'desc' : 'asc')} nulls last`, ...fallback] : fallback);
export const textKey = c => sql`nullif(upper(trim(${c}::text)), '') collate "C"`;
export function sortInMemory(rows, s, valueOf) {
  if (!s) return rows;
  const v = r => { const x = valueOf[s.key](r); return x == null || String(x).trim() === '' ? null : x; };
  return rows.map((r, i) => [r, v(r), i]).sort((a, b) => {
    if (a[1] == null || b[1] == null) return (a[1] == null) - (b[1] == null) || a[2] - b[2];
    const c = typeof a[1] === 'number' && typeof b[1] === 'number' ? a[1] - b[1] : String(a[1]).localeCompare(String(b[1]), undefined, { numeric: true, sensitivity: 'base' });
    return (s.desc ? -c : c) || a[2] - b[2];
  }).map(x => x[0]);
}
