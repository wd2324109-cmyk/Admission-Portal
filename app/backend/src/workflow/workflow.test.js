import assert from 'node:assert';
import { planAction, availableActions, nextCodes, assertFresh } from './transitions.js';
import { seatMove, holdsSeat, groupOf, STATUS, GROUPS } from './statuses.js';
import { requiredFor, summarize, planSubmit, planReview } from './documents.js';

const S = (a = '', b = '', tag2 = '') => ({ code: b || a, tag2 });
const RQ = () => ({ code: '', tag2: '' });
const run = (role, state, key, remarks = 'ok') => planAction(role, state, key, remarks).after;
const fails = (fn, status) => { try { fn(); } catch (e) { assert.equal(e.status, status ?? e.status); return; } assert.fail('expected an error'); };

assert.deepEqual(Object.keys(STATUS).sort(), ['1A', '1B', '2A', '3A', '6A', '7A', '7B', '8A', '8B', '8C', '8D', '8Z']);

assert.deepEqual(run('DISTRICT', S('1A'), 'WILLING'), S('2A'));
assert.deepEqual(run('DISTRICT', S('1B'), 'WILLING'), S('2A'));
assert.equal(run('DISTRICT', S('1A'), 'NOT_WILLING').code, '6A');
assert.equal(run('DISTRICT', S('6A'), 'RECONSIDER').code, '1B', 'a reconsideration puts a Not Willing student back to Waiting (1B)');
assert.equal(run('DISTRICT', S('7B'), 'RECONSIDER').code, '1B', 'a reconsideration puts a Not Joined student back to Waiting (1B)');
assert.equal(planAction('DISTRICT', S('6A'), 'RECONSIDER', 'x').tag1, 'RECONSIDER');
fails(() => run('DISTRICT', S('6A'), 'WILLING'), 409);
fails(() => run('DISTRICT', RQ(), 'WILLING'), 409);
fails(() => planAction('DISTRICT', S('1A'), 'NOT_WILLING', ''), 400);

assert.equal(run('DISTRICT', S('2A'), 'JOINED_HM').code, '3A');
assert.equal(run('DISTRICT', S('2A'), 'NOT_JOINED').code, '7A');
assert.equal(run('REGION', S('7A'), 'RC_APPROVE_NOT_JOINED').code, '7B');
assert.equal(run('REGION', S('7A'), 'RC_REJECT_NOT_JOINED').code, '2A', 'If RC rejects: retain M-2A');
assert(!('RC_READMIT' in (await import('./transitions.js')).ACTIONS), 'there is no RC re-admit (3B) step');
fails(() => run('DISTRICT', S('7A'), 'RC_APPROVE_NOT_JOINED'), 403);

let st = run('DISTRICT', S('3A'), 'TC_REQUEST'); assert.equal(st.code, '8A');
fails(() => run('STATE', st, 'TC_SC_APPROVE'), 409); fails(() => run('SUPER_ADMIN', st, 'TC_ENROLLMENT_APPROVE'), 409);
st = run('REGION', st, 'TC_RC_APPROVE'); assert.equal(st.code, '8B');
fails(() => run('REGION', st, 'TC_RC_APPROVE'), 409); fails(() => run('REGION', st, 'TC_SC_APPROVE'), 403);
st = run('STATE', st, 'TC_SC_APPROVE'); assert.equal(st.code, '8C');
fails(() => run('STATE', st, 'TC_ENROLLMENT_APPROVE'), 403);
st = run('SUPER_ADMIN', st, 'TC_ENROLLMENT_APPROVE'); assert.equal(st.code, '8D');
assert.deepEqual(availableActions('SUPER_ADMIN', S('8D')), [], '8D is final');
assert.equal(run('REGION', S('8A'), 'TC_RC_REJECT').code, '8Z');
assert.equal(run('STATE', S('8B'), 'TC_SC_REJECT').code, '8Z');
assert.equal(run('SUPER_ADMIN', S('8C'), 'TC_ENROLLMENT_REJECT').code, '8Z');
fails(() => planAction('REGION', S('8A'), 'TC_RC_REJECT', ''), 400);
assert.equal(run('DISTRICT', S('8Z'), 'TC_REQUEST').code, '8A', 'after a rejection the HM may request again');

assert.equal(seatMove(S('1A'), S('2A')), 'PENDING>RESERVED');
assert.equal(seatMove(S('2A'), S('3A')), 'RESERVED>JOINED');
assert.equal(seatMove(S('2A'), S('7A')), null);
assert.equal(seatMove(S('7A'), S('7B')), 'RESERVED>NONE');
assert.equal(seatMove(S('7A'), S('2A')), null);
for (const c of ['8A', '8B', '8C', '8Z']) assert.equal(seatMove(S('3A'), S(c)), null, `${c}: the student still occupies the seat`);
assert.equal(seatMove(S('8C'), S('8D')), 'JOINED>NONE');
assert.equal(seatMove(S('1A'), S('6A')), 'PENDING>NONE', 'Not Willing: the Pending seat is Vacant again');
assert.equal(seatMove(S('6A'), S('1B')), 'NONE>PENDING', 'a reconsideration gives the student a Pending seat');
assert([S('1A'), S('1B'), S('2A'), S('7A')].every(holdsSeat) && ![RQ(), S('6A'), S('7B'), S('8D'), S('3A')].some(holdsSeat), 'Waiting students hold a seat reference (M-Ref No)');

assert.deepEqual(availableActions('DISTRICT', S('1A')).map(a => a.key).sort(), ['NOT_WILLING', 'WILLING']);
assert.deepEqual(availableActions('DISTRICT', S('2A')).map(a => a.key).sort(), ['JOINED_HM', 'NOT_JOINED']);
fails(() => run('DISTRICT', S('1A'), 'JOINED_HM'), 409); fails(() => run('DISTRICT', S('1A'), 'NOT_JOINED', 'x'), 409);
fails(() => run('SUPER_ADMIN', S('2A'), 'JOINED_HM'), 403); fails(() => run('SUPER_ADMIN', S('1A'), 'WILLING'), 403); fails(() => run('SUPER_ADMIN', S('6A'), 'RECONSIDER', 'x'), 403); fails(() => run('SUPER_ADMIN', S('3A'), 'TC_REQUEST', 'x'), 403); fails(() => run('REGION', S('2A'), 'NOT_JOINED'), 403);
assert.deepEqual(availableActions('REGION', S('1A')), []);
assert.deepEqual(availableActions('STATE', S('8B')).map(a => a.key).sort(), ['TC_SC_APPROVE', 'TC_SC_REJECT']);
assert.equal(groupOf(S('6A')), 'notwilling');
assert.deepEqual(availableActions('SUPER_ADMIN', RQ()), []); assert.deepEqual(availableActions('DISTRICT', RQ()), []);
assert.deepEqual(availableActions('SUPER_ADMIN', S('1A')), []);

assert.deepEqual(nextCodes(S('1A')).sort(), ['2A', '6A']);
assert.deepEqual(nextCodes(RQ()), []);
assert.deepEqual(nextCodes(S('6A')), ['1B'], 'the admin can also reconsider a Not Willing student');
assert.deepEqual(nextCodes(S('2A')).sort(), ['3A', '7A']);
assert.deepEqual(nextCodes(S('3A')), ['8A']);
assert.deepEqual(nextCodes(S('7A')).sort(), ['2A', '7B']);
assert.deepEqual(nextCodes(S('8A')).sort(), ['8B', '8Z']);
assert.deepEqual(nextCodes(S('8C')).sort(), ['8D', '8Z']);
assert.deepEqual(nextCodes(S('8D')), []);
assert.equal(GROUPS.waiting(S('1A')), true); assert.equal(GROUPS.waiting(S('1B')), true); assert.equal(GROUPS.waiting(RQ()), false); assert.equal(GROUPS.notlisted(RQ()), true);
for (const c of ['8A', '8B', '8C', '8D', '8Z']) assert.equal(groupOf(S(c)), 'tc');
assertFresh({ code: '', tag2: '' }, RQ()); fails(() => assertFresh({ code: '6A', tag2: '' }, RQ()), 409);
assertFresh({ code: '1A', tag2: '' }, S('1A')); assertFresh(undefined, S('2A'));
fails(() => assertFresh({ code: '1A', tag2: '' }, S('2A')), 409);
fails(() => assertFresh({ code: '8A', tag2: '' }, S('8B')), 409);
console.log('Workflow rules OK (stage-wise workflow document)');

const seat = (community, status = 'VACANT', extra = {}) => ({ newDistrict: 'ERODE', newUdiseCode: 'U1', newSchoolName: 'DMS ERODE', gender: 'Boy', medium: 'Tamil', community, vacancyStatus: status, classLevel: 9, ...extra });
let n = 0;
const stu = (o = {}) => ({ id: ++n, district: 'ERODE', gender: 'Boy', medium: 'Tamil', community: 'BC', disabilityStatus: false, orank: n, emis: 1000 + n, ...o });

console.log('Workflow rules OK');

{
  const sc = await import('../common/studentStore.js');
  assert.deepEqual(sc.CLASSES, [9, 10]); assert.throws(() => sc.parseClass(11)); assert.throws(() => sc.studentTable(11));
}

assert.equal(planAction('DISTRICT', S('1A'), 'NOT_WILLING', 'x').needsLetter, true);
assert.equal(planAction('DISTRICT', S('1A'), 'WILLING').needsLetter, false);
assert.equal(planAction('DISTRICT', S('2A'), 'NOT_JOINED', 'x').needsLetter, true);
assert.equal(planAction('DISTRICT', S('2A'), 'JOINED_HM').needsLetter, false);
assert.deepEqual(availableActions('REGION', S('7A')).map(a => a.key).sort(), ['RC_APPROVE_NOT_JOINED', 'RC_REJECT_NOT_JOINED']);
assert.equal(groupOf(S('7A')), 'notjoined'); assert.equal(groupOf(S('7B')), 'notjoined');
assert.equal(run('REGION', S('7A'), 'RC_REJECT_NOT_JOINED').code, '2A');
assert.equal(planAction('REGION', S('7A'), 'RC_REJECT_NOT_JOINED', 'will join').tag1, 'RC_REJECT_NOT_JOINED');
assert.equal(planAction('SUPER_ADMIN', S('7A'), 'RC_REJECT_NOT_JOINED', 'will join').after.code, '2A');
assert.equal(planAction('REGION', S('7A'), 'RC_APPROVE_NOT_JOINED', 'ok').tag1, 'RC_APPROVE_NOT_JOINED');
assert.equal(seatMove(S('7A'), run('REGION', S('7A'), 'RC_REJECT_NOT_JOINED')), null, 'the seat stays held (Selected)');
fails(() => run('DISTRICT', S('7A'), 'RC_REJECT_NOT_JOINED'), 403); fails(() => planAction('REGION', S('7A'), 'RC_REJECT_NOT_JOINED', ''), 400);
assert.deepEqual(availableActions('REGION', S('8A')).map(a => a.key).sort(), ['TC_RC_APPROVE', 'TC_RC_REJECT']);
assert.deepEqual([run('REGION', S('8A'), 'TC_RC_REJECT').code, run('REGION', S('8A'), 'TC_RC_REJECT').tag2], ['8Z', '']);
fails(() => run('DISTRICT', S('8A'), 'TC_RC_REJECT'), 403); fails(() => planAction('REGION', S('8A'), 'TC_RC_REJECT', ''), 400);
fails(() => run('STATE', S('8A'), 'TC_SC_REJECT'), 409);
console.log('Reject / letter rules OK');

{
  const { STATUS, GROUPS, GROUP_SQL } = await import('./statuses.js');
  assert.equal(STATUS['7A'].label, 'Not Joined - Pending Approval'); assert.equal(STATUS['7B'].label, 'Not Joined - Approved by RC');
  assert(!('notjoinedpending' in GROUPS) && !('notjoinedpending' in GROUP_SQL), 'there is no separate Not Joined - Pending group');
  assert.equal(GROUP_SQL.notjoined, `select_status in ('7A','7B')`);
  console.log('Not Joined group OK');
}

assert.deepEqual(availableActions('DISTRICT', S('2A', '3A')).map(a => a.key), ['TC_REQUEST']);
assert.deepEqual(availableActions('DISTRICT', S('8Z')).map(a => a.key), ['TC_REQUEST'], 'a TC can be requested again after a rejection');
assert.deepEqual(availableActions('REGION', S('2A', '3A')).map(a => a.key), []);
assert.deepEqual(availableActions('SUPER_ADMIN', S('2A', '3A')).map(a => a.key), []);

assert.equal(planAction('DISTRICT', S('2A', '3A'), 'TC_REQUEST', 'reason').needsLetter, true);
assert.deepEqual(planAction('DISTRICT', S('2A', '3A'), 'TC_REQUEST', 'reason').letters, ['TC']);
assert.deepEqual(availableActions('DISTRICT', S('2A', '3A'))[0].letters, ['TC']);
assert.deepEqual(planAction('DISTRICT', S('2A'), 'NOT_JOINED', 'x').letters, ['HM', 'STUDENT']);
assert.equal(planAction('REGION', S('8A'), 'TC_RC_APPROVE').needsLetter, false, 'only the DMS request carries a letter');
{
  const { STAGE_KINDS, KINDS } = await import('../common/letters.js');
  assert.deepEqual(STAGE_KINDS.TC_REQUEST, ['TC']); assert.equal(KINDS.TC, 'TC request letter');
  for (const [key, a] of Object.entries((await import('./transitions.js')).ACTIONS)) for (const k of a.letters || []) assert(KINDS[k], `${key}: unknown letter kind ${k}`);
}
console.log('TC request rules OK');

{
  const pwd = { disabilityStatus: true }, plain = { disabilityStatus: false };
  assert.deepEqual(requiredFor(plain), ['WILLING', 'TC', 'COMMUNITY']);
  assert.deepEqual(requiredFor(pwd), ['WILLING', 'TC', 'COMMUNITY', 'PWD'], 'the PWD letter is mandatory for a PWD student only');
  const d = (status) => ({ status });
  assert.equal(summarize({}, requiredFor(plain)).state, 'NOT_SUBMITTED');
  assert.equal(summarize({ WILLING: d('PENDING') }, requiredFor(plain)).state, 'PENDING');
  assert.equal(summarize({ WILLING: d('VERIFIED'), TC: d('VERIFIED') }, requiredFor(plain)).state, 'INCOMPLETE');
  assert.equal(summarize({ WILLING: d('VERIFIED'), TC: d('REJECTED') }, requiredFor(plain)).state, 'REJECTED');
  assert.equal(summarize({ WILLING: d('PENDING'), TC: d('REJECTED') }, requiredFor(plain)).state, 'REJECTED', 'a rejection is not hidden behind a pending document');
  const all = { WILLING: d('VERIFIED'), TC: d('VERIFIED'), COMMUNITY: d('VERIFIED') };
  assert.equal(summarize(all, requiredFor(plain)).state, 'VERIFIED');
  assert.equal(summarize(all, requiredFor(pwd)).state, 'INCOMPLETE', 'a PWD student is not done without the PWD letter');

  const sub = (o = {}) => planSubmit({ code: '3A', student: plain, type: 'TC', doc: undefined, ...o });
  assert.equal(sub().resubmission, false);
  assert.equal(sub({ doc: d('PENDING') }).resubmission, true); assert.equal(sub({ doc: d('REJECTED') }).resubmission, true);
  fails(() => sub({ doc: d('VERIFIED') }), 409);
  fails(() => sub({ code: '2A' }), 409); fails(() => sub({ code: '8A' }), 409);
  fails(() => sub({ type: 'PWD' }), 400); assert.equal(sub({ type: 'PWD', student: pwd }).resubmission, false);
  fails(() => sub({ type: 'AADHAAR' }), 400);

  assert.equal(planReview({ doc: d('PENDING'), decision: 'VERIFIED', remarks: '' }).note, null);
  assert.equal(planReview({ doc: d('PENDING'), decision: 'REJECTED', remarks: ' blurry ' }).note, 'blurry');
  fails(() => planReview({ doc: d('PENDING'), decision: 'REJECTED', remarks: '' }), 400);
  fails(() => planReview({ doc: d('VERIFIED'), decision: 'REJECTED', remarks: 'x' }), 409);
  fails(() => planReview({ doc: d('REJECTED'), decision: 'VERIFIED' }), 409);
  fails(() => planReview({ doc: undefined, decision: 'VERIFIED' }), 404); fails(() => planReview({ doc: d('PENDING'), decision: 'MAYBE' }), 400);
  console.log('Document rules OK');
}

import { buildCells } from './allocation.js';
{
  const seat = (status, ref = null) => ({ newDistrict: 'D', newUdiseCode: '1', classLevel: 9, gender: 'Boy', medium: 'English', community: 'BC', vacancyStatus: status, holderEmis: ref });
  const stu = (emis, code) => ({ emis, newDistcName: 'D', newUdiseCode: '1', gender: 'Boy', medium: 'English', selectedCategory: 'BC', selectStatus: code });
  const seats = [seat('JOINED', 1), seat('RESERVED', 22), seat('VACANT'), seat('VACANT')];
  let [c] = buildCells([stu(22, '2A')], seats, 9);
  assert.deepEqual([c.seats, c.joined, c.reserved, c.vacant, c.held, c.open], [4, 1, 1, 2, 1, 2]);
  [c] = buildCells([stu(22, '2A'), stu(33, '1A')], seats, 9);
  assert.deepEqual([c.held, c.open], [2, 1]);
  [c] = buildCells([stu(44, '2A')], seats, 9);
  assert.equal(c.open, 1);
}
