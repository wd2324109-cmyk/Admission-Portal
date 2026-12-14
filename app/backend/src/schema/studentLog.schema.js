import { serial, text, integer, boolean, timestamp } from 'drizzle-orm/pg-core';
import { table } from './table.js';
import { col, V2 } from '../db/layout.js';

export const studentLog = table('Student_LOG', {
  id: serial('id').primaryKey(),
  district: text('district'), block: text('block'), udise: text(col('Udise')), schoolType: text('school_type'), schoolname: text(col('Schoolname')),
  class: text('class'), emis: integer(col('Emis')), name: text(col('Name')), dob: text(col('Dob')), gender: text(col('Gender')), community: text('community'), medium: text('medium'),
  disabilityStatus: boolean(col('Disability_status')), disabilityDesc: text(col('Disability_desc')), phone: text('phone'), address: text('address'), pincode: text('pincode'),
  mark1: integer('mark1'), mark2: integer('mark2'), ...(V2 ? {} : { mark3: integer('mark3'), mark4: integer('mark4'), mark5: integer('mark5') }), total: integer('total'),
  ...(V2 ? {} : { pass: text('pass'), regno: integer('regno') }),
  orank: integer('orank'), selectStatus: text('select_status'), selectedCategory: text('selected_category'),
  admitStatus: text('admit_status'), newDistcName: text(col('New_distc_name')), newUdiseType: text(col('New_udise_type')), newUdiseCode: text(col('New_udise_code')),
  newSchoolName: text(col('New_school_name')), tag1: text('tag1'), remark1: text('remark1'), tag2: text('tag2'), remark2: text('remark2'),
  updateStatusBefore: text(col('Update_status_before')), updateStatusAfter: text(col('Update_status_after')), updatedBy: text('updated_by'), updatedAt: timestamp('updated_at'),
});
