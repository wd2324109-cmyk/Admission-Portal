import assert from 'node:assert/strict';
import http from 'node:http';
import { startTestDb } from './testDb.js';

const stop = await startTestDb();

let puts = 0;
const files = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url.startsWith('/presign')) { const ext = new URL(req.url, 'http://x').searchParams.get('extension'); res.end(JSON.stringify({ url: `http://127.0.0.1:${files.address().port}/bucket/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}` })); return; }
  if (req.method === 'PUT') { puts++; req.resume(); req.on('end', () => res.end('ok')); return; }
  res.statusCode = 404; res.end();
});
await new Promise(r => files.listen(0, '127.0.0.1', r));
process.env.PRESIGN_API_URL = `http://127.0.0.1:${files.address().port}/presign`;
process.env.CLOUDFRONT_URL = 'https://files.test.invalid';

const { db, students9th: T, vacancies9th: V, access, studentLog } = await import('../src/db/index.js');
const { userService } = await import('../src/services/user.service.js');
const { classesOf } = await import('../src/common/access.js');
const { and, eq, sql } = await import('drizzle-orm');
const { vacancyService } = await import('../src/services/vacancy.service.js');
const { studentService } = await import('../src/services/student.service.js');
const { tcService } = await import('../src/services/tc.service.js');
const { dashboardService } = await import('../src/services/dashboard.service.js');
const { joinSeat, allocateSeat } = await import('../src/common/seats.js');
const { kid, addStudents, addSeats, settle } = await import('./seed.js');
const { norm } = await import('../src/common/studentStore.js');

let passed = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); passed++; console.log('  ok  ', msg); };
const rejects = async (p, test, msg) => { let err; try { await p; } catch (e) { err = e; } assert.ok(err, msg + ' (expected an error)'); assert.ok(test(err), `${msg} — got: ${err?.message}`); passed++; console.log('  ok  ', msg); };
const section = t => console.log('\n' + t);

const admin = { role: 'SUPER_ADMIN', username: 'admin' };
const dmsA = { role: 'DISTRICT', username: '9000000001', district: 'CUDDALORE' }, dmsB = { role: 'DISTRICT', username: '9000000002', district: 'CUDDALORE' };
const rc = { role: 'REGION', username: 'rc1', region: 'CUDDALORE' }, state = { role: 'STATE', username: 'state1' };
await db.insert(access).values([dmsA, dmsB, rc, state].map(u => ({ user: u.username, classLevel: '9', tag: 'ACTIVE' })));

const student = async emis => (await db.select().from(T).where(eq(T.emis, emis)))[0];
const seats = async (where = sql`true`) => db.select().from(V).where(where);
const act = async (user, emis, action, extra = {}) => { const s = await student(emis); return studentService.act({ user, params: { cls: 9, id: s.id }, body: { action, expect: { code: s.selectStatus ?? '', tag2: s.tag2 ?? '' }, ...extra } }); };
const override = async (emis, code, remarks = 'test correction') => { const s = await student(emis); return studentService.override({ user: admin, params: { cls: 9, id: s.id }, body: { code, remarks, expect: { code: s.selectStatus ?? '', tag2: s.tag2 ?? '' } } }); };
const pdf = { fileName: 'letter.pdf', fileData: Buffer.from('%PDF-1.4 test letter').toString('base64') };

let failed = false;
try {
section('Students: status and who sees them');
{
  await addStudents(9, [kid(1001, 1, { dob: '02-07-2012' }), kid(1002, 2), kid(1003, 3), kid(1004, 4), kid(1005, 5), kid(1006, 6),
    kid(1050, 50, { selectStatus: null, admitStatus: null, newDistcName: null, newUdiseCode: null, newSchoolName: null, selectedCategory: null })]);
  ok((await student(1001)).selectStatus === '1A', 'a student on the selection list is Waiting');
  ok((await student(1050)).selectStatus === null, 'a student without a seat category has an empty status (Not listed)');
  const seen = await studentService.list({ user: dmsA, query: { class: 9 } });
  ok(!seen.rows.some(r => r.emis === 1050) && seen.total === 6, `the DMS does not see the unlisted student (sees ${seen.total})`);
}

section('Vacancies');
{
  await addSeats(9, 3);
  await settle(9);
  const pend = await studentService.list({ user: dmsA, query: { class: 9, view: 'waiting' } }), pendSeats = await seats(eq(V.vacancyStatus, 'PENDING'));
  ok(pend.total === 3 && pend.rows.every(r => pendSeats.some(x => x.vacancyRefNo === r.emis)), `the Pending view lists only Waiting students whose seat is PENDING (${pend.total} of 6 Waiting)`);
  const dash = await dashboardService.summary({ user: dmsA });
  ok(dash.byClass[0].waiting === 3, `the dashboard Pending count matches (${dash.byClass[0].waiting})`);
  ok((await seats()).length === 3, '3 vacant seats');
}

section('Selected: rank warning, seat reserved, no race between two DMS');
{
  await rejects(act(dmsA, 1003, 'WILLING'), e => e.status === 409 && e.extra?.code === 'BETTER_RANK_WAITING' && e.extra.better.map(b => b.emis).join() === '1001,1002',
    'selecting rank 3 while ranks 1 and 2 wait asks the DMS first');
  ok((await student(1003)).selectStatus === '1A', 'nothing changed before the DMS confirms');
  await act(dmsA, 1003, 'WILLING', { confirmRank: true });
  const s3 = await student(1003);
  ok(s3.selectStatus === '2A' && s3.newUdiseCode === '33180104924' && s3.selectedCategory === 'BC', 'after confirming, rank 3 is Selected at the school with a BC seat');
  ok((await seats(and(eq(V.vacancyStatus, 'RESERVED'), eq(V.vacancyRefNo, 1003)))).length === 1, 'the seat is reserved in the student’s name');

  const both = await Promise.allSettled([act(dmsA, 1001, 'WILLING', { confirmRank: true }), act(dmsB, 1002, 'WILLING', { confirmRank: true })]);
  ok(both.every(r => r.status === 'fulfilled'), `two simultaneous selections both succeed (${both.map(r => r.status === 'fulfilled' ? 'ok' : r.reason.message).join(' / ')})`);
  ok((await seats(eq(V.vacancyStatus, 'RESERVED'))).length === 3 && new Set((await seats()).map(s => s.vacancyRefNo)).size === 3, 'each of the 3 seats is reserved for a different student');

  await rejects(act(dmsA, 1004, 'WILLING', { confirmRank: true }), e => e.status === 409 && /No vacant seat/.test(e.message), 'with every seat taken, the next selection is refused');
}

section('Joined, and never more seats than sanctioned');
{
  await act(dmsA, 1001, 'JOINED_HM');
  ok((await student(1001)).selectStatus === '3A' && (await seats(and(eq(V.vacancyStatus, 'JOINED'), eq(V.vacancyRefNo, 1001)))).length === 1, 'Joined takes the reserved seat');
  const s2 = norm(await student(1002), 9);
  await db.update(V).set({ vacancyStatus: 'JOINED', vacancyRefNo: 7777 }).where(eq(V.vacancyRefNo, 1002));
  const before = (await seats()).length;
  await rejects(db.transaction(tx => joinSeat(tx, s2, 9, admin)), e => e.status === 409 && /No vacant seat is left/.test(e.message), 'joining with no vacant seat left is refused');
  ok((await seats()).length === before, 'and no extra seat row was created');
  await db.update(V).set({ vacancyStatus: 'RESERVED', vacancyRefNo: 1002 }).where(eq(V.vacancyRefNo, 7777));
}

section('Correction (super admin) for students with no school yet');
{
  await rejects(override(1004, '2A'), e => e.status === 409 && /No vacant seat/.test(e.message), 'correction to Selected with no vacant seat explains why');
  await addSeats(9, 1);
  await override(1004, '2A');
  const s4 = await student(1004);
  ok(s4.selectStatus === '2A' && s4.newDistcName === 'CUDDALORE' && s4.newUdiseCode === '33180104924' && s4.newSchoolName === 'Test School', 'correction to Selected now finds a seat in the student’s district');
  ok((await seats(and(eq(V.vacancyStatus, 'RESERVED'), eq(V.vacancyRefNo, 1004)))).length === 1, 'and reserves it');
  await override(1005, '6A');
  ok((await student(1005)).selectStatus === '6A', 'correction to Not Willing needs no school');
}

section('A step that is not allowed uploads nothing');
{
  const n = puts;
  await rejects(act(dmsA, 1003, 'NOT_WILLING', { remarks: 'x', letters: { HM: pdf, STUDENT: pdf } }), e => e.status === 409, 'Not Willing on a Selected student is refused');
  ok(puts === n, 'and no letter was uploaded to the file store');
}

section('TC: the HM’s reason survives the RC approval');
{
  await act(dmsA, 1001, 'TC_REQUEST', { remarks: 'Family moving to Chennai', letters: { TC: pdf } });
  ok((await student(1001)).selectStatus === '8A', 'TC requested');
  await act(rc, 1001, 'TC_RC_APPROVE');
  const s1 = await student(1001);
  ok(s1.selectStatus === '8B' && s1.remark1 === 'Family moving to Chennai', 'after the RC approves (8B) without remarks, the reason is still on the student');
  const list = await tcService.list({ user: state, query: { class: 9, stage: 'STATE' } });
  ok(list.rows.length === 1 && list.rows[0].reason === 'Family moving to Chennai', 'the State coordinator sees the reason');
  await db.update(T).set({ remark1: null }).where(eq(T.emis, 1001));
  const old = await tcService.list({ user: state, query: { class: 9, stage: 'STATE' } });
  ok(old.rows[0].reason === 'Family moving to Chennai', 'a reason wiped by the old code is read back from the change log');
}

section('Race: a seat another DMS is taking right now');
{
  await addSeats(9, 2, { newUdiseCode: '33180199999', newSchoolName: 'Second School' });
  const a = norm(await student(1006), 9), b = { ...a, emis: 1007 };
  let release, aHasSeat;
  const held = new Promise(r => { release = r; }), aStarted = new Promise(r => { aHasSeat = r; });
  const txA = db.transaction(async tx => { const s = await allocateSeat(tx, a, 9, ['CUDDALORE']); aHasSeat(s); await held; return s; });
  const seatA = await aStarted;
  const txB = db.transaction(tx => allocateSeat(tx, b, 9, ['CUDDALORE']));
  const early = await Promise.race([txB.then(() => 'answered'), new Promise(r => setTimeout(() => r('waiting'), 1500))]);
  release();
  const [, seatB] = await Promise.all([txA, txB]);
  ok(seatA?.newUdiseCode === '33180199999' && seatA?.newSchoolName === 'Second School', 'DMS A gets a seat at the second school');
  ok(early === 'answered', 'DMS B is not kept waiting behind DMS A');
  ok(seatB?.newUdiseCode === '33180199999', `DMS B also gets a seat (got ${seatB ? seatB.newUdiseCode : 'none: "No vacant seat"'})`);
}

section('Screens read the data correctly');
{
  const vac = await vacancyService.seats({ user: admin, query: { class: 9 } }), tags = Object.keys(vac.counts).sort();
  ok(tags.every(t => ['JOINED', 'PENDING', 'SELECTED', 'VACANT'].includes(t)) && vac.counts.SELECTED > 0 && vac.counts.JOINED > 0 && vac.counts.VACANT > 0, `the vacancy table only tags Pending, Selected, Joined and Vacant (${tags.map(t => t + ' ' + vac.counts[t]).join(', ')})`);
  ok((await vacancyService.seats({ user: admin, query: { class: 9, status: 'SELECTED' } })).rows.every(r => r.status === 'SELECTED'), 'the Selected filter shows only Selected seats');
  const d = await dashboardService.summary({ user: dmsA });
  ok(d.byDistrict.length === 1 && d.byDistrict[0].key === 'CUDDALORE', 'the DMS dashboard counts its district');
  const one = await studentService.getById({ user: admin, params: { cls: 9, id: (await student(1001)).id } });
  ok(one.dob === '02-07-2012', 'a student record shows the date of birth as a date');
  const logs = await db.select().from(studentLog).where(eq(studentLog.emis, 1004));
  ok(logs.some(l => l.tag1 === 'OVERRIDE' && l.updateStatusAfter === '2A'), 'the correction is in the change log');
}

section('A freed seat clears remark2 (Not Willing, Not Joined approved, TC issued)');
{
  const third = { newUdiseCode: '33180188888', newSchoolName: 'Third School' };
  await addSeats(9, 3, third);
  await addStudents(9, [kid(3001, 301, third), kid(3002, 302, third), kid(3003, 303, third)]);
  await settle(9);
  const thirdSeats = await seats(eq(V.newUdiseCode, '33180188888'));
  ok(thirdSeats.every(r => /^Girls-Tamil-BC-\d+$/.test(r.groupDesc) && !r.groupCode), `Group_desc is kept exactly as given and Group_code stays empty (${thirdSeats.map(r => r.groupDesc).join(', ')})`);
  const held = await Promise.all([3001, 3002, 3003].map(async e => (await student(e)).remark2));
  ok(held.every(r => thirdSeats.some(x => x.groupDesc === r)), `each Waiting student holds its seat's Group_desc in remark2 (${held.join(', ')})`);
  const seatFree = async emis => (await seats(eq(V.vacancyRefNo, emis))).length === 0;

  await act(dmsA, 3001, 'NOT_WILLING', { remarks: 'Test', letters: { HM: pdf, STUDENT: pdf } });
  ok((await student(3001)).selectStatus === '6A' && (await student(3001)).remark2 === null && await seatFree(3001), 'Not Willing: the seat is Vacant and remark2 is empty');

  await act(dmsA, 3002, 'WILLING', { confirmRank: true });
  await act(dmsA, 3002, 'NOT_JOINED', { remarks: 'Test', letters: { HM: pdf, STUDENT: pdf } });
  ok((await student(3002)).remark2, 'Not Joined awaiting approval still holds the seat reference');
  await act(rc, 3002, 'RC_APPROVE_NOT_JOINED', { remarks: 'ok' });
  ok((await student(3002)).selectStatus === '7B' && (await student(3002)).remark2 === null && await seatFree(3002), 'Not Joined approved by the RC: the seat is Vacant and remark2 is empty');

  await act(dmsA, 3003, 'WILLING', { confirmRank: true });
  await act(dmsA, 3003, 'JOINED_HM');
  await act(dmsA, 3003, 'TC_REQUEST', { remarks: 'Test', letters: { TC: pdf } });
  await act(rc, 3003, 'TC_RC_APPROVE');
  await act(state, 3003, 'TC_SC_APPROVE');
  await act(admin, 3003, 'TC_ENROLLMENT_APPROVE');
  ok((await student(3003)).selectStatus === '8D' && (await student(3003)).remark2 === null && await seatFree(3003), 'TC issued: the seat is Vacant and remark2 is empty');
}

section('Deleted students (Other_marks)');
{
  await addStudents(9, [kid(2001, 201), kid(2002, 202, { available: 0 })]);
  const dl = await studentService.list({ user: dmsA, query: { class: 9 } }), al = await studentService.list({ user: admin, query: { class: 9 } });
  ok(!dl.rows.some(r => r.emis === 2002) && !al.rows.some(r => r.emis === 2002), 'deleted students are hidden from the DMS and the super admin lists');
  const blank = await studentService.list({ user: admin, query: { class: 9 } }), nulls = await db.select().from(T).where(sql`coalesce(trim(${T.selectStatus}), '') = '' and coalesce(${T.available}, 1) <> 0`);
  ok(nulls.length > 0 && blank.rows.every(r => String(r.selectStatus ?? '').trim() !== ''), `students whose select_status is empty are hidden from the super admin too (${nulls.length} hidden)`);
  await rejects(studentService.getById({ user: dmsA, params: { cls: 9, id: (await student(2002)).id } }), e => e.status === 404, 'a DMS cannot open a deleted student');
  await rejects(override(2002, '1B'), e => [404, 409].includes(e.status), 'a deleted student cannot be moved');
  await db.update(T).set({ available: 0 }).where(eq(T.emis, 2001));
  ok(!(await studentService.list({ user: admin, query: { class: 9 } })).rows.some(r => r.emis === 2001), 'setting Other_marks to 0 in the table hides the student from the super admin');
  await db.update(T).set({ available: 1 }).where(eq(T.emis, 2001));
  ok((await studentService.list({ user: admin, query: { class: 9 } })).rows.some(r => r.emis === 2001), 'setting Other_marks back to 1 in the table shows the student again');
}

section('Access rows are never removed with DELETE');
{
  await userService.setAccess({ params: { id: dmsB.username }, body: { classes: [10] } });
  const rowsB = await db.select().from(access).where(eq(access.user, dmsB.username));
  ok(rowsB.some(r => r.classLevel === '9' && r.tag === 'INACTIVE') && rowsB.some(r => r.classLevel === '10' && r.tag === 'ACTIVE'), 'removing a class from a user marks it INACTIVE instead of deleting it');
  ok((await classesOf(dmsB)).join() === '10', 'an INACTIVE class is not given to the user');
  await userService.setAccess({ params: { id: dmsB.username }, body: { classes: [9, 10] } });
  ok((await classesOf(dmsB)).join() === '9,10', 'giving the class back turns the same row ACTIVE again');
}

console.log(`\nAll ${passed} checks passed.`);
} catch (e) {
  failed = true;
  console.error(`\nFAILED after ${passed} passing checks:\n`, e);
} finally {
  files.close();
  await stop();
}
process.exitCode = failed ? 1 : 0;
