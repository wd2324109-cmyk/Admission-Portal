import 'dotenv/config';
import { db, pool } from './db/index.js';
import { lockClass } from './common/locks.js';
import { seatTable } from './common/seats.js';
import { studentTable, CLASSES } from './common/studentStore.js';
import { reconcileSeatRefs } from './common/seatRef.js';

export async function stampAllSeatRefs() {
  const out = {};
  for (const cls of CLASSES) out[cls] = await db.transaction(async tx => { await lockClass(tx, cls, { exclusive: true }); return reconcileSeatRefs(tx, seatTable(cls), studentTable(cls), cls); });
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  stampAllSeatRefs().then(r => { console.log('Seat references checked. Student rows changed per class:', r); return pool.end(); }).catch(e => { console.error(e); process.exit(1); });
}
