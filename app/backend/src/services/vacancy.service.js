import { asc, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { requireClass, classesOf, seatScope } from '../common/access.js';
import { seatTable } from '../common/seats.js';
import { studentTable, parseClass, norm } from '../common/studentStore.js';
import { holdsSeat, stateOf, WAITING_CODES } from '../workflow/statuses.js';
import { buildCells, studentCellKey, seatCellKey } from '../workflow/allocation.js';
import { refOf } from '../common/seatRef.js';
import { availableSql } from '../common/available.js';
import { sortOf, sortInMemory } from '../common/query.js';

const SEAT_SHOWN = { PENDING: 'PENDING', RESERVED: 'SELECTED', JOINED: 'JOINED', VACANT: 'VACANT' };
async function loadClass(user, cls) {
  const V = seatTable(cls), T = studentTable(cls);
  const [seats, students] = await Promise.all([db.select().from(V).where(seatScope(user, V)).orderBy(asc(V.id)),
    db.select().from(T).where(sql`${T.selectStatus} in ('2A','7A') and ${availableSql(T)}`)]);
  return { seats, students: students.map(r => norm(r, cls)), T };
}

export const vacancyService = {

  async cells({ user, query }) {
    const classes = query.class ? [await requireClass(user, parseClass(query.class))] : await classesOf(user), out = [];
    for (const cls of classes) {
      const { seats, students } = await loadClass(user, cls);
      out.push(...buildCells(students, seats, cls).map(c => ({ classLevel: cls, district: c.newDistrict, udiseCode: c.newUdiseCode, school: c.newSchoolName, gender: c.gender, medium: c.medium, community: c.community,
        seats: c.seats, joined: c.joined, reserved: c.reserved, pending: c.pending, held: c.held, open: c.open })));
    }
    return out;
  },

  async seats({ user, query }) {
    const cls = await requireClass(user, parseClass(query.class)), { seats, students, T } = await loadClass(user, cls);
    const joinedStudents = seats.some(s => s.holderEmis != null) ? await db.select().from(T).where(inArray(T.emis, [...new Set(seats.map(s => s.holderEmis).filter(e => e != null))])) : [];
    const byEmis = new Map(joinedStudents.map(r => [r.emis, r]));
    const refs = [...new Set(seats.filter(s => s.vacancyStatus === 'PENDING' && s.holderEmis == null).map(s => refOf(s).toUpperCase()).filter(Boolean))];
    const byRemark2 = new Map((refs.length ? await db.select().from(T).where(sql`${T.selectStatus} in ('1A','1B') and upper(trim(${T.remark2})) in (${sql.join(refs.map(r => sql`${r}`), sql`, `)})`) : []).map(r => [String(r.remark2).trim().toUpperCase(), r]));
    const reservedEmis = new Set(seats.filter(r => ['RESERVED', 'PENDING'].includes(r.vacancyStatus)).map(r => r.holderEmis)), waiting = students.filter(s => holdsSeat(stateOf(s)) && !reservedEmis.has(s.emis));
    const holders = new Map();
    for (const s of waiting) (holders.get(studentCellKey(s, cls)) ?? holders.set(studentCellKey(s, cls), []).get(studentCellKey(s, cls))).push(s);
    for (const l of holders.values()) l.sort((a, b) => (a.orank ?? 1e12) - (b.orank ?? 1e12));
    const byRef = new Map(), stored = new Set();
    for (const s of waiting.filter(s => String(s.remark2 ?? '').trim())) { byRef.set(studentCellKey(s, cls) + '|' + String(s.remark2).trim(), s); stored.add(studentCellKey(s, cls)); }
    const used = new Map(), no = new Map(), rows = [];
    for (const r of seats) {
      const k = seatCellKey(r, cls), n = (no.get(k) ?? 0) + 1; no.set(k, n);
      const ref = refOf(r) || null;
      let status = SEAT_SHOWN[r.vacancyStatus] || 'VACANT', who = null;
      if (status !== 'VACANT') { const j = r.holderEmis != null ? byEmis.get(r.holderEmis) : byRemark2.get(String(ref ?? '').toUpperCase()); who = j ? { id: j.id, name: j.name, emis: j.emis } : null; }
      else {
        const i = used.get(k) ?? 0, h = stored.has(k) ? byRef.get(k + '|' + ref) : holders.get(k)?.[i];
        if (h) { status = WAITING_CODES.includes(String(h.selectStatus ?? '').trim()) ? 'PENDING' : 'SELECTED'; who = { id: h.id, name: h.name, emis: h.emis }; used.set(k, i + 1); }
      }
      rows.push({ seatNo: n, refNo: ref, district: r.newDistrict, school: r.newSchoolName, gender: r.gender, medium: r.medium, community: r.community, status, who, remarks: r.remarks });
    }
    const multi = user.role === 'STATE' || user.role === 'SUPER_ADMIN', dist = multi ? String(query.district || '').trim().toUpperCase() : '';
    const districts = multi ? [...new Set(rows.map(r => String(r.district ?? '').trim().toUpperCase()).filter(Boolean))].sort() : undefined;
    if (dist) for (let i = rows.length - 1; i >= 0; i--) if (String(rows[i].district ?? '').trim().toUpperCase() !== dist) rows.splice(i, 1);
    const term = String(query.search || '').trim().toLowerCase(), want = ['JOINED', 'SELECTED', 'PENDING', 'VACANT'].includes(query.status) ? query.status : '';
    const counts = rows.reduce((c, r) => ({ ...c, [r.status]: (c[r.status] || 0) + 1 }), {});
    const SEAT_SORT = { ref: r => r.refNo, district: r => r.district, school: r => r.school, gender: r => r.gender, medium: r => r.medium, community: r => r.community, status: r => r.status, student: r => r.who?.name };
    const list = sortInMemory(rows, sortOf(query, SEAT_SORT), SEAT_SORT).filter(r => (!want || r.status === want) && (!term || (r.who && (r.who.name.toLowerCase().includes(term) || String(r.who.emis).startsWith(term))))), page = Math.max(1, parseInt(query.page, 10) || 1);
    return { rows: list.slice((page - 1) * 50, page * 50), total: list.length, size: 50, pages: Math.max(1, Math.ceil(list.length / 50)), counts, ...(districts ? { districts } : {}) };
  },
};
