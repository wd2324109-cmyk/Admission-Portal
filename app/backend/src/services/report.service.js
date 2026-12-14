import { and, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { HttpError } from '../common/http.js';
import { requireClass, scope, seatScope } from '../common/access.js';
import { studentTable, parseClass } from '../common/studentStore.js';
import { seatTable } from '../common/seats.js';
import { writeSheet } from '../common/excel.js';
import { dobText } from '../common/dates.js';
import { STATUS } from '../workflow/statuses.js';

const PREVIEW = 300, LIST_MAX = 50000;
const up = c => sql`upper(trim(${c}))`;
const listOf = v => [...new Set((Array.isArray(v) ? v.join(',') : String(v ?? '')).split(',').map(x => x.trim().toUpperCase().slice(0, 60)).filter(Boolean))].slice(0, 100);
const anyOf = (c, vals) => (vals.length ? inArray(up(c), vals) : undefined);
const statusLabel = c => (c ? STATUS[c]?.label ?? c : 'Not listed');

const STUDENT_DIMS = T => ({
  district: { label: 'District', col: T.district }, school: { label: 'School (allotted)', col: T.newSchoolName },
  gender: { label: 'Gender', col: T.gender }, medium: { label: 'Medium', col: T.medium }, community: { label: 'Community', col: T.community },
  seat: { label: 'Seat category', col: T.selectedCategory }, status: { label: 'Status', col: T.selectStatus, show: statusLabel },
});
const SEAT_DIMS = V => ({
  district: { label: 'District', col: V.newDistrict }, school: { label: 'School', col: V.newSchoolName },
  gender: { label: 'Gender', col: V.gender }, medium: { label: 'Medium', col: V.medium }, community: { label: 'Community', col: V.community },
  status: { label: 'Seat status', col: V.vacancyStatus },
});
const LIST_COLUMNS = {
  emis: 'EMIS', name: 'Name', dob: 'Date of birth', gender: 'Gender', medium: 'Medium', community: 'Community', district: 'District',
  schoolname: 'Current school', orank: 'Rank', selectedCategory: 'Seat category', status: 'Status', newDistcName: 'Allotted district',
  newSchoolName: 'Allotted school', remark2: 'Seat reference', fatherName: "Father's name", motherName: "Mother's name", phone: 'Phone',
  address: 'Address', pincode: 'Pincode', disabilityStatus: 'PWD', remark1: 'Remarks',
};

function studentWhere(user, cls, T, q) {
  const codes = listOf(q.status).map(c => (c === 'NONE' ? '' : c)).filter(c => c === '' || Object.hasOwn(STATUS, c));
  return and(scope(user, cls), anyOf(T.district, listOf(q.district)), anyOf(T.gender, listOf(q.gender)), anyOf(T.medium, listOf(q.medium)),
    anyOf(T.community, listOf(q.community)), anyOf(T.selectedCategory, listOf(q.seat)), codes.length ? inArray(sql`coalesce(trim(${T.selectStatus}), '')`, codes) : undefined);
}
function seatWhere(user, V, q) {
  return and(seatScope(user, V), anyOf(V.newDistrict, listOf(q.district)), anyOf(V.gender, listOf(q.gender)), anyOf(V.medium, listOf(q.medium)),
    anyOf(V.community, listOf(q.community)), anyOf(V.vacancyStatus, listOf(q.seatStatus)));
}

async function summary(T, where, dims, q) {
  const rowKey = String(q.rows || 'district'), colKey = String(q.cols || '');
  const R = dims[rowKey]; if (!R) throw new HttpError('Choose what the rows are');
  const C = colKey ? dims[colKey] : null; if (colKey && !C) throw new HttpError('Choose what the columns are');
  if (C && colKey === rowKey) throw new HttpError('Rows and columns must be different');
  const data = await db.select({ r: sql`coalesce(nullif(${up(R.col)}, ''), '')`, c: C ? sql`coalesce(nullif(${up(C.col)}, ''), '')` : sql`''`, n: sql`count(*)::int` })
    .from(T).where(where).groupBy(sql`1`, sql`2`);
  const show = (d, v) => (d.show ? d.show(v) : v || '(blank)');
  const colVals = C ? [...new Set(data.map(d => d.c))].sort() : [];
  const header = [R.label, ...colVals.map(v => show(C, v)), 'Total'];
  const byRow = new Map();
  for (const d of data) { const m = byRow.get(d.r) || new Map(); m.set(d.c, (m.get(d.c) || 0) + d.n); byRow.set(d.r, m); }
  const rows = [...byRow].sort(([a], [b]) => String(a).localeCompare(String(b))).map(([r, m]) => {
    const cells = C ? colVals.map(v => m.get(v) || 0) : [];
    return [show(R, r), ...cells, [...m.values()].reduce((a, b) => a + b, 0)];
  });
  const totals = ['Total', ...colVals.map((_, i) => rows.reduce((a, r) => a + r[i + 1], 0)), rows.reduce((a, r) => a + r[r.length - 1], 0)];
  return { header, rows, totals, count: totals[totals.length - 1] };
}

async function build({ user, query: q }) {
  const subject = q.subject === 'seats' ? 'seats' : 'students', layout = subject === 'seats' || q.layout !== 'list' ? 'summary' : 'list';
  const cls = await requireClass(user, parseClass(q.class));
  const title = `${subject === 'seats' ? 'Seats' : 'Students'} · Class ${cls}`;
  if (subject === 'seats') {
    const V = seatTable(cls);
    return { title, layout, ...(await summary(V, seatWhere(user, V, q), SEAT_DIMS(V), q)) };
  }
  const T = studentTable(cls), where = studentWhere(user, cls, T, q);
  if (layout === 'summary') return { title, layout, ...(await summary(T, where, STUDENT_DIMS(T), q)) };
  const keys = listOf(q.columns).map(k => Object.keys(LIST_COLUMNS).find(c => c.toUpperCase() === k)).filter(k => k && (k === 'status' || k in T));
  const cols = keys.length ? keys : ['emis', 'name', 'district', 'gender', 'medium', 'community', 'orank', 'selectedCategory', 'status'];
  const rows = await db.select().from(T).where(where).orderBy(sql`${T.district}`, sql`${T.orank} asc nulls last`, sql`${T.id}`).limit(LIST_MAX);
  const val = (r, k) => (k === 'status' ? statusLabel(String(r.selectStatus ?? '').trim()) : k === 'dob' ? dobText(r.dob) : k === 'disabilityStatus' ? (r.disabilityStatus ? 'Yes' : 'No') : r[k] ?? '');
  return { title, layout, header: cols.map(k => LIST_COLUMNS[k]), rows: rows.map(r => cols.map(k => val(r, k))), count: rows.length, capped: rows.length === LIST_MAX };
}

export const reportService = {
  options: async () => ({ studentDims: Object.entries(STUDENT_DIMS(studentTable(9))).map(([k, d]) => [k, d.label]), seatDims: Object.entries(SEAT_DIMS(seatTable(9))).map(([k, d]) => [k, d.label]),
    columns: Object.entries(LIST_COLUMNS), statuses: [...Object.entries(STATUS).map(([c, s]) => [c, s.label])] }),
  async run(ctx) {
    const r = await build(ctx);
    return { ...r, rows: r.rows.slice(0, PREVIEW), shown: Math.min(r.rows.length, PREVIEW), totalRows: r.rows.length };
  },
  async excel(ctx) {
    const r = await build(ctx);
    const all = [...r.rows, ...(r.totals ? [r.totals] : [])].map(row => Object.fromEntries(r.header.map((h, i) => [h, row[i]])));
    const name = r.title.replace(/[^\w]+/g, '_').replace(/_+$/, '');
    return { buffer: await writeSheet(all, 'Report'), filename: `${name}_${new Date().toISOString().slice(0, 10)}.xlsx` };
  },
};
