import { serial, text } from 'drizzle-orm/pg-core';
import { table } from './table.js';
import { col } from '../db/layout.js';

export const users = table('users', {
  id: serial('id').primaryKey(),
  username: text('username'),
  passwordHash: text('password_hash'),
  role: text('role'),
  region: text('region'),
  district: text('district'),
  sessionId: text('session_id'),
});

export const access = table('access', {
  user: text(col('User')),
  classLevel: text(col('Class_level')),
  tag: text('tag'),
});
