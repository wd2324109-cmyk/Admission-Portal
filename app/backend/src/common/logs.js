import { studentLog, vacancyLogs } from '../schema/index.js';
import { logSnapshot } from './studentStore.js';
import { primary, stateOf } from '../workflow/statuses.js';

export const logStudent = (tx, cls, beforeRow, afterRow, user) => tx.insert(studentLog).values({
  ...logSnapshot(afterRow, cls),
  updateStatusBefore: beforeRow ? primary(stateOf(beforeRow)) : '', updateStatusAfter: primary(stateOf(afterRow)),
  updatedBy: user.username, updatedAt: new Date(),
});

export const logSeat = (tx, row, from, to, user, ref = row.holderEmis) => tx.insert(vacancyLogs).values({
  newDistrict: row.newDistrict, newUdiseType: row.newUdiseType, newUdiseCode: row.newUdiseCode, newSchoolName: row.newSchoolName, seatRef: String(row.seatRef ?? '').trim() || null,
  classLevel: row.classLevel, gender: row.gender, medium: row.medium, community: row.community, holderEmis: ref, vacancyStatus: to,
  updateStatusBefore: from, updateStatusAfter: to, updatedBy: user.username, updatedAt: new Date() });
