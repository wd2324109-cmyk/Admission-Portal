import { HttpError } from '../common/http.js';
import { STATUS, WAITING_CODES } from './statuses.js';

const HM = ['DISTRICT'], RC = ['REGION', 'SUPER_ADMIN'], SC = ['STATE', 'SUPER_ADMIN'], ENROLLMENT = ['SUPER_ADMIN'];

const TWO_LETTERS = ['HM', 'STUDENT'], TC_LETTER = ['TC'];
const waiting = s => WAITING_CODES.includes(s.code);

export const ACTIONS = {
  WILLING:     { label: 'Selected', roles: HM, from: waiting, to: { code: '2A' } },
  NOT_WILLING: { label: 'Not Willing', roles: HM, from: waiting, to: { code: '6A' }, needsRemarks: true, letters: TWO_LETTERS },
  RECONSIDER:  { label: 'Request reconsideration', roles: HM, from: s => ['6A', '7B'].includes(s.code), to: { code: '1B', tag2: '' }, needsRemarks: true },

  JOINED_HM:   { label: 'Joined', roles: HM, from: s => s.code === '2A', to: { code: '3A' } },
  NOT_JOINED:  { label: 'Not Joined', roles: HM, from: s => s.code === '2A', to: { code: '7A' }, needsRemarks: true, letters: TWO_LETTERS },
  RC_APPROVE_NOT_JOINED: { label: 'Approve Not Joined', roles: RC, from: s => s.code === '7A', to: { code: '7B' }, needsRemarks: true },
  RC_REJECT_NOT_JOINED: { label: 'Reject Not Joined', roles: RC, from: s => s.code === '7A', to: { code: '2A' }, needsRemarks: true },

  TC_REQUEST:   { label: 'Request TC', roles: HM, from: s => ['3A', '8Z'].includes(s.code), to: { code: '8A', tag2: '' }, needsRemarks: true, letters: TC_LETTER },
  TC_RC_APPROVE: { label: 'Approve TC (RC)', roles: RC, from: s => s.code === '8A', to: { code: '8B', tag2: '' } },
  TC_RC_REJECT:  { label: 'Reject TC (RC)', roles: RC, from: s => s.code === '8A', to: { code: '8Z', tag2: '' }, needsRemarks: true },
  TC_SC_APPROVE: { label: 'Approve TC (SC)', roles: SC, from: s => s.code === '8B', to: { code: '8C', tag2: '' } },
  TC_SC_REJECT:  { label: 'Reject TC (SC)', roles: SC, from: s => s.code === '8B', to: { code: '8Z', tag2: '' }, needsRemarks: true },
  TC_ENROLLMENT_APPROVE: { label: 'Approve TC (Enrollment)', roles: ENROLLMENT, from: s => s.code === '8C', to: { code: '8D', tag2: '' } },
  TC_ENROLLMENT_REJECT:  { label: 'Reject TC (Enrollment)', roles: ENROLLMENT, from: s => s.code === '8C', to: { code: '8Z', tag2: '' }, needsRemarks: true },
};

export const availableActions = (role, state) => Object.entries(ACTIONS).filter(([, a]) => a.roles.includes(role) && a.from(state)).map(([key, a]) => ({ key, label: a.label, needsRemarks: !!a.needsRemarks, needsLetter: !!a.letters, letters: a.letters || [] }));

export function planAction(role, state, key, remarks) {
  const a = ACTIONS[key];
  if (!a) throw new HttpError('Unknown action');
  if (!a.roles.includes(role)) throw new HttpError('Your role cannot do this step of the admission process', 403);
  if (!a.from(state)) throw new HttpError(`This step is not possible now: the student is at "${(STATUS[state.code]?.label) || 'Not listed'}"`, 409);
  const note = String(remarks || '').trim();
  if (a.needsRemarks && !note) throw new HttpError('Remarks are required for this step');
  const after = { code: state.code, tag2: state.tag2, ...(typeof a.to === 'function' ? a.to(state) : a.to) };
  return { after, tag1: a.tag || key, remark1: note || null, needsLetter: !!a.letters, letters: a.letters || [] };
}

export const nextCodes = state => [...new Set(Object.values(ACTIONS).filter(a => a.from(state)).map(a => (typeof a.to === 'function' ? a.to(state) : a.to).code).filter(Boolean))];

export function assertFresh(expect, state) {
  if (!expect || typeof expect !== 'object') return;
  if (String(expect.code ?? '') !== String(state.code ?? '') || String(expect.tag2 ?? '') !== String(state.tag2 ?? ''))
    throw new HttpError(`This student was just changed by someone else and is now at \"${STATUS[state.code]?.label || 'Not listed'}\". Nothing was applied; the screen has been refreshed.`, 409, { stale: true });
}

export const VALID_CODES = ['', ...Object.keys(STATUS)];
