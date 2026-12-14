export const CODE = {
  '1A': 'Waiting', '1B': 'Waiting (Reconsidered)', '2A': 'Selected', '3A': 'Joined by HM', '6A': 'Not Willing',
  '7A': 'Not Joined - Pending Approval', '7B': 'Not Joined - Approved by RC',
  '8A': 'TC-Waiting', '8B': 'TC Approved by RC', '8C': 'TC Approved by SC', '8D': 'TC Approved by Enrollment', '8Z': 'TC Rejected',
};
export const ALL_CODES = ['', '1A', '1B', '2A', '3A', '6A', '7A', '7B', '8A', '8B', '8C', '8D', '8Z'];
export const stageOf = c => CODE[c] || c || 'start';
export const admitOf = r => (r.statusCode ? CODE[r.statusCode] : r.admitStatus) || '—';

export const GROUP_CLASS_TONE = { PENDING: 'warn', Selected: 'info', NotAdmitted: 'bad', Admitted: 'ok', TCIssued: 'tc' };
export const GROUP_CLASS = { waiting: 'PENDING', selected: 'Selected', notwilling: 'NotAdmitted', joined: 'Admitted', notjoined: 'NotAdmitted', tc: 'TCIssued' };

export const GROUPS = [
  ['waiting', 'Waiting', '#c08a1e', 'clock'], ['selected', 'Selected', '#2f6a9e', 'star'],
  ['joined', 'Joined', '#2a7d5f', 'ok'], ['notwilling', 'Not Willing', '#b84a4a', 'no'], ['notjoined', 'Not Joined', '#d08a45', 'no'], ['tc', 'TC', '#5b5f97', 'doc'],
];

export const DMS_GROUPS = GROUPS.map(g => (g[0] === 'waiting' ? ['waiting', 'Pending', g[2], g[3]] : g));
export const groupsFor = user => (user.role === 'DISTRICT' ? DMS_GROUPS : GROUPS);

const noTc = list => list.filter(([k]) => k !== 'tc');
export const DMS_TABS = [['all', 'All'], ...noTc(DMS_GROUPS).map(([k, l]) => [k, l])];
export const TABS = [['all', 'All'], ...noTc(GROUPS).map(([k, l]) => [k, l])];
export const tabsFor = user => (user.role === 'DISTRICT' ? DMS_TABS : TABS);

export const LETTER_KINDS = { HM: 'HM letter', STUDENT: 'Student unwilling letter', TC: 'TC request letter' };

export const SEAT_TAG = { PENDING: ['Pending', 'warn'], SELECTED: ['Selected', 'info'], JOINED: ['Joined', 'ok'], VACANT: ['Vacant', 'outline'] };
export const TC_STAGE = { JOINED: ['Joined · TC not requested', 'ok'], REGION: ['Waiting for the RC', 'warn'], STATE: ['Approved by RC, waiting for the SC', 'info'],
  ENROLLMENT: ['Approved by SC, waiting for Enrollment', 'info'], DONE: ['TC Approved by Enrollment', 'tc'], REJECTED: ['TC Rejected', 'bad'] };
export const TC_TABS = [['', 'All'], ['JOINED', 'Joined'], ['REGION', 'Waiting for RC'], ['STATE', 'Waiting for SC'], ['ENROLLMENT', 'Waiting for Enrollment'], ['DONE', 'Approved'], ['REJECTED', 'Rejected']];

export const DOC_NAMES = { WILLING: 'Willing letter', TC: 'Transfer Certificate (TC)', COMMUNITY: 'Community certificate', PWD: 'PWD letter' };
export const DOC_SHORT = { WILLING: 'Willing letter', TC: 'TC', COMMUNITY: 'Community', PWD: 'PWD letter' };
export const DOC_STATUS = { VERIFIED: ['Verified', 'ok'], PENDING: ['Awaiting verification', 'warn'], REJECTED: ['Rejected', 'bad'] };
export const DOC_STATES = { VERIFIED: ['Verified', 'ok'], PENDING: ['Awaiting verification', 'warn'], REJECTED: ['Rejected - resubmit', 'bad'], INCOMPLETE: ['Incomplete', 'neutral'], NOT_SUBMITTED: ['Not submitted', 'neutral'] };
export const DOC_TABS = [['', 'All'], ['NOT_SUBMITTED', 'Not submitted'], ['PENDING', 'Awaiting verification'], ['REJECTED', 'Rejected'], ['VERIFIED', 'Verified']];

export const displayName = user => (user?.name || '').trim() || user?.username || '';
export const ROLE_NAME = { SUPER_ADMIN: 'ENROLLMENT (SUPER ADMIN)', STATE: 'STATE COORDINATOR (SC)', REGION: 'REGIONAL COORDINATOR (RC)', DISTRICT: 'HM / DMS (DISTRICT)' };
export const scopeOf = user => (['SUPER_ADMIN', 'STATE'].includes(user.role) ? 'All districts' : (user.region || user.district || '—').split(',').map(x => x.trim()).filter(Boolean).join(', '));

export const classesFor = user => (user.role === 'SUPER_ADMIN' ? [9, 10] : (user.classes || []).filter(c => [9, 10].includes(c)));
export const firstClass = user => classesFor(user)[0] || 9;
