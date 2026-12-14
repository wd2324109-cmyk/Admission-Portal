import { writeSheet } from '../common/excel.js';
import { dobText } from '../common/dates.js';
import { and, asc } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { db } from '../db/index.js';
import { requireClass, scope, seatScope } from '../common/access.js';
import { studentTable, parseClass } from '../common/studentStore.js';
import { seatTable } from '../common/seats.js';

const day = () => new Date().toISOString().slice(0, 10);

const asSheet = (T, rows) => { const cols = getTableConfig(T).columns.filter(c => c.name !== 'id'); const keys = cols.map(c => Object.keys(T).find(k => T[k] === c)); return rows.map(r => Object.fromEntries(cols.map((c, i) => [c.name, keys[i] === 'dob' ? dobText(r.dob) : r[keys[i]]]))); };

export const exportService = {
  async master({ user, query }) {
    const cls = await requireClass(user, parseClass(query.class)), T = studentTable(cls);
    const rows = await db.select().from(T).where(and(scope(user, cls))).orderBy(asc(T.id));
    return { buffer: await writeSheet(asSheet(T, rows), 'Students'), filename: `Students_master_${cls}th_${day()}.xlsx` };
  },
  async vacancies({ user, query }) {
    const cls = await requireClass(user, parseClass(query.class)), V = seatTable(cls);
    const rows = await db.select().from(V).where(seatScope(user, V)).orderBy(asc(V.id));
    return { buffer: await writeSheet(asSheet(V, rows), 'Vacancies'), filename: `Vacancies_${cls}th_${day()}.xlsx` };
  },
};
