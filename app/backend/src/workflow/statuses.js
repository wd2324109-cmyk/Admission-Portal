export const STATUS = {
  '1A': { label: 'Waiting', note: 'On the selection list, waiting for the HM to mark Selected or Not Willing' },
  '1B': { label: 'Waiting (Reconsidered)', note: 'Waiting again after Not Willing or Not Joined, on the HM request; a matching vacant seat was allocated' },
  '2A': { label: 'Selected', note: 'Student is willing; the seat is held for the student' },
  '3A': { label: 'Joined by HM', note: 'Relieved and joined; the EMIS is posted on the seat' },
  '6A': { label: 'Not Willing', note: 'Student is not willing (letters uploaded); the seat reference is removed' },
  '7A': { label: 'Not Joined - Pending Approval', note: 'HM reported the student did not join; waiting for the Regional Coordinator' },
  '7B': { label: 'Not Joined - Approved by RC', note: 'Regional Coordinator approved the non-joining; the seat is vacant again' },
  '8A': { label: 'TC-Waiting', note: 'TC requested by the HM, waiting for the Regional Coordinator' },
  '8B': { label: 'TC Approved by RC', note: 'Waiting for the State Coordinator' },
  '8C': { label: 'TC Approved by SC', note: 'Waiting for Enrollment' },
  '8D': { label: 'TC Approved by Enrollment', note: 'TC issued: the seat is vacant and the EMIS entry removed' },
  '8Z': { label: 'TC Rejected', note: 'The TC request was rejected; the student stays at the school' },
};
export const norm = v => String(v ?? '').trim();

export const stateOf = row => ({ code: norm(row.selectStatus), tag2: norm(row.tag2) });

export const primary = s => s.code;

export const statusColumns = code => ({ selectStatus: code || null, admitStatus: code ? (STATUS[code]?.label ?? code) : null });

export const WAITING_CODES = ['1A', '1B'];
export const JOINED_CODES = ['3A', '8A', '8B', '8C', '8Z'];
export const TC_CODES = ['8A', '8B', '8C', '8D', '8Z'];
export const joinsSeat = s => JOINED_CODES.includes(s.code);

export const holdsSeat = s => [...WAITING_CODES, '2A', '7A'].includes(s.code);

export const RESERVE_CODES = ['2A', '7A'];
export const reservesSeat = s => RESERVE_CODES.includes(s.code);
export const seatOf = s => (joinsSeat(s) ? 'JOINED' : reservesSeat(s) ? 'RESERVED' : WAITING_CODES.includes(s.code) ? 'PENDING' : 'NONE');
export const seatMove = (before, after) => { const a = seatOf(before), b = seatOf(after); return a === b ? null : `${a}>${b}`; };
export const CONVINCED = 'CONVINCED_TO_JOIN';

export const GROUPS = {
  notlisted: s => !s.code,
  waiting: s => WAITING_CODES.includes(s.code),
  selected: s => s.code === '2A',
  notwilling: s => s.code === '6A',
  joined: s => s.code === '3A',
  notjoined: s => ['7A', '7B'].includes(s.code),
  tc: s => TC_CODES.includes(s.code),
};
export const groupOf = s => Object.keys(GROUPS).find(g => GROUPS[g](s)) || 'notlisted';

const list = codes => codes.map(c => `'${c}'`).join(',');
export const GROUP_SQL = {
  notlisted: `coalesce(select_status,'') = ''`,
  waiting: `select_status in (${list(WAITING_CODES)})`,
  selected: `select_status = '2A'`,
  notwilling: `select_status = '6A'`,
  joined: `select_status = '3A'`,
  notjoined: `select_status in ('7A','7B')`,
  tc: `select_status in (${list(TC_CODES)})`,
};
