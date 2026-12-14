import { and, eq, inArray } from 'drizzle-orm';
import { access } from '../schema/index.js';
import { db } from '../db/index.js';
import crypto from 'node:crypto';

export const SESSION_TAG = 'SESSION', PROFILE_TAG = 'PROFILE', SIGNED_OUT_TAG = 'SIGNED_OUT';

const sessionRows = (x, username) => x.select().from(access).where(and(eq(access.user, username), eq(access.tag, SESSION_TAG)));

export async function ensureSession(username) {
  let rows = await sessionRows(db, username);
  if (!rows.length) {
    await db.insert(access).values({ user: username, classLevel: crypto.randomUUID(), tag: SESSION_TAG }).onConflictDoNothing();
    rows = await sessionRows(db, username);
  }
  return rows.map(r => String(r.classLevel)).sort()[0];
}

export async function hasSession(username, sid, did) {
  if (!username || !sid) return false;
  const rows = await db.select().from(access).where(and(eq(access.user, username), inArray(access.tag, [SESSION_TAG, SIGNED_OUT_TAG])));
  if (did && rows.some(r => r.tag === SIGNED_OUT_TAG && String(r.classLevel) === String(did))) return false;
  return rows.some(r => r.tag === SESSION_TAG && String(r.classLevel) === String(sid));
}

export async function markSignedOut(username, did) {
  if (!username || !did) return;
  await db.insert(access).values({ user: username, classLevel: String(did), tag: SIGNED_OUT_TAG });
}

export const sessionIds = async username => (await sessionRows(db, username)).map(r => String(r.classLevel));

export async function isFirstSignIn(username) {
  const rows = await db.select({ t: access.tag }).from(access).where(eq(access.user, username)).limit(1);
  return rows.length === 0;
}

export async function saveProfile({ username, role, region, district }) {
  try {
    const next = { role: role ?? null, region: region ?? null, district: district ?? null };
    const old = latestProfile(await db.select().from(access).where(and(eq(access.user, username), eq(access.tag, PROFILE_TAG))));
    if (old && ['role', 'region', 'district'].every(k => (old[k] ?? null) === next[k])) return;
    await db.insert(access).values({ user: username, classLevel: JSON.stringify({ ...next, at: Date.now() }), tag: PROFILE_TAG }).onConflictDoNothing();
  } catch (e) { console.warn(`Could not save the profile of "${username}":`, e?.message || e); }
}

function latestProfile(rows) {
  let best = null;
  for (const r of rows) {
    if (r.tag !== PROFILE_TAG) continue;
    let p; try { p = JSON.parse(r.classLevel); } catch { continue; }
    if (p && typeof p === 'object' && (!best || (+p.at || 0) >= (+best.at || 0))) best = p;
  }
  return best;
}
export const parseProfile = rows => latestProfile(rows) || {};
