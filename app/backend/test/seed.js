import { db } from '../src/db/index.js';
import { studentTable } from '../src/common/studentStore.js';
import { seatTable } from '../src/common/seats.js';
import { reconcileSeatRefs } from '../src/common/seatRef.js';

const SCHOOL = { newDistcName: 'CUDDALORE', newUdiseCode: '33180104924', newSchoolName: 'Test School', selectedCategory: 'BC' };

export const kid = (emis, rank, extra = {}) => ({
  emis, name: `Student ${emis}`, district: 'CUDDALORE', gender: 'Girl', community: 'BC-OTHERS', medium: 'Tamil', orank: rank, phone: '9000000000',
  ...SCHOOL, selectStatus: '1A', admitStatus: '1A', available: 1, batch: 1, ...extra });

export const addStudents = (cls, rows) => db.insert(studentTable(cls)).values(rows).returning();

export const seat = (extra = {}) => ({ newDistrict: 'CUDDALORE', newUdiseCode: '33180104924', newSchoolName: 'Test School', classLevel: 9, gender: 'Girl', medium: 'Tamil', community: 'BC', vacancyStatus: 'VACANT', ...extra });

let codeNo = 10000;
export const addSeats = (cls, n, extra = {}) => db.insert(seatTable(cls)).values(Array.from({ length: n }, () => seat({ classLevel: +cls, groupDesc: `Girls-Tamil-BC-${++codeNo}`, ...extra }))).returning();

export const settle = cls => db.transaction(tx => reconcileSeatRefs(tx, seatTable(cls), studentTable(cls), cls));
