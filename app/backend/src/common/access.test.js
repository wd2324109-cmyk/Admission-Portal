import assert from 'node:assert';
import { PgDialect } from 'drizzle-orm/pg-core';
import { scope, inScope } from './access.js';
import { DELETED } from './available.js';
import { col, V2 } from '../db/layout.js';
const DELETED_SQL = V2 ? /"isdeleted", 0\) <> 1/ : /"Other_marks", 1\) <> 0/;
import { buildCells } from '../workflow/allocation.js';

const dialect = new PgDialect(), render = q => dialect.sqlToQuery(q);

const region = { role: 'REGION', username: 'region_madurai', region: 'MADURAI' };
const dms = { role: 'DISTRICT', username: 'dms_madurai', district: 'MADURAI' };
const state = { role: 'STATE', username: 'state' }, admin = { role: 'SUPER_ADMIN', username: 'admin' };
const rq = render(scope(region, 9)), dq = render(scope(dms, 9)), sq = render(scope(state, 9));
for (const [q, who] of [[rq, 'REGION'], [dq, 'DISTRICT'], [sq, 'STATE'], [render(scope(admin, 9)), 'SUPER_ADMIN']]) assert(/coalesce\(trim\("[^"]+"\."Select_status"\), ''\) <> ''/i.test(q.sql), `${who} scope hides Not listed students`);
for (const [q, who] of [[rq, 'REGION'], [dq, 'DISTRICT']]) {
  assert(new RegExp(`coalesce\\(nullif\\(trim\\("[^"]+"\\."${col('New_distc_name')}"\\), ''\\), "[^"]+"\\."district"\\)`).test(q.sql), `${who} scope uses the allotted district, else the home district`);
  assert.deepEqual(q.params, ['MADURAI']);
}
assert(DELETED_SQL.test(render(scope(admin, 9)).sql), 'the super admin scope hides deleted students');
for (const [q, who] of [[rq, 'REGION'], [dq, 'DISTRICT'], [sq, 'STATE']]) assert(DELETED_SQL.test(q.sql), `${who} scope hides deleted students`);
for (const u of [region, dms, state, admin]) assert.equal(inScope(u, { selectStatus: '1A', newDistcName: 'MADURAI', district: 'MADURAI', isdeleted: DELETED }), false, `${u.role} never opens a deleted student`);
assert.equal(scope({ role: 'REGION', region: '' }, 9) !== undefined, true, 'a region without districts sees nothing');

const unlisted = { selectStatus: null, newDistcName: 'MADURAI', district: 'MADURAI' }, blank = { selectStatus: ' ', newDistcName: null, district: 'MADURAI' };
for (const u of [region, dms, state, admin]) assert.equal(inScope(u, unlisted) || inScope(u, blank), false, `${u.role} never opens a student whose select_status is empty`);
assert.equal(inScope(admin, { selectStatus: '1A' }), true, 'the super admin opens any listed student');
assert.equal(inScope(region, { selectStatus: '2A', newDistcName: 'MADURAI', district: 'THENI' }), true, 'allotted district counts');
assert.equal(inScope(region, { selectStatus: '2A', newDistcName: null, district: 'MADURAI' }), true, 'no allotment yet: the home district counts');
assert.equal(inScope(dms, { selectStatus: '1A', newDistcName: '', district: 'Madurai' }), true, 'a Waiting student of the home district is shown to its DMS');
assert.equal(inScope(dms, { selectStatus: '2A', newDistcName: 'CHENNAI', district: 'MADURAI' }), false, 'once allotted elsewhere, the home district no longer counts');
assert.equal(inScope(dms, { selectStatus: '1A', newDistcName: 'CHENNAI' }), false, 'not another district\'s student');
assert.equal(inScope(state, { selectStatus: '1A', newDistcName: 'CHENNAI' }), true);

const seat = vacancyStatus => ({ newDistrict: 'MADURAI', newUdiseCode: 'U1', newSchoolName: 'S', classLevel: 9, gender: 'Boy', medium: 'English', community: 'BC', vacancyStatus });
const seats = [...Array(5).fill('JOINED'), ...Array(47).fill('VACANT')].map(seat);
const holder = i => ({ id: i, selectStatus: '2A', tag2: '', newDistcName: 'MADURAI', newUdiseCode: 'U1', gender: 'Boy', medium: 'English', selectedCategory: 'BC' });
const sum = cells => cells.reduce((a, c) => ({ seats: a.seats + c.seats, joined: a.joined + c.joined, held: a.held + c.held, open: a.open + c.open }), { seats: 0, joined: 0, held: 0, open: 0 });
assert.deepEqual(sum(buildCells(Array.from({ length: 47 }, (_, i) => holder(i)), seats, 9)), { seats: 52, joined: 5, held: 47, open: 0 }, '52 seats, 5 joined, 47 held => 0 open (was 47)');
assert.deepEqual(sum(buildCells(Array.from({ length: 40 }, (_, i) => holder(i)), seats, 9)), { seats: 52, joined: 5, held: 40, open: 7 });
console.log('Access scope and dashboard seat counts OK');
