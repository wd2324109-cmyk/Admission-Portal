import { and, eq, inArray, sql } from 'drizzle-orm';
import { access } from '../schema/index.js';
import { db } from '../db/index.js';
import { HttpError } from './http.js';
import { CLASSES, studentTable } from './studentStore.js';
import { availableSql, isAvailable, liveSeatSql } from './available.js';

export const ACTIVE = 'ACTIVE';
export const districtsOf = user => String(user.role === 'REGION' ? user.region ?? '' : user.district ?? '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);

export async function classesOf(user) {
  if (user.role === 'SUPER_ADMIN') return CLASSES;
  const rows = await db.select({ c: access.classLevel }).from(access).where(and(eq(access.user, user.username), eq(access.tag, ACTIVE)));
  return CLASSES.filter(c => rows.some(r => String(r.c).trim() === String(c)));
}
export async function requireClass(user, cls) {
  if (!(await classesOf(user)).includes(+cls)) throw new HttpError(`You do not have access to Class ${cls}`, 403);
  return +cls;
}

export function scope(user, cls) {
  const T = studentTable(cls), visible = and(availableSql(T), sql`coalesce(trim(${T.selectStatus}), '') <> ''`);
  if (user.role === 'DISTRICT' || user.role === 'REGION') {
    const d = districtsOf(user);
    if (!d.length) return sql`false`;
    return and(visible, inArray(sql`upper(trim(coalesce(nullif(trim(${T.newDistcName}), ''), ${T.district})))`, d));
  }
  return visible;
}

const isListed = st => String(st.selectStatus ?? '').trim() !== '';
const districtOf = st => String(String(st.newDistcName ?? '').trim() || st.district || '').trim().toUpperCase();
export const inScope = (user, st) => isAvailable(st) && isListed(st)
  && (['SUPER_ADMIN', 'STATE'].includes(user.role) || (['DISTRICT', 'REGION'].includes(user.role) && districtsOf(user).includes(districtOf(st))));
export const seatScope = (user, T) => and(liveSeatSql(T), ['DISTRICT', 'REGION'].includes(user.role) ? (districtsOf(user).length ? inArray(sql`upper(trim(${T.newDistrict}))`, districtsOf(user)) : sql`false`) : undefined);
