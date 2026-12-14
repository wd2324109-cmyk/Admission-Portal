import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { studentLog } from '../schema/index.js';
import { db } from '../db/index.js';
import { requireClass, scope } from '../common/access.js';
import { studentTable, parseClass } from '../common/studentStore.js';
import { likeEsc, sortOf, orderSql, textKey } from '../common/query.js';
import { listRow } from './student.service.js';
import { TC_CODES } from '../workflow/statuses.js';

const SIZE = 25;

export const TC_STAGE_SQL = {
  JOINED: `select_status = '3A'`,
  REGION: `select_status = '8A'`,
  STATE: `select_status = '8B'`,
  ENROLLMENT: `select_status = '8C'`,
  DONE: `select_status = '8D'`,
  REJECTED: `select_status = '8Z'`,
};
const STAGE_OF = { '8A': 'REGION', '8B': 'STATE', '8C': 'ENROLLMENT', '8D': 'DONE', '8Z': 'REJECTED' };
export const tcStageOf = r => STAGE_OF[r.selectStatus] || 'JOINED';

export const tcService = {
  async list({ user, query }) {
    const cls = await requireClass(user, parseClass(query.class)), T = studentTable(cls), term = String(query.search || '').trim();
    const page = Math.max(1, parseInt(query.page, 10) || 1), stage = String(query.stage || '').toUpperCase();
    const any = sql.raw(`(${Object.values(TC_STAGE_SQL).join(' or ')})`);
    const st = Object.hasOwn(TC_STAGE_SQL, stage) ? sql.raw(TC_STAGE_SQL[stage]) : any;
    const q = term ? or(ilike(T.name, `%${likeEsc(term)}%`), sql`${T.emis}::text like ${likeEsc(term) + '%'}`) : undefined;
    const where = and(scope(user, cls), st, q);
    const sortable = { emis: T.emis, name: textKey(T.name), district: textKey(T.district), school: textKey(sql`coalesce(${T.newSchoolName}, ${T.schoolname})`), reason: textKey(T.remark1), stage: textKey(T.selectStatus) };
    const order = orderSql(sortOf(query, sortable), sortable, [sql`${T.orank} asc nulls last`, asc(T.id)]);
    const [rows, [{ n }]] = await Promise.all([
      db.select().from(T).where(where).orderBy(...order).limit(SIZE).offset((page - 1) * SIZE),
      db.select({ n: sql`count(*)::int` }).from(T).where(where)]);
    const inTc = r => TC_CODES.includes(r.selectStatus);
    const lost = rows.filter(r => inTc(r) && !String(r.remark1 ?? '').trim() && r.emis != null).map(r => r.emis), asked = new Map();
    if (lost.length) {
      const logs = await db.select({ emis: studentLog.emis, remark: studentLog.remark1 }).from(studentLog)
        .where(and(eq(studentLog.class, String(cls)), eq(studentLog.tag1, 'TC_REQUEST'), inArray(studentLog.emis, lost))).orderBy(desc(studentLog.id));
      for (const l of logs) if (!asked.has(l.emis) && l.remark) asked.set(l.emis, l.remark);
    }
    return { rows: rows.map(r => ({ ...listRow(r, cls, user.role, ['schoolname', 'newSchoolName']), tcStage: tcStageOf(r), reason: inTc(r) ? (String(r.remark1 ?? '').trim() || asked.get(r.emis) || null) : null })), total: n, pages: Math.max(1, Math.ceil(n / SIZE)) };
  },
};
