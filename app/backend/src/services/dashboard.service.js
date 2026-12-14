import { and, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { classesOf, scope, seatScope } from '../common/access.js';
import { studentTable, norm } from '../common/studentStore.js';
import { seatTable, groupSql } from '../common/seats.js';
import { GROUP_SQL } from '../workflow/statuses.js';
import { buildCells } from '../workflow/allocation.js';

const counts = (cls, T) => sql.join(Object.keys(GROUP_SQL).map(k => sql`count(*) filter (where ${groupSql(cls, T, k)})::int as ${sql.raw(k)}`), sql`, `);

export const dashboardService = {
  async summary({ user }) {
    const classes = await classesOf(user), byClass = [], dist = new Map(), comm = new Map(), vacancy = { seats: 0, joined: 0, reserved: 0, pending: 0, held: 0, open: 0 };
    const add = (m, key, r) => { const x = m.get(key) ?? m.set(key, { key, total: 0 }).get(key); x.total += r.total; for (const g of Object.keys(GROUP_SQL)) x[g] = (x[g] || 0) + r[g]; };
    for (const cls of classes) {
      const T = studentTable(cls), V = seatTable(cls), w = scope(user, cls), grp = col => db.execute(sql`select ${col} as key, count(*)::int as total, ${counts(cls, T)} from ${T} ${w ? sql`where ${w}` : sql``} group by 1`);
      const districtCol = sql`upper(trim(coalesce(nullif(trim(${T.newDistcName}), ''), ${T.district})))`;
      const [all, d, c, seats, holders] = await Promise.all([grp(sql`${cls}::int`), grp(districtCol), grp(T.community),
        db.select().from(V).where(seatScope(user, V)),
        db.select().from(T).where(and(sql`${T.selectStatus} in ('1A','1B','2A','7A')`, w))]);
      if (all.rows[0]) byClass.push({ ...all.rows[0], key: cls });
      d.rows.forEach(r => add(dist, r.key ?? '-', r)); c.rows.forEach(r => add(comm, r.key ?? '-', r));
      for (const cell of buildCells(holders.map(r => norm(r, cls)), seats, cls)) {
        vacancy.seats += cell.seats; vacancy.joined += cell.joined; vacancy.reserved += cell.reserved; vacancy.pending += cell.pending; vacancy.held += cell.held; vacancy.open += cell.open;
      }
    }
    return { byClass, byDistrict: [...dist.values()], byCommunity: [...comm.values()], vacancy };
  },
};
