import { and, eq, sql } from 'drizzle-orm';
import { access } from '../schema/index.js';
import { db } from '../db/index.js';

export const ROLE_TAG = 'ROLE_OVERRIDE';
export const OVERRIDABLE = ['STATE'];

const parse = v => { try { const o = JSON.parse(v); return { role: o?.role ?? null, at: Number(o?.at) || 0 }; } catch { return { role: String(v ?? '').trim() || null, at: 0 }; } };

export async function roleOverride(username) {
  const name = String(username ?? '').trim();
  if (!name) return null;
  const rows = await db.select({ v: access.classLevel }).from(access).where(and(eq(access.user, name), eq(access.tag, ROLE_TAG)));
  const latest = rows.map(r => parse(r.v)).sort((a, b) => b.at - a.at)[0];
  const role = String(latest?.role ?? '').trim().toUpperCase();
  return OVERRIDABLE.includes(role) ? role : null;
}

export async function setRoleOverride(username, role, x = db) {
  const r = role == null ? null : String(role).trim().toUpperCase();
  if (r && !OVERRIDABLE.includes(r)) throw new Error(`Role ${role} cannot be given by hand`);
  await x.insert(access).values({ user: String(username).trim(), tag: ROLE_TAG,
    classLevel: sql`json_build_object('role', ${r}::text, 'at', (extract(epoch from clock_timestamp()) * 1000)::bigint)::text` });
}

export const rolesFor = (profile, extra) => {
  const pick = p => ({ role: p.role, region: p.region ?? null, district: p.district ?? null, districtId: p.districtId ?? null, udiseCode: p.udiseCode ?? null });
  const list = [pick(profile)];
  if (extra && extra !== profile.role) list.push(pick(applyOverride(profile, extra)));
  return list;
};

export function applyOverride(profile, role) {
  if (!role) return profile;
  return { ...profile, role, region: null, district: null, districtId: null, udiseCode: null };
}
