import { HttpError } from './http.js';

const LOGIN_URL = process.env.MSMS_LOGIN_URL || 'https://qe5r30ot7h.execute-api.ap-south-1.amazonaws.com/api/login/msmslogin';
const REGION_URL = process.env.MSMS_REGION_URL || 'https://qkpovsx8ol.execute-api.ap-south-1.amazonaws.com/api/masters/school-region-details';
const TIMEOUT_MS = +process.env.MSMS_TIMEOUT_MS || 10000;
const REGION_TTL_MS = 10 * 60 * 1000;

export const norm = v => String(v ?? '').trim().toUpperCase().replace(/[\s_-]+/g, ' ');
const roleSet = (v, d) => new Set(String(v ?? d).split(',').map(norm).filter(Boolean));
const RC_ROLES = roleSet(process.env.MSMS_RC_ROLES, 'RC');
const STATE_ROLES = roleSet(process.env.MSMS_STATE_ROLES, 'STATE CO ORDINATOR,STATE COORDINATOR,STATE LEAD,STATE LEADS');
const SUPER_DESIGNATIONS = roleSet(process.env.MSMS_SUPERADMIN_DESIGNATIONS, 'STATE LEAD ENROLLMENT');
const HM_ROLES = roleSet(process.env.MSMS_HM_ROLES, 'HM');

export const decodeToken = token => {
  try { return JSON.parse(Buffer.from(String(token).split('.')[1], 'base64url').toString('utf8')).userData || null; } catch { return null; }
};

export function resolveRole(d) {
  if (SUPER_DESIGNATIONS.has(norm(d?.designation))) return 'SUPER_ADMIN';
  const tags = [norm(d?.userRole), norm(d?.staffType)];
  if (tags.some(t => RC_ROLES.has(t))) return 'REGION';
  if (tags.some(t => STATE_ROLES.has(t))) return 'STATE';
  if (tags.some(t => HM_ROLES.has(t))) return 'DISTRICT';
  return null;
}

const call = async (url, init) => {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    console.error('MSMS request failed:', e?.message || e);
    throw new HttpError('MSMS could not be reached right now. Please try again in a moment.', 502);
  }
};

export async function msmsLogin(username, password) {
  const res = await call(LOGIN_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ username, ref: password }) });
  if (res.status >= 500) throw new HttpError('MSMS could not be reached right now. Please try again in a moment.', 502);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.token) throw new HttpError('Invalid credentials', 401);
  const userData = decodeToken(data.token);
  if (!userData) throw new HttpError('MSMS returned a login that could not be read.', 502);
  const { token: _t, ...reply } = data;
  return { ...userData, loginReply: reply };
}

const NAME_FIELDS = String(process.env.MSMS_NAME_FIELD || 'name,fullName,full_name,userFullName,staffName,displayName,userDisplayName,employeeName,hmName').split(',').map(x => x.trim()).filter(Boolean);
const NAME_MAX = 120;
export const nameFrom = d => {
  const reply = d?.loginReply || {};
  for (const src of [reply, reply.data, reply.user, reply.userData, d]) {
    if (!src || typeof src !== 'object') continue;
    for (const k of NAME_FIELDS) {
      const v = src[k];
      if (typeof v === 'string' && v.trim()) return v.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX);
    }
  }
  return null;
};

const UDISE_KEYS = String(process.env.MSMS_UDISE_FIELD || 'udiseCode,udise_code,udise,schoolUdiseCode,schoolUdise,udiseNo,udiseNumber').split(',').map(x => x.trim()).filter(Boolean);
const digits = v => String(v ?? '').replace(/\D/g, '');
export const udiseOf = d => {
  const reply = d?.loginReply;
  for (const src of [d, reply, reply?.data, reply?.user, reply?.userData]) {
    if (!src || typeof src !== 'object') continue;
    for (const k of UDISE_KEYS) { const v = digits(src[k]); if (v) return v; }
  }
  return null;
};

const rowsOf = (x, depth = 0) => {
  if (Array.isArray(x)) return x.length && typeof x[0] === 'object' ? x : null;
  if (!x || typeof x !== 'object' || depth > 3) return null;
  for (const v of Object.values(x)) { const r = rowsOf(v, depth + 1); if (r) return r; }
  return null;
};
const first = (o, keys) => { for (const k of keys) if (o?.[k] !== undefined && o[k] !== null && String(o[k]).trim() !== '') return o[k]; return null; };
const NAME_KEYS = ['districtName', 'district_name', 'districtNameEn', 'district'];
const ID_KEYS = ['districtId', 'district_id', 'districtCode', 'district_code'];

export const districtsFrom = payload => {
  const rows = rowsOf(payload) || [];
  const explicit = rows.some(r => first(r, NAME_KEYS) !== null);
  const found = new Map();
  for (const r of rows) {
    const name = first(r, explicit ? NAME_KEYS : ['name']);
    const id = first(r, explicit ? ID_KEYS : ['id']);
    if (name === null) continue;
    found.set(id === null ? nameOf(name) : String(id).trim(), nameOf(name));
  }
  return [...found].map(([id, name]) => ({ id, name }));
};

const ALIASES = new Map(String(process.env.MSMS_DISTRICT_ALIASES || '').split(';').map(x => x.split('=').map(norm)).filter(x => x.length === 2 && x[0] && x[1]));
const nameOf = v => { const n = norm(v); return ALIASES.get(n) || n; };
const phoneOf = v => String(v ?? '').replace(/\D/g, '').slice(-10);

const regionCache = new Map();
async function loadRows(key, url, failMessage) {
  const hit = regionCache.get(key);
  if (hit && Date.now() - hit.at < REGION_TTL_MS) return hit.rows;
  const res = await call(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new HttpError(failMessage, 502);
  const rows = rowsOf(await res.json().catch(() => null)) || [];
  if (rows.length) regionCache.set(key, { at: Date.now(), rows });
  return rows;
}
export async function regionRows(regionCode) {
  const code = String(regionCode ?? '').trim();
  if (!code) return [];
  return loadRows(code, `${REGION_URL}?regionCode=${encodeURIComponent(code)}`, 'MSMS could not give the districts of your region right now. Please try again in a moment.');
}
export const allRows = () => loadRows('*', REGION_URL, 'MSMS could not give the school list right now. Please try again in a moment.');

export const schoolOf = r => r && ({
  udiseCode: digits(r.udiseCode) || null, schoolName: r.schoolName ?? null, shortSchoolName: r.shortSchoolName ?? null,
  districtId: r.districtId ?? null, districtName: r.districtName ?? null, regionCode: r.regionCode ?? null, regionName: r.regionName ?? null,
  hmName: r.hmName ?? null, hmPhone: phoneOf(r.hmPhone) || null, rcName: r.rcName ?? null, rcPhone: phoneOf(r.rcPhone) || null,
  raName: r.raName ?? null, raPhone: phoneOf(r.raPhone) || null, raCode: r.raCode ?? null });

export function findSchool(rows, { udise, phone, districtId } = {}) {
  const u = digits(udise);
  if (u) { const r = rows.find(x => digits(x.udiseCode) === u); if (r) return schoolOf(r); }
  const hasDistrict = districtId !== undefined && districtId !== null && String(districtId).trim() !== '';
  const inDistrict = hasDistrict ? rows.filter(x => String(x.districtId) === String(districtId).trim()) : rows;
  const p = phoneOf(phone);
  if (p) { const r = inDistrict.find(x => phoneOf(x.hmPhone) === p); if (r) return schoolOf(r); }
  return hasDistrict && inDistrict.length === 1 ? schoolOf(inDistrict[0]) : null;
}

export function districtsOfHm(rows, phone) {
  const mine = rows.filter(r => phoneOf(r.hmPhone) && phoneOf(r.hmPhone) === phoneOf(phone));
  return districtsFrom(mine);
}

export async function profileFrom(userData) {
  const role = resolveRole(userData);
  if (!role) throw new HttpError('Invalid Credentials', 403);
  const base = { username: String(userData.userName ?? '').trim(), name: nameFrom(userData), role, region: null, district: null };
  if (!base.username) throw new HttpError('MSMS returned a login without a username.', 502);
  if (role === 'STATE' || role === 'SUPER_ADMIN') return base;
  if (role === 'REGION') {
    const districts = districtsFrom(await regionRows(userData.regionCode));
    if (!districts.length) throw new HttpError('The districts of your region could not be found in MSMS.', 403);
    return { ...base, region: districts.map(d => d.name).join(',') };
  }
  return { ...base, ...(await hmDistrict(userData, base.username)) };
}

export async function hmDistrict(userData, phone) {
  const udise = udiseOf(userData), loginId = loginDistrictId(userData), loginName = loginDistrictName(userData);
  let rows = await regionRows(userData.regionCode);
  const missing = !rows.length
    || (loginName ? !districtsFrom(rows).some(d => d.name === loginName) : loginId && !rows.some(r => String(r.districtId) === loginId))
    || (udise && !rows.some(r => digits(r.udiseCode) === udise));
  if (missing) rows = await allRows();

  let mine = [];
  if (loginName) mine = [{ id: loginId || (districtsFrom(rows).find(d => d.name === loginName)?.id ?? null), name: loginName }];
  else if (loginId) mine = districtsFrom(rows).filter(d => d.id === loginId);
  if (!mine.length && udise) { const r = rows.find(x => digits(x.udiseCode) === udise); if (r) mine = districtsFrom([r]); }
  if (!mine.length) mine = districtsOfHm(rows, phone);
  if (!mine.length) throw new HttpError('Your district could not be identified from MSMS.', 403);

  const districtId = mine.length === 1 ? mine[0].id : (loginId || null);
  const school = findSchool(rows, { udise, phone, districtId });
  return { district: [...new Set(mine.map(d => d.name))].join(','), districtId, udiseCode: school?.udiseCode ?? udise };
}

const DISTRICT_ID_KEYS = String(process.env.MSMS_DISTRICT_ID_FIELD || 'districtId,district_id,districtCode,district_code').split(',').map(x => x.trim()).filter(Boolean);
const DISTRICT_NAME_KEYS = String(process.env.MSMS_DISTRICT_NAME_FIELD || 'districtName,district_name,districtNameEn').split(',').map(x => x.trim()).filter(Boolean);
const loginSources = d => [d, d?.loginReply, d?.loginReply?.data, d?.loginReply?.user, d?.loginReply?.userData].filter(s => s && typeof s === 'object');
const loginValue = (d, keys) => { for (const s of loginSources(d)) { const v = first(s, keys); if (v !== null && typeof v !== 'object') return String(v).trim(); } return ''; };
export const loginDistrictId = d => loginValue(d, DISTRICT_ID_KEYS);
export const loginDistrictName = d => { const v = loginValue(d, DISTRICT_NAME_KEYS); return v ? nameOf(v) : ''; };

export async function msmsSignIn(username, password) {
  return profileFrom(await msmsLogin(username, password));
}
