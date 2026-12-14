import 'dotenv/config';
import { and, asc, inArray, isNotNull } from 'drizzle-orm';
import { db, pool } from './db/index.js';
import { lockClass } from './common/locks.js';
import { reserveSeat, seatTable } from './common/seats.js';
import { studentTable, CLASSES, norm } from './common/studentStore.js';
import { reconcileSeatRefs } from './common/seatRef.js';

const USER = { username: 'reserve-selected' }, DONE = Symbol('dry run');

export async function reserveSelected({ apply = false } = {}) {
  const out = {};
  for (const cls of CLASSES) {
    const T = studentTable(cls), V = seatTable(cls), n = { reserved: 0, already: 0, noVacantSeat: 0, notAllotted: 0, examples: [] };
    try {
      await db.transaction(async tx => {
        await lockClass(tx, cls, { exclusive: true });
        const rows = await tx.select().from(T).where(and(inArray(T.selectStatus, ['2A', '7A']), isNotNull(T.emis))).orderBy(asc(T.orank), asc(T.id));
        for (const r of rows) {
          if (!(r.newDistcName && r.selectedCategory)) { n.notAllotted++; continue; }
          const res = await reserveSeat(tx, norm(r, cls), cls, USER);
          if (res === 'reserved') { n.reserved++; if (n.examples.length < 5) n.examples.push(r.emis); } else if (res === 'already') n.already++; else { n.noVacantSeat++; }
        }
        if (apply) await reconcileSeatRefs(tx, V, T, cls);
        else throw DONE;
      });
    } catch (e) { if (e !== DONE) throw e; }
    out[cls] = n;
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const apply = process.argv.includes('--apply');
  reserveSelected({ apply }).then(r => {
    console.log(apply ? 'Seats reserved for students who were already Selected / Not Joined - Pending:' : 'DRY RUN, nothing was changed. This is what --apply would do:');
    console.dir(r, { depth: 3 });
    if (!apply) console.log('\nRun again with:  npm run reserve:selected -- --apply');
    return pool.end();
  }).catch(e => { console.error(e); process.exit(1); });
}
