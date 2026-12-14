import http from 'node:http';
import { startTestDb } from './testDb.js';

const stop = await startTestDb();
const files = http.createServer((req, res) => {
  if (req.method === 'GET') { const ext = new URL(req.url, 'http://x').searchParams.get('extension'); res.end(JSON.stringify({ url: `http://127.0.0.1:${files.address().port}/b/${Date.now()}${Math.random().toString(36).slice(2)}.${ext}` })); return; }
  req.resume(); req.on('end', () => res.end('ok'));
});
await new Promise(r => files.listen(0, '127.0.0.1', r));
process.env.PRESIGN_API_URL = `http://127.0.0.1:${files.address().port}/presign`;
process.env.CLOUDFRONT_URL = 'https://files.test.invalid';

const { db, students9th: T, vacancies9th: V, access } = await import('../src/db/index.js');
const { eq } = await import('drizzle-orm');
const { studentService } = await import('../src/services/student.service.js');
const { kid, addStudents, addSeats, settle } = await import('./seed.js');
const { STATUS } = await import('../src/workflow/statuses.js');

const results = [];
let where = '';
const check = (rule, expected, actual, same = (a, b) => String(a) === String(b)) => {
  const ok = same(expected, actual);
  results.push({ where, rule, expected: String(expected), actual: String(actual), ok });
  console.log(`  ${ok ? 'MATCH   ' : 'MISMATCH'}  ${rule}  (document: ${expected}; portal: ${actual})`);
};
const stage = t => { where = t; console.log('\n' + t); };

const admin = { role: 'SUPER_ADMIN', username: 'enrollment' };
const hm = { role: 'DISTRICT', username: '9000000001', district: 'CUDDALORE' };
const rc = { role: 'REGION', username: 'rc1', region: 'CUDDALORE' };
const sc = { role: 'STATE', username: 'sc1' };
await db.insert(access).values([hm, rc, sc].map(u => ({ user: u.username, classLevel: '9', tag: 'ACTIVE' })));

const stu = async emis => (await db.select().from(T).where(eq(T.emis, emis)))[0];
const seatOf = async emis => { const [r] = await db.select().from(V).where(eq(V.vacancyRefNo, emis)); return r ? r.vacancyStatus : 'Vacant (no seat tied to the student)'; };
const refOf = async emis => (await stu(emis)).remark2 || '(none)';
const pdf = { fileName: 'l.pdf', fileData: Buffer.from('%PDF-1.4 letter').toString('base64') };
const actionsFor = async (user, emis) => (await studentService.getById({ user, params: { cls: 9, id: (await stu(emis)).id } })).actions.map(a => a.key);
async function act(user, emis, action, body = {}) {
  const s = await stu(emis);
  try { await studentService.act({ user, params: { cls: 9, id: s.id }, body: { action, expect: { code: s.selectStatus ?? '', tag2: s.tag2 ?? '' }, confirmRank: true, ...body } }); return 'done'; }
  catch (e) { return `refused: ${e.message}`; }
}
const seatIs = want => (exp, act) => (want === 'Selected' ? act === 'RESERVED' : want === 'Joined' ? act === 'JOINED' : want === 'Pending' ? act === 'PENDING' : String(act).startsWith('Vacant'));
const statusIs = (exp, act) => String(act) === String(exp);

await addSeats(9, 6);
await addStudents(9, [2001, 2002, 2003, 2004, 2005, 2006].map((e, i) => kid(e, i + 1)));
await settle(9);

stage('Status codes (note under the table)');
{
  const doc = { '1A': 'Waiting', '1B': 'Waiting (Not Willing on DMS request)', '2A': 'Selected', '3A': 'Joined by HM', '6A': 'Not Willing', '7A': 'Not Joined - Pending Approval', '7B': 'Approved by RC',
    '8A': 'TC-Waiting', '8B': 'TC Approved by RC', '8C': 'TC Approved by SC', '8D': 'TC Approved by Enrollment', '8Z': 'TC Rejected' };
  for (const [code, label] of Object.entries(doc)) check(`status ${code} exists`, `${code} ${label}`, STATUS[code] ? `${code} ${STATUS[code].label}` : `${code} does not exist`, (e, a) => !a.endsWith('does not exist'));
  for (const code of Object.keys(STATUS).filter(c => !doc[c])) check(`status ${code} is in the document`, 'not in the document', `${code} ${STATUS[code].label} exists in the portal`, () => false);
}

stage('Possibility 1 — Pending → Selected → Joined');
{
  const e = 2001;
  check('Stage 1: M = 1A', '1A', (await stu(e)).selectStatus, statusIs);
  check('Stage 1: M-Ref No assigned', 'a reference number', await refOf(e), (x, a) => a !== '(none)');
  check('Stage 1: V = Pending, EMIS on the seat (document row 1 writes "Vacant"; Pending as instructed: Vacant is only a seat nobody is on)', 'Pending', await seatOf(e), seatIs('Pending'));
  check('Stage 2: HM can mark Selected', 'done', await act(hm, e, 'WILLING'));
  check('Stage 2: M = 2A', '2A', (await stu(e)).selectStatus, statusIs);
  check('Stage 2: V = Selected', 'Selected', await seatOf(e), seatIs('Selected'));
  check('Stage 3: HM can mark Joined', 'done', await act(hm, e, 'JOINED_HM'));
  check('Stage 3: M = 3A', '3A', (await stu(e)).selectStatus, statusIs);
  check('Stage 3: V = Joined, EMIS posted', 'Joined with EMIS 2001', await seatOf(e), seatIs('Joined'));
}

stage('Possibility 2 — Pending → Not Willing (and the request raised again)');
{
  const e = 2002;
  check('Stage 1: M = 1A', '1A', (await stu(e)).selectStatus, statusIs);
  check('Stage 1: M-Ref No assigned', 'a reference number', await refOf(e), (x, a) => a !== '(none)');
  const [held] = await db.select().from(V).where(eq(V.vacancyRefNo, e));
  check('Stage 1: V = Pending, EMIS on the seat', 'Pending', held ? held.vacancyStatus : 'no seat', seatIs('Pending'));
  check('Stage 2: HM can mark Not Willing (letters + remarks)', 'done', await act(hm, e, 'NOT_WILLING', { remarks: 'Parents not willing', letters: { HM: pdf, STUDENT: pdf } }));
  check('Stage 2: M = 6A', '6A', (await stu(e)).selectStatus, statusIs);
  check('Stage 2: M-Ref removed', '(none)', await refOf(e));
  const [after] = held ? await db.select().from(V).where(eq(V.id, held.id)) : [];
  check('Stage 2: V = Vacant (the same seat, nobody on it)', 'VACANT, no EMIS', after ? `${after.vacancyStatus}${after.vacancyRefNo == null ? ', no EMIS' : ', EMIS ' + after.vacancyRefNo}` : 'no seat');
  check('Request raised again (reconsideration) is possible', 'done', await act(hm, e, 'RECONSIDER', { remarks: 'Parents agreed now' }));
  check('After reconsideration: M-Select status blank', '(blank)', (await stu(e)).selectStatus || '(blank)');
}

stage('Possibility 3 — Selected → Not Joined (RC approves / RC rejects)');
{
  const a = 2003, r = 2004;
  for (const e of [a, r]) { await act(hm, e, 'WILLING'); }
  check('Stage 1: M = 2A, V = Selected', '2A / Selected', `${(await stu(a)).selectStatus} / ${await seatOf(a)}`, (x, y) => y === '2A / RESERVED');
  check('Stage 2: HM can mark Not Joined (letters + remarks)', 'done', await act(hm, a, 'NOT_JOINED', { remarks: 'Did not report', letters: { HM: pdf, STUDENT: pdf } }));
  check('Stage 2: M = 7A', '7A', (await stu(a)).selectStatus, statusIs);
  check('Stage 2: V stays Selected', 'Selected', await seatOf(a), seatIs('Selected'));
  check('Stage 3 (RC approves): RC can approve', 'done', await act(rc, a, 'RC_APPROVE_NOT_JOINED', { remarks: 'Verified' }));
  check('Stage 3 (RC approves): M = 7B', '7B', (await stu(a)).selectStatus, statusIs);
  check('Stage 3 (RC approves): V = Vacant', 'Vacant', await seatOf(a), seatIs('Vacant'));
  check('Stage 3 (RC approves): M-Ref removed', '(none)', await refOf(a));

  await act(hm, r, 'NOT_JOINED', { remarks: 'Did not report', letters: { HM: pdf, STUDENT: pdf } });
  check('Stage 3 (RC rejects): RC can reject', 'done', await act(rc, r, 'RC_REJECT_NOT_JOINED', { remarks: 'Student will join' }));
  check('Stage 3 (RC rejects): M back to 2A', '2A', (await stu(r)).selectStatus, statusIs);
  check('Stage 3 (RC rejects): V = Selected', 'Selected', await seatOf(r), seatIs('Selected'));
  const extra = (await actionsFor(rc, a)).length + 0;
  void extra;
}

stage('Possibility 4 — Joined → TC: RC → SC → Enrollment');
{
  const e = 2001;
  check('Stage 4: HM can request a TC (letter + remarks)', 'done', await act(hm, e, 'TC_REQUEST', { remarks: 'Family moving', letters: { TC: pdf } }));
  check('Stage 4: M = 8A', '8A', (await stu(e)).selectStatus, statusIs);
  check('RC approval possible', 'done', await act(rc, e, 'TC_RC_APPROVE'));
  check('After RC approval: M = 8B', '8B', (await stu(e)).selectStatus, statusIs);
  const scAction = (await actionsFor(sc, e)).find(k => /APPROVE/.test(k));
  check('SC approval possible', 'done', scAction ? await act(sc, e, scAction) : 'no SC approval step');
  check('After SC approval: M = 8C', '8C', (await stu(e)).selectStatus, statusIs);
  const enAction = (await actionsFor(admin, e)).find(k => /APPROVE/.test(k));
  check('Enrollment approval possible', 'done', enAction ? await act(admin, e, enAction) : `no Enrollment approval step (status is already ${(await stu(e)).selectStatus})`);
  check('Final after all approvals: M = 8D', '8D', (await stu(e)).selectStatus, statusIs);
  check('Final: V = Vacant, EMIS entry removed', 'Vacant', await seatOf(e), seatIs('Vacant'));
  check('Final: Ref No removed', '(none)', await refOf(e));

  for (const [who, user, prep] of [['RC', rc, []], ['SC', sc, [[rc, 'TC_RC_APPROVE']]]]) {
    const x = who === 'RC' ? 2005 : 2006;
    await act(hm, x, 'WILLING'); await act(hm, x, 'JOINED_HM'); await act(hm, x, 'TC_REQUEST', { remarks: 'Moving', letters: { TC: pdf } });
    for (const [u, k] of prep) await act(u, x, k);
    const rej = (await actionsFor(user, x)).find(k => /REJECT/.test(k));
    check(`${who} rejection possible`, 'done', rej ? await act(user, x, rej, { remarks: 'Not eligible' }) : `no ${who} rejection step`);
    check(`After ${who} rejection: M = 8Z`, '8Z', (await stu(x)).selectStatus, statusIs);
  }
}

stage('Vacant is only a seat nobody is on');
{
  const all = await db.select().from(V);
  const wrong = all.filter(r => r.vacancyStatus === 'VACANT' && r.vacancyRefNo != null);
  check('every Vacant seat has no EMIS on it', '0 Vacant seats with an EMIS', `${wrong.length} Vacant seats with an EMIS`, (x, a) => a.startsWith('0 '));
  const statuses = [...new Set(all.map(r => r.vacancyStatus))].sort().join(', ');
  check('seat statuses used', 'only VACANT, PENDING, RESERVED, JOINED', statuses, (x, a) => a.split(', ').every(v => ['VACANT', 'PENDING', 'RESERVED', 'JOINED'].includes(v)));
}

const bad = results.filter(r => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} rules match the document; ${bad.length} do not.`);
if (bad.length) { console.log('\nMismatches:'); for (const r of bad) console.log(`  - [${r.where}] ${r.rule}: document ${r.expected} | portal ${r.actual}`); }
files.close();
await stop();
process.exitCode = bad.length ? 1 : 0;
