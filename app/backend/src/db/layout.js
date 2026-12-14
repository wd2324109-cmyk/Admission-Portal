const raw = String(process.env.DB_LAYOUT ?? 'legacy').trim().toLowerCase();
if (!['legacy', 'v2'].includes(raw)) throw new Error(`DB_LAYOUT must be "legacy" or "v2" (got "${raw}")`);
export const LAYOUT = raw;
export const V2 = LAYOUT === 'v2';
export const col = (legacy, v2 = legacy.toLowerCase()) => (V2 ? v2 : legacy);
