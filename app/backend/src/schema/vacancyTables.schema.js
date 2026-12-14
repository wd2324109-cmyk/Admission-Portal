import { serial, text, integer, timestamp } from 'drizzle-orm/pg-core';
import { table } from './table.js';
import { col, V2 } from '../db/layout.js';

const seatColumns = (c = col, v2 = V2) => ({
  id: serial('id').primaryKey(),
  newDistrict: text(c('New_district')), newUdiseType: text(c('New_udise_type')), newUdiseCode: text(c('New_udise_code')), newSchoolName: text(c('New_school_name')),
  ...(v2 ? {} : { groupCode: text('Group_code') }),
  seatRef: text(v2 ? 'vacancy_ref_no' : 'Group_desc'),
  classLevel: integer('class_level'), gender: text('gender'), medium: text('medium'), community: text('community'),
  holderEmis: integer(v2 ? 'emis' : 'Vacancy_Ref_no'), vacancyStatus: text(c('Vacancy_status')), remarks: text('remarks'),
});
export const vacancies9th = table('Vacancies_9th', seatColumns());
export const vacancies10th = table('Vacancies_10th', seatColumns());
export const vacancies11th = table('Vacancies_11th', seatColumns(n => n, false));

export const vacancyLogs = table('VACANCY_logs', {
  id: serial('id').primaryKey(),
  newDistrict: text(col('New_district')), newUdiseType: text(col('New_udise_type')), newUdiseCode: text(col('New_udise_code')), newSchoolName: text(col('New_school_name')),
  seatRef: text(V2 ? 'vacancy_ref_no' : 'Group_code'),
  ...(V2 ? {} : { oldLabel: text('Group_desc') }),
  classLevel: integer('class_level'), gender: text('gender'), medium: text('medium'), community: text('community'),
  holderEmis: integer(V2 ? 'emis' : 'Vacancy_Ref_no'), vacancyStatus: text(col('Vacancy_status')),
  updateStatusBefore: text(col('Update_status_before')), updateStatusAfter: text(col('Update_status_after')), updatedBy: text('updated_by'), updatedAt: timestamp('updated_at'),
});
