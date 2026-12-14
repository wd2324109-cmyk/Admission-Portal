import { Router } from 'express';
import { auth, only } from '../common/auth.js';
import { readStored } from '../common/bucket.js';
import { wrap, ctx } from '../common/http.js';
import { authService } from '../services/auth.service.js';
import { userService } from '../services/user.service.js';
import { studentService } from '../services/student.service.js';
import { vacancyService } from '../services/vacancy.service.js';
import { dashboardService } from '../services/dashboard.service.js';
import { tcService } from '../services/tc.service.js';
import { docsService } from '../services/docs.service.js';
import { logService } from '../services/log.service.js';
import { exportService } from '../services/export.service.js';
import { reportService } from '../services/report.service.js';
import { adminService } from '../services/admin.service.js';
import { menuGuard, actionMenu, frozenMenus } from '../common/menuFreeze.js';

const api = Router(), ADMIN = only('SUPER_ADMIN'), NOT_DMS = only('SUPER_ADMIN', 'STATE', 'REGION'), DOCS = only('DISTRICT', 'SUPER_ADMIN');
const STUDENTS = menuGuard('students'), SEATS = menuGuard('seats'), DOCS_MENU = menuGuard('docs'), TC = menuGuard('tc');
const json = fn => wrap(async (req, res) => res.json(await fn(ctx(req))));
const inlineName = n => encodeURIComponent(String(n || 'file').replace(/[\r\n"]/g, '_'));
const served = fn => wrap(async (req, res) => {
  const f = await fn(ctx(req));
  if (f.url) {
    const { buf, type } = await readStored(f.url);
    res.set({ 'Content-Type': type, 'Content-Length': buf.length, 'Content-Disposition': `inline; filename*=UTF-8''${inlineName(f.name)}`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    return res.send(buf);
  }
  res.set('Cache-Control', 'private, no-store');
  res.download(f.file, f.name, e => e && !res.headersSent && res.status(404).json({ error: 'File is missing' })); });
const sheet = fn => wrap(async (req, res) => { const f = await fn(ctx(req)); res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${f.filename}"` }); res.send(f.buffer); });

api.post('/auth/login', json(authService.login));
api.post('/auth/logout', auth, json(authService.logout));
api.get('/auth/session', auth, json(authService.session));
api.post('/auth/role', auth, json(authService.switchRole));

api.get('/dashboard', auth, json(dashboardService.summary));
api.get('/students', auth, STUDENTS, json(studentService.list));
api.get('/students/:cls/:id', auth, json(studentService.getById));
api.post('/students/:cls/:id/action', auth, menuGuard(actionMenu), json(studentService.act));
api.get('/students/:cls/:id/letter', auth, served(studentService.letter));
api.post('/students/:cls/:id/override', auth, ADMIN, json(studentService.override));

api.get('/vacancies', auth, NOT_DMS, SEATS, json(vacancyService.cells));
api.get('/seats', auth, NOT_DMS, SEATS, json(vacancyService.seats));
api.get('/tc', auth, TC, json(tcService.list));

api.get('/documents', auth, DOCS, DOCS_MENU, json(docsService.list));
api.get('/documents/:cls/:id', auth, DOCS, DOCS_MENU, json(docsService.get));
api.post('/documents/:cls/:id', auth, only('DISTRICT'), DOCS_MENU, json(docsService.submitAll));
api.post('/documents/:cls/:id/:type', auth, only('DISTRICT'), DOCS_MENU, json(docsService.submit));
api.get('/documents/:cls/:id/:type/file', auth, DOCS, DOCS_MENU, served(docsService.file));
api.post('/documents/:cls/:id/:type/review', auth, ADMIN, json(docsService.review));

api.get('/logs/students', auth, ADMIN, json(logService.students));
api.get('/logs/vacancies', auth, ADMIN, json(logService.vacancies));
api.get('/export/master', auth, STUDENTS, sheet(exportService.master));
api.get('/export/vacancies', auth, NOT_DMS, SEATS, sheet(exportService.vacancies));

api.get('/admin/:cls/choices', auth, ADMIN, json(adminService.choices));
api.post('/admin/:cls/students', auth, ADMIN, json(adminService.addStudent));
api.post('/admin/:cls/seats', auth, ADMIN, json(adminService.addSeats));
api.get('/reports/options', auth, ADMIN, json(reportService.options));
api.get('/reports', auth, ADMIN, json(reportService.run));
api.get('/reports/excel', auth, ADMIN, sheet(reportService.excel));
api.get('/menus/frozen', auth, json(async () => ({ frozen: [...await frozenMenus()] })));
api.get('/menus', auth, ADMIN, json(userService.menus));
api.put('/menus/:key', auth, ADMIN, json(userService.setMenu));
api.get('/users', auth, ADMIN, json(userService.list));
api.put('/users/:id/access', auth, ADMIN, json(userService.setAccess));
api.post('/users/:id/freeze', auth, ADMIN, json(userService.freeze));
api.post('/users/:id/unfreeze', auth, ADMIN, json(userService.unfreeze));

export default api;
