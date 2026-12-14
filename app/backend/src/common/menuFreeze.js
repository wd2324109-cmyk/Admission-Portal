import { inArray, sql } from 'drizzle-orm';
import { access } from '../schema/index.js';
import { db } from '../db/index.js';
import { freezeStates } from './freeze.js';

export const MENU_FROZEN = 'MENU_FROZEN', MENU_UNFROZEN = 'MENU_UNFROZEN', MENU_PREFIX = '#menu:';
export const MENUS = [
  { key: 'students', label: 'Student Details' },
  { key: 'seats', label: 'Vacancy Management' },
  { key: 'docs', label: 'Document Verification' },
  { key: 'tc', label: 'TC Requests' },
];
export const MENU_KEYS = MENUS.map(m => m.key);
export const MENU_FROZEN_MSG = label => `${label} is frozen by the administrator. Please try again after it is unfrozen.`;

const TTL_MS = 5000;
let cache = null, loadedAt = 0, loading = null;
const read = async () => {
  const rows = await db.select({ user: access.user, classLevel: access.classLevel, tag: access.tag }).from(access).where(inArray(access.tag, [MENU_FROZEN, MENU_UNFROZEN]));
  const m = freezeStates(rows.map(r => ({ ...r, tag: r.tag === MENU_FROZEN ? 'FROZEN' : 'UNFROZEN' })));
  return new Set(MENU_KEYS.filter(k => m.get(MENU_PREFIX + k)?.frozen));
};
export const frozenMenus = async ({ fresh = false } = {}) => {
  if (fresh) return read();
  if (cache && Date.now() - loadedAt < TTL_MS) return cache;
  loading ||= read().then(s => { cache = s; loadedAt = Date.now(); return s; }).finally(() => { loading = null; });
  return loading;
};

const NOW_MS = sql`(extract(epoch from clock_timestamp()) * 1000)::bigint::text`;
export async function setMenuFrozen(key, frozen) {
  const now = (await frozenMenus({ fresh: true })).has(key);
  if (now !== frozen) await db.insert(access).values({ user: MENU_PREFIX + key, classLevel: NOW_MS, tag: frozen ? MENU_FROZEN : MENU_UNFROZEN }).onConflictDoNothing();
  cache = null;
}

const isAdmin = u => u?.role === 'SUPER_ADMIN';
const labelOf = key => MENUS.find(m => m.key === key)?.label || key;
const block = (res, key) => res.status(423).json({ error: MENU_FROZEN_MSG(labelOf(key)), code: 'MENU_FROZEN', menu: key });

export const menuGuard = keyOf => async (req, res, next) => {
  try {
    if (isAdmin(req.user)) return next();
    const key = typeof keyOf === 'function' ? keyOf(req) : keyOf;
    if (key && (await frozenMenus()).has(key)) return block(res, key);
    next();
  } catch (e) { next(e); }
};
export const actionMenu = req => String(req.body?.action || '').toUpperCase().startsWith('TC_') ? 'tc' : 'students';
