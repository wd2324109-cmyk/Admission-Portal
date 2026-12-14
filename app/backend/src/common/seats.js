import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { vacancies9th, vacancies10th } from '../schema/index.js';
import { HttpError } from './http.js';
import { logSeat } from './logs.js';
import { liveSeatSql } from './available.js';
import { refOf } from './seatRef.js';
import { GROUP_SQL } from '../workflow/statuses.js';

export const VACANT = 'VACANT', PENDING = 'PENDING', JOINED = 'JOINED', RESERVED = 'RESERVED';
const TABLES = { 9: vacancies9th, 10: vacancies10th };
export const seatTable = cls => { const t = TABLES[+cls]; if (!t) throw new HttpError('Choose class 9 or 10'); return t; };
export const groupSql = (cls, T, key) => sql.raw(GROUP_SQL[key]);
const up = c => sql`upper(trim(coalesce(${c}, '')))`;
const U = v => String(v ?? '').trim().toUpperCase();
const ownRef = (r, st) => !!String(st?.remark2 ?? '').trim() && U(refOf(r)) === U(st.remark2);
const isFree = (r, st) => U(r.vacancyStatus) === VACANT || (U(r.vacancyStatus) === PENDING && r.holderEmis == null && ownRef(r, st));
const freeSql = T => sql`${up(T.vacancyStatus)} = 'VACANT'`;

const cellRows = (tx, T, st, cls) => tx.select().from(T).where(and(liveSeatSql(T), eq(T.classLevel, +cls), eq(up(T.newDistrict), U(st.newDistcName)), eq(up(T.newUdiseCode), U(st.newUdiseCode)),
  eq(up(T.gender), U(st.gender)), eq(up(T.medium), U(st.medium)), eq(up(T.community), U(st.selectedCategory)))).orderBy(asc(T.id)).for('update');

const refSeat = async (tx, T, st, cls) => {
  const ref = String(st.remark2 ?? '').trim();
  if (!ref) return null;
  const [r] = await tx.select().from(T).where(and(liveSeatSql(T), eq(T.classLevel, +cls), eq(up(T.seatRef), ref.toUpperCase()))).orderBy(asc(T.id)).limit(1).for('update');
  return r ?? null;
};
const seatRows = async (tx, T, st, cls) => {
  const own = await refSeat(tx, T, st, cls), rows = st.newDistcName ? await cellRows(tx, T, st, cls) : [];
  return own ? [own, ...rows.filter(r => r.id !== own.id)] : rows;
};
const takenByOther = (r, st) => r.holderEmis != null && r.holderEmis !== st.emis;
export async function schoolFromRef(tx, st, cls) {
  const r = await refSeat(tx, seatTable(cls), st, cls);
  if (!r || takenByOther(r, st)) return null;
  return { newDistcName: r.newDistrict, newUdiseType: r.newUdiseType, newUdiseCode: r.newUdiseCode, newSchoolName: r.newSchoolName, selectedCategory: r.community };
}

export async function ownSeatForSelection(tx, st, cls, districts) {
  const ref = String(st.remark2 ?? '').trim(), r = await refSeat(tx, seatTable(cls), st, cls);
  if (!r) throw new HttpError(`No seat is assigned to ${st.name}: ${ref ? `the vacancy reference "${ref}" matches no seat` : 'the vacancy reference (remark2) is empty'}. Ask the admin to assign the seat. The student stays Waiting.`, 409);
  if (!districts.includes(U(r.newDistrict))) throw new HttpError(`${st.name}'s seat ${ref} is at ${r.newSchoolName || r.newUdiseCode} in ${r.newDistrict}, outside your district. The student stays Waiting.`, 403);
  const status = U(r.vacancyStatus);
  if (!(status === VACANT || (status === PENDING && (r.holderEmis == null || r.holderEmis === st.emis))))
    throw new HttpError(`${st.name}'s seat ${ref} is no longer free (${status}). Ask the admin. The student stays Waiting.`, 409);
  if (U(r.gender) !== U(st.gender) || U(r.medium) !== U(st.medium) || !seatCategoriesOf(st).includes(U(r.community)))
    throw new HttpError(`${st.name} (${st.gender} / ${st.medium} / ${st.selectedCategory || st.community}) is not eligible for seat ${ref} (${r.gender} / ${r.medium} / ${r.community}). Ask the admin. The student stays Waiting.`, 409);
  return { newDistcName: r.newDistrict, newUdiseType: r.newUdiseType, newUdiseCode: r.newUdiseCode, newSchoolName: r.newSchoolName, selectedCategory: r.community };
}

const mineOf = (rows, st, status) => rows.find(r => U(r.vacancyStatus) === status && r.holderEmis === st.emis);
async function move(tx, T, row, from, to, ref, user) {
  const [after] = await tx.update(T).set({ holderEmis: ref, vacancyStatus: to, remarks: null }).where(eq(T.id, row.id)).returning();
  await logSeat(tx, after, from, to, user, ref ?? row.holderEmis);
}

export const SEAT_COMMUNITY = { 'SC-OTHERS': 'SC', 'SC-ARUNTHATHIYAR': 'SCA', 'BC-OTHERS': 'BC', 'BC-MUSLIM': 'BCM', MBC: 'MBC', 'DNC (DENOTIFIED COMMUNITIES)': 'MBC', DNC: 'MBC', ST: 'ST', OC: 'GT' };
export const seatCategoriesOf = st => {
  const own = SEAT_COMMUNITY[U(st.community)] || U(st.community), sel = U(st.selectedCategory);
  if (sel === 'GT' || sel === 'GT-PWD') return [...new Set([sel, own].filter(Boolean))];
  if (sel) return [sel];
  return [...new Set([own, ...(st.disabilityStatus ? ['GT-PWD'] : []), 'GT'].filter(Boolean))];
};

export async function allocateSeat(tx, st, cls, districts) {
  if (!districts.length) return null;
  const T = seatTable(cls);
  for (const community of seatCategoriesOf(st)) {
    const [seat] = await tx.select().from(T).where(and(eq(T.classLevel, +cls), inArray(up(T.newDistrict), districts), eq(up(T.gender), U(st.gender)), eq(up(T.medium), U(st.medium)),
      eq(up(T.community), community), freeSql(T))).orderBy(asc(T.id)).limit(1).for('update', { skipLocked: true });
    if (seat) return { newDistcName: seat.newDistrict, newUdiseType: seat.newUdiseType, newUdiseCode: seat.newUdiseCode, newSchoolName: seat.newSchoolName, selectedCategory: seat.community };
  }
  return null;
}

export async function reconsiderSeat(tx, st, cls, user) {
  const T = seatTable(cls), home = U(st.district), cats = seatCategoriesOf(st);
  if (!home) throw new HttpError(`${st.name} has no district, so no seat can be looked up.`, 409);
  for (const community of cats) {
    const [seat] = await tx.select().from(T).where(and(liveSeatSql(T), eq(T.classLevel, +cls), eq(up(T.newDistrict), home), eq(up(T.gender), U(st.gender)), eq(up(T.medium), U(st.medium)),
      eq(up(T.community), community), freeSql(T), sql`trim(coalesce(${T.seatRef}, '')) <> ''`)).orderBy(asc(T.id)).limit(1).for('update', { skipLocked: true });
    if (!seat) continue;
    const [after] = await tx.update(T).set({ vacancyStatus: PENDING, holderEmis: null, remarks: null }).where(eq(T.id, seat.id)).returning();
    await logSeat(tx, after, VACANT, PENDING, user, st.emis);
    return refOf(after);
  }
  throw new HttpError(`No vacant seat for ${st.name} in ${home}: ${st.gender} / ${st.medium} / ${cats.join(' or ')}. The student stays as before.`, 409, { code: 'NO_VACANT_SEAT' });
}

export async function hasVacantSeat(tx, st, cls) {
  const rows = await seatRows(tx, seatTable(cls), st, cls);
  return rows.some(r => isFree(r, st) || ([RESERVED, PENDING].includes(U(r.vacancyStatus)) && r.holderEmis === st.emis));
}

export async function reserveSeat(tx, st, cls, user) {
  const T = seatTable(cls), rows = await seatRows(tx, T, st, cls);
  if (mineOf(rows, st, RESERVED) || mineOf(rows, st, JOINED)) return 'already';
  const pending = mineOf(rows, st, PENDING);
  if (pending) { await move(tx, T, pending, PENDING, RESERVED, st.emis, user); return 'reserved'; }
  const seat = rows.find(r => isFree(r, st) && ownRef(r, st)) || rows.find(r => isFree(r, st));
  if (!seat) return 'none';
  await move(tx, T, seat, U(seat.vacancyStatus), RESERVED, st.emis, user);
  return 'reserved';
}

export async function markPending(tx, cls, seatId, emis, user) {
  const T = seatTable(cls), [r] = await tx.select().from(T).where(eq(T.id, seatId)).for('update');
  if (!r || r.vacancyStatus !== VACANT) return false;
  await move(tx, T, r, VACANT, PENDING, emis, user);
  return true;
}

export async function releasePending(tx, st, cls, user) {
  const T = seatTable(cls), rows = await seatRows(tx, T, st, cls);
  const mine = mineOf(rows, st, PENDING) || rows.find(r => U(r.vacancyStatus) === PENDING && r.holderEmis == null && ownRef(r, st));
  if (mine) await move(tx, T, mine, PENDING, VACANT, null, user);
}

export async function unreserveSeat(tx, st, cls, user) {
  const T = seatTable(cls), rows = await seatRows(tx, T, st, cls), mine = mineOf(rows, st, RESERVED);
  if (mine) await move(tx, T, mine, RESERVED, VACANT, null, user);
}

export async function holdSeat(tx, st, cls, user) {
  const T = seatTable(cls), rows = await seatRows(tx, T, st, cls), mine = mineOf(rows, st, JOINED);
  if (mine) await move(tx, T, mine, JOINED, RESERVED, st.emis, user);
}

export async function joinSeat(tx, st, cls, user) {
  const T = seatTable(cls), rows = await seatRows(tx, T, st, cls);
  const reserved = mineOf(rows, st, RESERVED);
  if (reserved) { await move(tx, T, reserved, RESERVED, JOINED, st.emis, user); return; }
  if (!rows.length) throw new HttpError('There is no vacancy row for this student\'s seat group, so the seat cannot be recorded. Import the vacancies first.', 409);
  const seat = rows.find(r => isFree(r, st) && ownRef(r, st)) || rows.find(r => isFree(r, st));
  if (!seat) throw new HttpError(`No vacant seat is left at ${st.newSchoolName || st.newUdiseCode || 'this school'} for ${st.gender} / ${st.medium} / ${st.selectedCategory}. Ask the admin to add a vacancy for this group first.`, 409);
  const [row] = await tx.update(T).set({ holderEmis: st.emis, vacancyStatus: JOINED, remarks: null }).where(eq(T.id, seat.id)).returning(), from = U(seat.vacancyStatus);
  await logSeat(tx, row, from, JOINED, user);
}

export async function releaseSeat(tx, st, cls, user) {
  const T = seatTable(cls), rows = await seatRows(tx, T, st, cls);
  const unbound = rows.filter(r => U(r.vacancyStatus) === JOINED && !r.holderEmis).sort((a, b) => (a.remarks === 'Admitted before this portal') - (b.remarks === 'Admitted before this portal') || b.id - a.id);
  const mine = rows.find(r => U(r.vacancyStatus) === JOINED && r.holderEmis === st.emis) || unbound[0];
  if (!mine) return;
  const [row] = await tx.update(T).set({ holderEmis: null, vacancyStatus: VACANT, remarks: null }).where(eq(T.id, mine.id)).returning();
  await logSeat(tx, row, JOINED, VACANT, user, st.emis);
}

