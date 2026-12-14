import assert from 'node:assert/strict';
import { col } from '../db/layout.js';
import { PgDialect } from 'drizzle-orm/pg-core';
import { students9th, students10th, vacancies9th } from '../schema/index.js';
import { reconcileSeatRefs, refOf } from './seatRef.js';

assert.equal(refOf({ seatRef: ' Boys-Tamil-GT-10001 ' }), 'Boys-Tamil-GT-10001');
assert.equal(refOf({ seatRef: null }), '');

const dia = new PgDialect(), writes = [];
const run = (seats, studs) => { const queue = [seats, studs]; writes.length = 0;
  const q = r => { const o = { from: () => o, where: () => o, orderBy: () => o, for: () => o, then: (ok, no) => Promise.resolve(r).then(ok, no) }; return o; };
  const update = T => ({ set: v => ({ where: async c => {
    const parts = [], params = [];
    for (const [k, x] of Object.entries(v)) {
      const n = T[k].name;
      if (x === null) parts.push('"' + n + '" = null');
      else if (typeof x === 'string') parts.push('"' + n + '" = \'' + x + '\'');
      else { params.push(x); parts.push('"' + n + '" = $' + params.length); }
    }
    const w = dia.sqlToQuery(c);
    writes.push({ sql: 'update set ' + parts.join(', ') + ' where ' + w.sql, params: [...params, ...w.params] });
  } }) });
  return { select: () => q(queue.shift()), update, execute: async s => { const { sql, params } = dia.sqlToQuery(s); writes.push({ sql, params }); } }; };
const pairs = w => { const out = []; for (let i = 0; i < w.params.length; i += 2) out.push([w.params[i], w.params[i + 1]]); return Object.fromEntries(out); };
const remarkWrites = () => { const w = writes.find(x => /"remark2"/.test(x.sql)); return w ? pairs(w) : {}; };

const base = { newDistrict: 'MADURAI', newUdiseCode: 'U1', classLevel: 9, gender: 'Boy', medium: 'English', community: 'GT', seatRef: null };
const code = n => `Boys-English-GT-${10000 + n}`;
const seats = [1, 2, 3].map(n => ({ ...base, id: n, seatRef: code(n), vacancyStatus: n === 3 ? 'JOINED' : 'VACANT', holderEmis: n === 3 ? 900 : null }));
const st = (id, emis, status, rank, remark2 = null) => ({ id, emis, selectStatus: status, orank: rank, remark2, newDistcName: 'MADURAI', newUdiseCode: 'U1', gender: 'Boy', medium: 'English', selectedCategory: 'GT' });

const n = await reconcileSeatRefs(run(seats.map(s => ({ ...s })), [st(10, 900, '3A', 5), st(11, 901, '1A', 2), st(12, 902, '2A', 1), st(13, 903, '6A', 3, code(2)), st(14, 904, '2A', 4, 'free text note')]), vacancies9th, students9th, 9);
const w1 = remarkWrites();
assert.equal(w1[10], code(3), 'the Joined student gets the Group_desc of the seat they hold');
assert.equal(w1[12], code(1)); assert.equal(w1[11], code(2));
assert.equal(w1[13], null, 'a Not Willing student no longer holds a Group_desc');
assert.ok(!(14 in w1), 'a remark2 that is not a Group_desc is left alone');
assert.equal(n, 4);
assert.ok(writes.some(w => w.sql.includes(`"${col('Vacancy_status')}" = 'PENDING'`) && w.params.includes(2) && !w.params.includes(901)), 'the seat of the Waiting student is marked PENDING, without the EMIS (linked by remark2)');
assert.ok(!writes.some(w => /Group_code|Group_desc/.test(w.sql)), 'Group_code and Group_desc are never written');

const steady = seats.map((s, i) => ({ ...s, ...(i === 1 ? { vacancyStatus: 'PENDING', holderEmis: 901 } : {}) }));
assert.equal(await reconcileSeatRefs(run(steady, [st(10, 900, '3A', 5, code(3)), st(11, 901, '1A', 2, code(2)), st(12, 902, '2A', 1, code(1))]), vacancies9th, students9th, 9), 0);
assert.equal(writes.length, 0, 'nothing changes when every student already holds their seat');

await reconcileSeatRefs(run(seats.map(s => ({ ...s })), [st(11, 901, '1A', 9, code(1)), st(12, 902, '2A', 1)]), vacancies9th, students9th, 9);
const w3 = remarkWrites(); assert.equal(w3[12], code(2)); assert.ok(!(11 in w3), 'a student keeps the Group_desc seat they already hold');
assert.ok(writes.some(w => /'PENDING'/.test(w.sql) && w.params.includes(1) && !w.params.includes(901)), 'and that seat becomes Pending for it, without the EMIS');

const blank = [{ ...base, id: 1, vacancyStatus: 'VACANT' }, { ...base, id: 2, vacancyStatus: 'VACANT', seatRef: code(2) }];
await reconcileSeatRefs(run(blank, [st(20, 920, '1A', 1), st(21, 921, '1A', 2)]), vacancies9th, students9th, 9);
const w4 = remarkWrites();
assert.ok(!(20 in w4), 'a seat with an empty Group_desc gives no reference: nothing is made up');
assert.equal(w4[21], code(2));
assert.ok(writes.some(w => /'PENDING'/.test(w.sql) && w.params.includes(920) && w.params.includes(1)), 'the seat with an empty Group_desc is still Pending for its student');

const handPending = [{ ...base, id: 1, vacancyStatus: 'Pending', holderEmis: null }, { ...base, id: 2, vacancyStatus: 'PENDING', holderEmis: 999 }];
await reconcileSeatRefs(run(handPending, []), vacancies9th, students9th, 9);
assert.ok(!writes.some(w => /'VACANT'/.test(w.sql) && w.params.includes(1)), 'a Pending seat with no EMIS is left Pending');
assert.ok(writes.some(w => /'VACANT'/.test(w.sql) && w.params.includes(2)), 'a Pending seat naming a student who no longer waits is freed');

const noSchool = (id, emis, remark2) => ({ ...st(id, emis, '1A', 1, remark2), newDistcName: null, newUdiseCode: null });
await reconcileSeatRefs(run(seats.map(s => ({ ...s })), [noSchool(30, 930, code(2)), noSchool(31, 931, code(3))]), vacancies9th, students9th, 9);
assert.ok(writes.some(w => /'PENDING'/.test(w.sql) && w.params.includes(2) && !w.params.includes(930)), 'a Waiting student with no school gets the seat whose Group_desc equals their remark2 (Pending, no EMIS)');
assert.ok(!writes.some(w => /'PENDING'/.test(w.sql) && w.params.includes(3)), 'a remark2 seat already Joined by another student is not taken');
assert.ok(!(30 in remarkWrites()), 'the remark2 is kept as it is');

assert.equal(await reconcileSeatRefs(run([], []), vacancies9th, students10th, 10), 0);
console.log('seatRef tests passed');
