import fs from 'node:fs/promises';
import path from 'node:path';
import { and, asc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { studentLog } from '../schema/index.js';
import { db } from '../db/index.js';
import { HttpError } from '../common/http.js';
import { likeEsc, sortOf, orderSql, textKey } from '../common/query.js';
import { requireClass, scope, inScope, districtsOf } from '../common/access.js';
import { studentTable, parseClass, norm, pick, logSnapshot } from '../common/studentStore.js';
import { logStudent } from '../common/logs.js';
import { groupSql, joinSeat, releaseSeat, reserveSeat, unreserveSeat, holdSeat, seatTable, allocateSeat, seatCategoriesOf, hasVacantSeat, releasePending, ownSeatForSelection, reconsiderSeat } from '../common/seats.js';
import { reconcileSeatRefs } from '../common/seatRef.js';
import { lockClass, lockDistrict } from '../common/locks.js';
import { uploadFile } from '../common/bucket.js';
import { saveFile, latestFile } from '../common/fileStore.js';
import { getLetter, allLetters, putLetter, KINDS, STAGE_KINDS } from '../common/letters.js';
import { UPLOADS } from '../common/paths.js';
import { STATUS, GROUP_SQL, stateOf, groupOf, seatMove, seatOf, primary, statusColumns, CONVINCED, WAITING_CODES } from '../workflow/statuses.js';
import { planAction, availableActions, nextCodes, assertFresh, VALID_CODES } from '../workflow/transitions.js';

const SIZE = 25;
export const view = (row, cls, role) => {
  const st = stateOf(row);
  const next = role === 'SUPER_ADMIN' ? nextCodes(st).map(c => ({ code: c, label: STATUS[c].label })) : [];
  return { ...norm(row, cls), ...statusColumns(primary(st)), state: { code: st.code, tag2: st.tag2, tag1: st.tag1 }, group: groupOf(st), vacancyRef: seatOf(st) !== 'NONE' ? (String(row.remark2 ?? '').trim() || null) : null, statusCode: primary(st), statusLabel: STATUS[primary(st)]?.label ?? 'Not listed', convinced: row.tag1 === CONVINCED && st.code === '3A', actions: availableActions(role, st), nextStatuses: next };
};

const pickKeys = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k] ?? null]));
export const LIST_FIELDS = ['id', 'emis', 'name', 'district', 'gender', 'medium', 'community', 'orank', 'selectedCategory', 'statusCode', 'statusLabel', 'group', 'admitStatus', 'convinced'];
export const listRow = (row, cls, role, extra = []) => pickKeys(view(row, cls, role), [...LIST_FIELDS, ...extra]);

const LATER_TC_ACTIONS = ['TC_SC_APPROVE', 'TC_SC_REJECT', 'TC_ENROLLMENT_APPROVE', 'TC_ENROLLMENT_REJECT'];
const TC_STEP_NAME = { TC_RC_APPROVE: 'RC', TC_SC_APPROVE: 'SC' };
export async function tcApproversOf(x, cls, row) {
  if (row.emis == null) return [];
  const logs = await x.select({ by: studentLog.updatedBy, tag: studentLog.tag1 }).from(studentLog)
    .where(and(eq(studentLog.class, row.class ?? String(cls)), eq(studentLog.emis, row.emis), inArray(studentLog.tag1, ['TC_REQUEST', 'TC_RC_APPROVE', 'TC_SC_APPROVE'])))
    .orderBy(sql`${studentLog.id} desc`).limit(50);
  const out = [];
  for (const l of logs) { if (l.tag === 'TC_REQUEST') break; out.push({ step: TC_STEP_NAME[l.tag], by: l.by }); }
  return out;
}
export const rcApproverOf = async (x, cls, row) => (await tcApproversOf(x, cls, row)).find(a => a.step === 'RC')?.by ?? null;
const samePersonMsg = steps => `You already approved this TC at the ${steps.join(' and ')} step, so this step must be done by another person.`;
async function tcBlock(x, cls, row, user) {
  const mine = (await tcApproversOf(x, cls, row)).filter(a => a.by === user.username).map(a => a.step);
  return mine.length ? samePersonMsg([...new Set(mine)].reverse()) : null;
}

const U = v => String(v ?? '').trim().toUpperCase();
const districtOf = row => U(row.newDistcName) || U(row.district);

async function betterRankedWaiting(tx, user, cls, row) {
  if (!Number.isInteger(row.orank)) return [];
  const T = studentTable(cls);
  return tx.select({ emis: T.emis, name: T.name, orank: T.orank }).from(T)
    .where(and(scope(user, cls), inArray(T.selectStatus, WAITING_CODES), sql`${T.orank} < ${row.orank}`, sql`upper(trim(${T.gender})) = ${U(row.gender)}`, sql`upper(trim(${T.medium})) = ${U(row.medium)}`))
    .orderBy(asc(T.orank)).limit(5);
}

async function load(tx, user, cls, id, lock = false) {
  const T = studentTable(cls), q = tx.select().from(T).where(eq(T.id, +id || 0));
  const [row] = await (lock ? q.for('update') : q);
  if (!row || !inScope(user, row)) throw new HttpError('Student not found', 404);
  return row;
}

async function commit(tx, user, cls, row, patch) {
  const T = studentTable(cls), [after] = await tx.update(T).set(pick(cls, patch)).where(eq(T.id, row.id)).returning();
  const mv = seatMove(stateOf(row), stateOf(after)), me = norm(after, cls);
  if (mv === 'NONE>RESERVED' || mv === 'PENDING>RESERVED') await reserveSeat(tx, me, cls, user);
  else if (mv === 'PENDING>NONE') await releasePending(tx, me, cls, user);
  else if (mv === 'RESERVED>JOINED' || mv === 'NONE>JOINED') await joinSeat(tx, me, cls, user);
  else if (mv === 'RESERVED>NONE') await unreserveSeat(tx, me, cls, user);
  else if (mv === 'JOINED>RESERVED') await holdSeat(tx, me, cls, user);
  else if (mv === 'JOINED>NONE') await releaseSeat(tx, me, cls, user);
  let cur = after;
  if (mv?.endsWith('>NONE') && 'remark2' in T) [cur = after] = await tx.update(T).set({ remark2: null }).where(eq(T.id, row.id)).returning();
  if (after.newDistcName) {
    await reconcileSeatRefs(tx, seatTable(cls), T, cls, { district: after.newDistcName, udise: after.newUdiseCode });
    [cur = after] = await tx.select().from(T).where(eq(T.id, row.id));
  }
  await logStudent(tx, cls, row, cur, user);
  return cur;
}

export const studentService = {
  async list({ user, query }) {
    const cls = await requireClass(user, parseClass(query.class)), T = studentTable(cls), term = String(query.search || '').trim();
    const g = Object.hasOwn(GROUP_SQL, query.view) ? groupSql(cls, T, query.view) : undefined, page = Math.max(1, parseInt(query.page, 10) || 1);
    const q = term ? or(ilike(T.name, `%${likeEsc(term)}%`), sql`${T.emis}::text like ${likeEsc(term) + '%'}`) : undefined;
    const listOf = v => [...new Set((Array.isArray(v) ? v.join(',') : String(v ?? '')).split(',').map(x => x.trim().toUpperCase().slice(0, 60)).filter(Boolean))].slice(0, 50);
    const norm1 = c => sql`upper(trim(${c}))`;
    const anyOf = (c, vals) => (vals.length ? inArray(norm1(c), vals) : undefined);
    const codes = listOf(query.status).filter(c => Object.hasOwn(STATUS, c)), byCode = codes.length ? inArray(T.selectStatus, codes) : undefined;
    const multi = user.role === 'STATE' || user.role === 'SUPER_ADMIN', byDist = multi ? anyOf(T.district, listOf(query.district)) : undefined;
    const FILTERS = { gender: T.gender, medium: T.medium, community: T.community, seat: T.selectedCategory };
    const byCol = Object.entries(FILTERS).map(([k, c]) => anyOf(c, listOf(query[k])));
    const where = and(scope(user, cls), g, byCode, byDist, q, ...byCol);
    const optionsOf = async c => (await db.selectDistinct({ v: norm1(c) }).from(T).where(and(scope(user, cls), sql`trim(coalesce(${c}, '')) <> ''`))).map(r => r.v).sort();
    const sortable = { emis: T.emis, name: textKey(T.name), district: textKey(T.district), gender: textKey(T.gender), medium: textKey(T.medium), community: textKey(T.community), rank: T.orank, seat: textKey(T.selectedCategory), status: textKey(T.selectStatus) };
    const order = orderSql(sortOf(query, sortable), sortable, [sql`${T.orank} asc nulls last`, asc(T.id)]);
    const [rows, [{ n }], names, ...opts] = await Promise.all([
      db.select().from(T).where(where).orderBy(...order).limit(SIZE).offset((page - 1) * SIZE),
      db.select({ n: sql`count(*)::int` }).from(T).where(where),
      multi ? db.selectDistinct({ d: sql`upper(trim(${T.district}))` }).from(T).where(sql`trim(coalesce(${T.district}, '')) <> ''`) : Promise.resolve(null),
      ...Object.values(FILTERS).map(optionsOf)]);
    const options = Object.fromEntries(Object.keys(FILTERS).map((k, i) => [k, opts[i]]));
    return { rows: rows.map(r => listRow(r, cls, user.role)), total: n, pages: Math.max(1, Math.ceil(n / SIZE)), options, ...(names ? { districts: names.map(r => r.d).sort() } : {}) };
  },
  async getById({ user, params }) {
    const cls = await requireClass(user, parseClass(params.cls)), row = await load(db, user, cls, params.id);
    const logs = row.emis == null || user.role !== 'SUPER_ADMIN' ? [] : await db.select().from(studentLog).where(and(eq(studentLog.class, row.class ?? String(cls)), eq(studentLog.emis, row.emis))).orderBy(sql`${studentLog.id} desc`).limit(50);
    const letters = await allLetters(cls, row.id), v = view(row, cls, user.role);
    const blocked = v.actions?.some(a => LATER_TC_ACTIONS.includes(a.key ?? a)) ? await tcBlock(db, cls, row, user) : null;
    if (blocked) Object.assign(v, { actions: v.actions.filter(a => !LATER_TC_ACTIONS.includes(a.key ?? a)), blockedReason: blocked });
    return { ...v, letters, logs: logs.map(l => ({ id: l.id, before: l.updateStatusBefore, after: l.updateStatusAfter, by: l.updatedBy, at: l.updatedAt, tag: l.tag1, remarks: l.remark1 })) };
  },

  async act({ user, params, body }) {
    const cls = await requireClass(user, parseClass(params.cls));
    const planFor = async (tx, row) => {
      const st = stateOf(row);
      assertFresh(body?.expect, st);
      return planAction(user.role, st, body?.action, body?.remarks);
    };
    const first = await planFor(db, await load(db, user, cls, params.id));
    const saved = [];
    if (first.needsLetter) {
      for (const k of first.letters) if (!body?.letters?.[k]?.fileData) throw new HttpError(`Upload the ${KINDS[k]} (PDF, JPG or PNG, under 3 MB)`);
      for (const k of first.letters) saved.push({ kind: k, ...(await uploadFile(body.letters[k].fileName, body.letters[k].fileData)) });
    }
    await db.transaction(async tx => {
      await lockClass(tx, cls);
      await lockDistrict(tx, cls, districtOf(await load(tx, user, cls, params.id)));
      const row = await load(tx, user, cls, params.id, true);
      const plan = await planFor(tx, row);
      if (LATER_TC_ACTIONS.includes(plan.tag1)) { const blocked = await tcBlock(tx, cls, row, user); if (blocked) throw new HttpError(blocked, 403, { code: 'SAME_APPROVER' }); }
      if (plan.needsLetter && plan.letters.some(k => !saved.some(s => s.kind === k))) throw new HttpError('The student was changed meanwhile. Nothing was applied; open the student again.', 409);
      let seat = {};
      if (plan.tag1 === 'WILLING') {
        if (!body?.confirmRank) {
          const better = await betterRankedWaiting(tx, user, cls, row);
          if (better.length) throw new HttpError(`${better.length === 5 ? '5 or more' : better.length} better-ranked ${row.gender} / ${row.medium} student${better.length > 1 ? 's are' : ' is'} still Waiting: ${better.map(b => `${b.name} (rank ${b.orank})`).join(', ')}.`, 409, { code: 'BETTER_RANK_WAITING', better });
        }
        seat = await ownSeatForSelection(tx, row, cls, districtsOf(user));
      }
      if (plan.tag1 === 'RECONSIDER') seat = { remark2: await reconsiderSeat(tx, row, cls, user), newDistcName: null, newUdiseType: null, newUdiseCode: null, newSchoolName: null };
      const remark1 = plan.remark1 ?? (['8B', '8C', '8D'].includes(plan.after.code) ? row.remark1 : null);
      await commit(tx, user, cls, row, { ...statusColumns(plan.after.code), ...seat, tag2: plan.after.tag2 || null, tag1: plan.tag1, remark1 });
      for (const l of saved) {
        await saveFile(tx, cls, { studentId: row.id, emis: row.emis, group: 'LETTER', type: `${plan.tag1}-${l.kind}`, name: l.name, url: l.url, by: user.username });
        await putLetter(cls, row.id, plan.tag1, l.kind, { fileName: l.name, by: user.username, at: new Date().toISOString() });
      }
    });
    return { ok: true };
  },

  async letter({ user, params, query }) {
    const stage = String(query?.stage || 'NOT_WILLING'), kind = String(query?.kind || (stage === 'NOT_WILLING' ? 'STUDENT' : STAGE_KINDS[stage]?.[0]));
    if (!Object.hasOwn(STAGE_KINDS, stage) || !STAGE_KINDS[stage].includes(kind)) throw new HttpError('Unknown letter');
    const cls = await requireClass(user, parseClass(params.cls)), row = await load(db, user, cls, params.id), l = await getLetter(cls, row.id, stage, kind);
    if (!l) throw new HttpError('This letter has not been uploaded', 404);
    const f = await latestFile(db, cls, row.id, 'LETTER', `${stage}-${kind}`);
    if (f) return { url: f.fileUrl, name: f.fileName };
    return { file: path.join(UPLOADS, l.stored), name: l.fileName };
  },

  async override({ user, params, body }) {
    const cls = await requireClass(user, parseClass(params.cls)), code = String(body?.code ?? ''), note = String(body?.remarks || '').trim();
    if (!VALID_CODES.includes(code)) throw new HttpError('Unknown status code');
    if (!note) throw new HttpError('Remarks are required for a correction');
    await db.transaction(async tx => {
      await lockClass(tx, cls);
      await lockDistrict(tx, cls, districtOf(await load(tx, user, cls, params.id)));
      const row = await load(tx, user, cls, params.id, true);
      const st = stateOf(row);
      assertFresh(body?.expect, st);
      if (!code || !nextCodes(st).includes(code)) throw new HttpError(`Correction can only move this student to the next status: ${nextCodes(st).map(c => STATUS[c].label).join(' or ') || 'none (this is the last status)'}`, 409);
      let seat = {};
      if (['RESERVED', 'JOINED'].includes(seatOf({ code })) && ['NONE', 'PENDING'].includes(seatOf(st)) && !(await hasVacantSeat(tx, row, cls))) {
        const home = districtOf(row);
        seat = (home && await allocateSeat(tx, row, cls, [home])) || null;
        if (!seat) throw new HttpError(`No vacant seat for ${row.name}: ${row.gender} / ${row.medium} / ${seatCategoriesOf(row).join(' or ')} in ${home || 'the student\'s district'}. Add a vacancy for that group in the vacancy table first.`, 409);
        seat.remark2 = null;
      }
      if (seatOf({ code }) === 'PENDING' && seatOf(st) === 'NONE') seat = { remark2: await reconsiderSeat(tx, row, cls, user), newDistcName: null, newUdiseType: null, newUdiseCode: null, newSchoolName: null };
      await commit(tx, user, cls, row, { ...statusColumns(code), ...seat, tag1: 'OVERRIDE', remark1: note, tag2: null });
    });
    return { ok: true };
  },

};
