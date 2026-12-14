import { norm, stateOf, holdsSeat } from './statuses.js';

export const COMMUNITY_ORDER = ['GT-PWD', 'GT', 'BC', 'BCM', 'MBC', 'SC', 'SCA', 'ST'];
const up = v => norm(v).toUpperCase();

export const seatCellKey = (s, cls) => [up(s.newDistrict), up(s.newUdiseCode), +(s.classLevel ?? cls), up(s.gender), up(s.medium), up(s.community)].join('|');
export const studentCellKey = (st, cls) => [up(st.newDistcName), up(st.newUdiseCode), +cls, up(st.gender), up(st.medium), up(st.selectedCategory)].join('|');

export function buildCells(students, seats, cls) {
  const cells = new Map(), reservedFor = new Map();
  for (const r of seats) {
    if (up(r.vacancyStatus) === 'DELETED') continue;
    const k = seatCellKey(r, cls);
    if (!cells.has(k)) cells.set(k, { key: k, newDistrict: r.newDistrict, newUdiseType: r.newUdiseType, newUdiseCode: r.newUdiseCode, newSchoolName: r.newSchoolName,
      gender: r.gender, medium: r.medium, community: r.community, seats: 0, vacant: 0, pending: 0, reserved: 0, joined: 0, held: 0 });
    const c = cells.get(k); c.seats++;
    const v = up(r.vacancyStatus);
    if (v === 'VACANT') c.vacant++;
    else if (v === 'RESERVED' || v === 'PENDING') { c[v === 'PENDING' ? 'pending' : 'reserved']++; (reservedFor.get(k) ?? reservedFor.set(k, new Set()).get(k)).add(r.holderEmis ?? 'ref:' + up(r.seatRef)); }
    else c.joined++;
  }
  const heldOwn = new Map();
  for (const st of students) if (holdsSeat(stateOf(st))) {
    const k = studentCellKey(st, cls), c = cells.get(k);
    if (c) { c.held++; if (reservedFor.get(k)?.has(st.emis) || (norm(st.remark2) && reservedFor.get(k)?.has('ref:' + up(st.remark2)))) heldOwn.set(k, (heldOwn.get(k) ?? 0) + 1); }
  }
  const ordered = [...cells.values()].sort((a, b) => up(a.newDistrict).localeCompare(up(b.newDistrict)) || up(a.newUdiseCode).localeCompare(up(b.newUdiseCode))
    || up(a.gender).localeCompare(up(b.gender)) || up(a.medium).localeCompare(up(b.medium)) || COMMUNITY_ORDER.indexOf(up(a.community)) - COMMUNITY_ORDER.indexOf(up(b.community)));
  for (const c of ordered) c.open = Math.max(0, c.vacant - (c.held - (heldOwn.get(c.key) ?? 0)));
  return ordered;
}
