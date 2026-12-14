import { sql } from 'drizzle-orm';
import { V2 } from '../db/layout.js';

export const DELETED = V2 ? 1 : 0;

export const isAvailable = row => row?.isdeleted == null || row.isdeleted !== DELETED;
export const availableSql = T => sql`coalesce(${T.isdeleted}, ${sql.raw(V2 ? '0' : '1')}) <> ${sql.raw(String(DELETED))}`;

export const liveSeatSql = V => sql`coalesce(upper(trim(${V.vacancyStatus})), '') <> 'DELETED'`;
