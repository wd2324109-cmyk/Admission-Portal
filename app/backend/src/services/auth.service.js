import { access } from '../schema/index.js';
import { db } from '../db/index.js';
import { signToken } from '../common/auth.js';
import { newDeviceId, endDevice } from '../common/session.js';
import { ensureSession, isFirstSignIn, saveProfile, markSignedOut } from '../common/sessionStore.js';
import { HttpError } from '../common/http.js';
import { makeLimiter } from '../common/rateLimit.js';
import { classesOf, ACTIVE } from '../common/access.js';
import { msmsSignIn } from '../common/msms.js';
import { CLASSES } from '../common/studentStore.js';
import { isFrozen, FROZEN_MSG } from '../common/freeze.js';
import { roleOverride, rolesFor } from '../common/roleOverride.js';

const byUser = makeLimiter({ max: 8 }), byIp = makeLimiter({ max: 30 });
const DEFAULT_CLASSES = String(process.env.MSMS_DEFAULT_CLASSES ?? '9,10').split(',').map(Number).filter(c => CLASSES.includes(c));
const profileOf = (u, name = null) => ({ id: u.username, username: u.username, name, role: u.role, region: u.region ?? null, district: u.district ?? null, districtId: u.districtId ?? null, udiseCode: u.udiseCode ?? null });

export const authService = {
  async login({ body, ip }) {
    const { username, password } = body || {};
    if (!username || !password) throw new HttpError('Username and password are required');
    const name = String(username).slice(0, 100), userKey = `${ip}|${name.toLowerCase()}`, ipKey = `ip|${ip}`;
    if (byUser.blocked(userKey) || byIp.blocked(ipKey))
      throw new HttpError('Too many failed attempts. Try again later.', 429, { retryAfter: Math.max(byUser.retryAfter(userKey), byIp.retryAfter(ipKey)) });
    let p;
    try { p = await msmsSignIn(name.trim(), String(password)); }
    catch (e) { if (e.status === 401) { byUser.fail(userKey); byIp.fail(ipKey); console.warn(`Failed MSMS sign-in for "${name}" from ${ip}`); } throw e; }
    byUser.clear(userKey);
    const u = { username: p.username, role: p.role, region: p.region, district: p.district, districtId: p.districtId ?? null, udiseCode: p.udiseCode ?? null };
    const roles = rolesFor(u, await roleOverride(p.username));
    if (await isFrozen(u.username, { fresh: true })) throw new HttpError(FROZEN_MSG, 403, { code: 'ACCOUNT_FROZEN' });
    if (await isFirstSignIn(u.username) && DEFAULT_CLASSES.length && u.role !== 'SUPER_ADMIN')
      await db.insert(access).values(DEFAULT_CLASSES.map(c => ({ user: u.username, classLevel: String(c), tag: ACTIVE }))).onConflictDoNothing();
    const sid = await ensureSession(u.username);
    await saveProfile(u);
    const did = newDeviceId(), profile = profileOf(u, p.name);
    const withRoles = roles.length > 1 ? { ...profile, roles } : profile;
    return { token: signToken({ ...withRoles, sid, did, t: Date.now() }), user: { ...withRoles, classes: await classesOf(profile) } };
  },
  async logout({ user }) {
    endDevice(user.did);
    await markSignedOut(user.username, user.did);
    return { ok: true };
  },
  async switchRole({ user, body }) {
    const want = String(body?.role ?? '').trim().toUpperCase(), roles = Array.isArray(user.roles) ? user.roles : [];
    const target = roles.find(r => r.role === want);
    if (!target) throw new HttpError('You do not have that role', 403);
    if (target !== roles[0] && (await roleOverride(user.username)) !== want) throw new HttpError('That role has been taken away from your login. Please sign in again.', 403);
    endDevice(user.did);
    await markSignedOut(user.username, user.did);
    const did = newDeviceId(), profile = { ...profileOf({ username: user.username, ...target }, user.name), roles };
    return { token: signToken({ ...profile, sid: user.sid, did, t: Date.now() }), user: { ...profile, classes: await classesOf(profile) } };
  },
  async session({ user }) { const { sid, did, ...profile } = user; return { ok: true, user: { ...profile, classes: await classesOf(profile) } }; },
};
