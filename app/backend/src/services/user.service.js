import { and, eq, inArray } from 'drizzle-orm';
import { access } from '../schema/index.js';
import { db } from '../db/index.js';
import { HttpError } from '../common/http.js';
import { ACTIVE } from '../common/access.js';
import { CLASSES } from '../common/studentStore.js';
import { freezeStates, freezeLogin, unfreezeLogin } from '../common/freeze.js';
import { forget, isSignedIn } from '../common/session.js';
import { MENUS, MENU_KEYS, MENU_PREFIX, frozenMenus, setMenuFrozen } from '../common/menuFreeze.js';
import { sessionIds, parseProfile } from '../common/sessionStore.js';

const ROLE_ORDER = ['SUPER_ADMIN', 'STATE', 'REGION', 'DISTRICT'];
const classList = v => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(c => CLASSES.includes(c)))].sort();

export const INACTIVE = 'INACTIVE';
export async function setAccess(tx, username, classes) {
  const rows = await tx.select().from(access).where(and(eq(access.user, username), inArray(access.classLevel, CLASSES.map(String)))).for('update');
  for (const c of CLASSES) {
    const row = rows.find(r => String(r.classLevel).trim() === String(c)), want = classes.includes(c) ? ACTIVE : INACTIVE;
    if (row && row.tag !== want && (want === ACTIVE || row.tag === ACTIVE)) await tx.update(access).set({ tag: want }).where(and(eq(access.user, username), eq(access.classLevel, row.classLevel)));
    else if (!row && want === ACTIVE) await tx.insert(access).values({ user: username, classLevel: String(c), tag: ACTIVE });
  }
}

const rowsOf = async username => db.select().from(access).where(eq(access.user, username));
async function known(params) {
  const username = String(params?.id ?? '').trim();
  const rows = username ? await rowsOf(username) : [];
  if (!rows.length) throw new HttpError('User not found', 404);
  return { username, rows, profile: parseProfile(rows) };
}

export const userService = {
  async list() {
    const all = await db.select().from(access);
    const names = [...new Set(all.map(a => a.user).filter(u => u && !u.startsWith(MENU_PREFIX)))], locks = freezeStates(all);
    const rows = names.map(username => {
      const mine = all.filter(a => a.user === username), p = parseProfile(mine);
      return { id: username, username, role: p.role ?? null, region: p.region ?? null, district: p.district ?? null,
        signedIn: isSignedIn(username), frozen: !!locks.get(username)?.frozen,
        classes: mine.filter(a => a.tag === ACTIVE).map(a => +a.classLevel).sort() };
    });
    const rank = r => { const i = ROLE_ORDER.indexOf(r.role); return i < 0 ? ROLE_ORDER.length : i; };
    return rows.sort((a, b) => rank(a) - rank(b) || a.username.localeCompare(b.username));
  },
  async freeze({ params, user }) {
    const { username, profile } = await known(params);
    if (username === user?.username) throw new HttpError('You cannot freeze your own login', 409);
    if (profile.role && profile.role !== 'DISTRICT') throw new HttpError('Only a DMS (district) login can be frozen', 409);
    await freezeLogin(username);
    for (const sid of await sessionIds(username)) forget(sid);
    return { ok: true };
  },
  async unfreeze({ params }) {
    const { username } = await known(params);
    await unfreezeLogin(username);
    return { ok: true };
  },
  async menus() {
    const frozen = await frozenMenus({ fresh: true });
    return MENUS.map(m => ({ ...m, frozen: frozen.has(m.key) }));
  },
  async setMenu({ params, body }) {
    const key = String(params?.key ?? '');
    if (!MENU_KEYS.includes(key)) throw new HttpError('Unknown menu', 404);
    await setMenuFrozen(key, !!body?.frozen);
    return userService.menus();
  },
  async setAccess({ params, body }) {
    const { username } = await known(params);
    await db.transaction(tx => setAccess(tx, username, classList(body?.classes)));
    return { ok: true };
  },
};
