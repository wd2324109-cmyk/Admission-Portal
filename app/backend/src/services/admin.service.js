import { and, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { HttpError } from '../common/http.js';
import { lockClass } from '../common/locks.js';
import { logStudent, logSeat } from '../common/logs.js';
import { studentTable, parseClass, pick } from '../common/studentStore.js';
import { seatTable, seatCategoriesOf, VACANT, PENDING } from '../common/seats.js';
import { refOf } from '../common/seatRef.js';
import { statusColumns } from '../workflow/statuses.js';

export const GENDERS = ['Boy', 'Girl'], MEDIUMS = ['Tamil', 'English'];
export const COMMUNITIES = ['OC', 'BC-Others', 'BC-Muslim', 'MBC', 'SC-Others', 'SC-Arunthathiyar', 'ST'];
export const SEAT_CATEGORIES = ['GT', 'GT-PWD', 'BC', 'BCM', 'MBC', 'SC', 'SCA', 'ST', 'ADW'];
const U = v => String(v ?? '').trim().toUpperCase();
const txt = (v, label, max, required = false) => {
  const s = String(v ?? '').trim().replace(/\s+/g, ' ');
  if (required && !s) throw new HttpError(`${label} is required`);
  if (s.length > max) throw new HttpError(`${label} is too long (at most ${max} characters)`);
  return s || null;
};
const oneOf = (v, list, label, required = true) => {
  const s = String(v ?? '').trim(); if (!s && !required) return null;
  const hit = list.find(x => U(x) === U(s)); if (!hit) throw new HttpError(`${label} must be one of: ${list.join(', ')}`); return hit;
};
const digits = (v, n, label, required = false) => {
  const s = String(v ?? '').trim(); if (!s && !required) return null;
  if (!new RegExp(`^\\d{${n}}$`).test(s)) throw new HttpError(`${label} must be ${n} digits`); return s;
};

async function freeSeats(x, cls) {
  const V = seatTable(cls), T = studentTable(cls);
  return x.select({ id: V.id, ref: V.seatRef, district: V.newDistrict, school: V.newSchoolName, udise: V.newUdiseCode, gender: V.gender, medium: V.medium, community: V.community, status: V.vacancyStatus }).from(V)
    .where(and(sql`trim(coalesce(${V.seatRef}, '')) <> ''`, sql`(upper(trim(${V.vacancyStatus})) = 'VACANT' or (upper(trim(${V.vacancyStatus})) = 'PENDING' and ${V.holderEmis} is null
      and not exists (select 1 from ${T} s where upper(trim(s.remark2)) = upper(trim(${V.seatRef})))))`))
    .orderBy(V.newDistrict, V.seatRef);
}

export const adminService = {
  async choices({ params }) {
    const cls = parseClass(params.cls), V = seatTable(cls), T = studentTable(cls);
    const [schools, districts, seats] = await Promise.all([
      db.selectDistinct({ district: sql`upper(trim(${V.newDistrict}))`, udise: V.newUdiseCode, name: V.newSchoolName, type: V.newUdiseType }).from(V).where(sql`trim(coalesce(${V.newUdiseCode}, '')) <> ''`),
      db.selectDistinct({ d: sql`upper(trim(${T.district}))` }).from(T).where(sql`trim(coalesce(${T.district}, '')) <> ''`),
      freeSeats(db, cls)]);
    return { genders: GENDERS, mediums: MEDIUMS, communities: COMMUNITIES, seatCategories: SEAT_CATEGORIES,
      districts: [...new Set([...districts.map(r => r.d), ...schools.map(s => s.district)])].sort(),
      schools: schools.sort((a, b) => `${a.district}${a.name}`.localeCompare(`${b.district}${b.name}`)), freeSeats: seats };
  },

  async addStudent({ user, params, body: b = {} }) {
    const cls = parseClass(params.cls), T = studentTable(cls), V = seatTable(cls);
    const emisText = String(b.emis ?? '').trim();
    if (!/^\d{6,11}$/.test(emisText) || +emisText > 2147483647) throw new HttpError('EMIS must be a number of 6 to 10 digits');
    const st = {
      emis: +emisText, name: txt(b.name, 'Name', 100, true).toUpperCase(), dob: txt(b.dob, 'Date of birth', 20),
      gender: oneOf(b.gender, GENDERS, 'Gender'), medium: oneOf(b.medium, MEDIUMS, 'Medium'), community: oneOf(b.community, COMMUNITIES, 'Community'),
      district: txt(b.district, 'District', 60, true).toUpperCase(), block: txt(b.block, 'Block', 60), udise: digits(b.udise, 11, 'Current school UDISE'),
      schoolname: txt(b.schoolname, 'Current school name', 200), schoolType: txt(b.schoolType, 'School type', 40),
      fatherName: txt(b.fatherName, "Father's name", 100), motherName: txt(b.motherName, "Mother's name", 100),
      phone: digits(b.phone, 10, 'Phone'), address: txt(b.address, 'Address', 300), pincode: digits(b.pincode, 6, 'Pincode'),
      disabilityStatus: b.disabilityStatus === true || b.disabilityStatus === 'true', disabilityDesc: txt(b.disabilityDesc, 'Disability details', 200),
      orank: String(b.orank ?? '').trim() === '' ? null : (/^\d{1,7}$/.test(String(b.orank).trim()) ? +b.orank : (() => { throw new HttpError('Rank must be a whole number'); })()),
      selectedCategory: oneOf(b.selectedCategory, SEAT_CATEGORIES, 'Seat category', false), class: String(cls),
    };
    const code = b.status === '1A' ? '1A' : '';
    const ref = txt(b.remark2, 'Seat reference', 80);
    if (ref && code !== '1A') throw new HttpError('A seat can only be linked to a Waiting student');
    if (code === '1A' && !st.selectedCategory) throw new HttpError('Choose the seat category for a Waiting student');

    let added;
    await db.transaction(async tx => {
      await lockClass(tx, cls, { exclusive: true });
      const [dup] = await tx.select({ name: T.name }).from(T).where(eq(T.emis, st.emis)).limit(1);
      if (dup) throw new HttpError(`EMIS ${st.emis} already exists in class ${cls} (${dup.name})`, 409);
      let seat = null;
      if (ref) {
        [seat] = await tx.select().from(V).where(sql`upper(trim(${V.seatRef})) = ${U(ref)}`).for('update');
        if (!seat) throw new HttpError(`No seat has the reference ${ref}`, 404);
        if (!(await freeSeats(tx, cls)).some(s => s.id === seat.id)) throw new HttpError(`Seat ${refOf(seat)} is not free (${seat.vacancyStatus}${seat.holderEmis ? ', EMIS ' + seat.holderEmis : ''})`, 409);
        if (U(seat.newDistrict) !== st.district) throw new HttpError(`Seat ${refOf(seat)} is in ${seat.newDistrict}, not in the student's district ${st.district}`, 409);
        if (U(seat.gender) !== U(st.gender) || U(seat.medium) !== U(st.medium) || !seatCategoriesOf(st).includes(U(seat.community)))
          throw new HttpError(`The student (${st.gender} / ${st.medium} / ${st.selectedCategory}) is not eligible for seat ${refOf(seat)} (${seat.gender} / ${seat.medium} / ${seat.community})`, 409);
      }
      [added] = await tx.insert(T).values(pick(cls, { ...st, ...statusColumns(code), remark2: seat ? refOf(seat) : null })).returning();
      await logStudent(tx, cls, null, added, user);
      if (seat && U(seat.vacancyStatus) !== PENDING) {
        const [after] = await tx.update(V).set({ vacancyStatus: PENDING, holderEmis: null }).where(eq(V.id, seat.id)).returning();
        await logSeat(tx, after, VACANT, PENDING, user, null);
      }
    });
    return { ok: true, id: added.id, emis: added.emis, name: added.name };
  },

  async addSeats({ user, params, body: b = {} }) {
    const cls = parseClass(params.cls), V = seatTable(cls);
    const seat = {
      newDistrict: txt(b.district, 'District', 60, true).toUpperCase(), newUdiseCode: digits(b.udise, 11, 'School UDISE', true),
      newSchoolName: txt(b.schoolName, 'School name', 200, true), newUdiseType: txt(b.udiseType, 'School type', 20) || 'DMS',
      gender: oneOf(b.gender, GENDERS, 'Gender'), medium: oneOf(b.medium, MEDIUMS, 'Medium'), community: oneOf(b.community, SEAT_CATEGORIES, 'Seat category'),
      classLevel: cls, vacancyStatus: VACANT, holderEmis: null, remarks: txt(b.remarks, 'Remarks', 200),
    };
    const count = Number(b.count ?? 1);
    if (!Number.isInteger(count) || count < 1 || count > 50) throw new HttpError('Number of seats must be between 1 and 50');
    let refs = [];
    await db.transaction(async tx => {
      await lockClass(tx, cls, { exclusive: true });
      const [{ top }] = await tx.select({ top: sql`coalesce(max((regexp_match(${V.seatRef}, '-(\\d+)$'))[1]::int), 10000)::int` }).from(V);
      const prefix = `${seat.gender === 'Girl' ? 'Girls' : 'Boys'}-${seat.medium}-${seat.community}-`;
      refs = Array.from({ length: count }, (_, i) => prefix + (top + 1 + i));
      const rows = await tx.insert(V).values(refs.map(ref => ({ ...seat, seatRef: ref }))).returning();
      for (const r of rows) await logSeat(tx, r, '', VACANT, user, null);
    });
    return { ok: true, refs };
  },
};
