import { and, asc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { seatCellKey, studentCellKey } from '../workflow/allocation.js';
import { JOINED_CODES, WAITING_CODES } from '../workflow/statuses.js';
import { availableSql, liveSeatSql } from './available.js';

const clean = v => String(v ?? '').trim();
const up = c => sql`upper(trim(coalesce(${c}, '')))`;
const U = v => clean(v).toUpperCase();

export const refOf = seat => clean(seat?.seatRef);

const WAITING = WAITING_CODES, HOLD = [...WAITING_CODES, '2A', '7A'], RESERVE = ['2A', '7A'], JOIN = JOINED_CODES;
const rankOf = s => (Number.isInteger(s.orank) ? s.orank : Number.MAX_SAFE_INTEGER);

const writeColumn = async (tx, T, column, pairs) => {
  for (let i = 0; i < pairs.length; i += 500) {
    const part = pairs.slice(i, i + 500);
    await tx.execute(sql`update ${T} t set ${sql.raw(`"${column}"`)} = v.r from (values ${sql.join(part.map(([id, r]) => sql`(${id}::int, ${r}::text)`), sql`, `)}) as v(id, r) where t.id = v.id`);
  }
};

const liveSeats = (tx, V, only) => tx.select().from(V).where(only ? and(liveSeatSql(V), eq(up(V.newDistrict), U(only.district)), eq(up(V.newUdiseCode), U(only.udise))) : liveSeatSql(V)).orderBy(asc(V.id));

export async function reconcileSeatRefs(tx, V, T, cls, only) {
  if (!('remark2' in T)) return 0;
  const seats = await liveSeats(tx, V, only);
  const refs = only ? [...new Set(seats.map(r => U(refOf(r))).filter(Boolean))] : [];
  const atSchool = only && and(eq(up(T.newDistcName), U(only.district)), eq(up(T.newUdiseCode), U(only.udise)));
  const stWhere = only ? and(isNotNull(T.emis), availableSql(T), refs.length ? or(atSchool, and(inArray(T.selectStatus, WAITING), inArray(up(T.remark2), refs))) : atSchool) : and(isNotNull(T.emis), availableSql(T));
  const studs = await tx.select().from(T).where(stWhere).orderBy(asc(T.id)).for('update');

  const known = new Set(seats.map(refOf).filter(Boolean)), seatsBy = new Map(), studsBy = new Map();
  for (const r of seats) { const k = seatCellKey(r, cls); (seatsBy.get(k) ?? seatsBy.set(k, []).get(k)).push(r); }
  for (const s of studs) { const k = studentCellKey(s, cls); (studsBy.get(k) ?? studsBy.set(k, []).get(k)).push(s); }

  const want = new Map(), pendingFor = new Map(), claimedSeat = new Set(), claimedStud = new Set();
  const byRef = new Map();
  for (const r of seats) { const k = U(refOf(r)); if (k && !byRef.has(k)) byRef.set(k, r); }
  for (const s of studs) {
    if (!WAITING.includes(clean(s.selectStatus))) continue;
    const seat = byRef.get(U(s.remark2));
    if (!seat || claimedSeat.has(seat.id) || (seat.holderEmis != null && seat.holderEmis !== s.emis)) continue;
    want.set(s.id, clean(s.remark2)); pendingFor.set(seat.id, s.emis); claimedSeat.add(seat.id); claimedStud.add(s.id);
  }
  for (const [k, list] of studsBy) {
    const cell = seatsBy.get(k) ?? [];
    const taken = new Set(cell.filter(x => claimedSeat.has(x.id) || ['RESERVED', 'JOINED'].includes(U(x.vacancyStatus))).map(x => x.id));
    const owned = new Set(list.filter(s => claimedStud.has(s.id)).map(s => s.id));
    for (const s of list) {
      if (owned.has(s.id)) continue;
      const code = clean(s.selectStatus), mine = JOIN.includes(code) ? 'JOINED' : RESERVE.includes(code) ? 'RESERVED' : WAITING.includes(code) ? 'PENDING' : null;
      if (!mine) continue;
      const seat = cell.find(x => U(x.vacancyStatus) === mine && x.holderEmis === s.emis);
      if (seat) { want.set(s.id, refOf(seat) || null); owned.add(s.id); taken.add(seat.id); if (mine === 'PENDING') pendingFor.set(seat.id, s.emis); }
    }
    const free = cell.filter(x => !taken.has(x.id));
    const holders = list.filter(s => HOLD.includes(clean(s.selectStatus)) && !owned.has(s.id)).sort((a, b) => rankOf(a) - rankOf(b) || a.id - b.id), waiting = [];
    const give = (s, seat) => { want.set(s.id, refOf(seat) || null); if (WAITING.includes(clean(s.selectStatus))) pendingFor.set(seat.id, s.emis); free.splice(free.indexOf(seat), 1); };
    for (const s of holders) { const own = clean(s.remark2) && free.find(x => refOf(x) === clean(s.remark2)); if (own) give(s, own); else waiting.push(s); }
    for (const s of waiting) { if (free.length) give(s, free[0]); else want.set(s.id, null); }
  }

  const todo = [];
  for (const s of studs) {
    const now = clean(s.remark2) || null, next = want.get(s.id) ?? null;
    if (next === now) continue;
    if (next === null && !known.has(now)) continue;
    todo.push([s.id, next]);
  }
  await writeColumn(tx, T, 'remark2', todo);

  for (const r of seats) {
    const emis = pendingFor.get(r.id), status = U(r.vacancyStatus);
    if (emis != null && (status !== 'PENDING' || (r.holderEmis != null && r.holderEmis !== emis)))
      await tx.update(V).set({ vacancyStatus: 'PENDING', holderEmis: refOf(r) ? null : emis }).where(eq(V.id, r.id));
    else if (emis == null && status === 'PENDING' && r.holderEmis != null)
      await tx.update(V).set({ vacancyStatus: 'VACANT', holderEmis: null }).where(eq(V.id, r.id));
  }
  return todo.length;
}
