import { serial, text, integer, boolean } from 'drizzle-orm/pg-core';
import { table } from './table.js';
import { col, V2 } from '../db/layout.js';

const common = (c = col) => ({
  id: serial('id').primaryKey(),
  district: text('district'), block: text('block'), udise: text(c('Udise')), schoolType: text('school_type'), schoolname: text(c('Schoolname')),
  class: text('class'), emis: integer(c('Emis')), name: text(c('Name')), dob: text(c('Dob')), gender: text(c('Gender')), community: text('community'), medium: text('medium'),
  disabilityStatus: boolean(c('Disability_status')), disabilityDesc: text(c('Disability_desc')),
});
const status = (c = col) => ({
  selectStatus: text('select_status'), selectedCategory: text('selected_category'), admitStatus: text('admit_status'),
  newDistcName: text(c('New_distc_name')), newUdiseType: text(c('New_udise_type')), newUdiseCode: text(c('New_udise_code')), newSchoolName: text(c('New_school_name')),
  tag1: text('tag1'), remark1: text('remark1'), tag2: text('tag2'),
});

const upper = () => ({
  ...common(), fatherName: text(col('Father_name')), motherName: text(col('Mother_name')), phone: text(col('Phone')), address: text('address'), pincode: text('pincode'),
  mark1Quarterly: integer('mark1-quertly'), mark2Half: integer('mark2-half'), totalHighest: integer(col('Total-highest of two')),
  ...(V2 ? {} : { pass: text('pass') }),
  nmss: integer('nmss'), trust: text(col('Trust')), isdeleted: integer(col('Other_marks', 'isdeleted')), batch: integer(col('Other marks', 'batch_no')), orank: integer('orank'),
  ...status(),
});
export const students9th = table('Students_master_9th', { ...upper(), remark2: text('remark2') });
export const students10th = table('Students_master_10th', { ...upper(), remark2: text('remark2') });
const legacy = n => n;
export const students11th = table('Students_master_11th', {
  ...common(legacy), phone: text('phone'), address: text('address'), pincode: text('pincode'),
  mark1: integer('mark1'), mark2: integer('mark2'), mark3: integer('mark3'), mark4: integer('mark4'), mark5: integer('mark5'), total: integer('total'),
  pass: text('pass'), regno: integer('regno'), orank: integer('orank'), ...status(legacy), remark2: text('remark2'),
});
