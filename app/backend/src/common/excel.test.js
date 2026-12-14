import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { writeSheet } from './excel.js';

const rows = [{ emis: 3312000123, name: 'Arun', orank: null, district: 'CUDDALORE', mark1: 451 }, { emis: 1, name: 'B', orank: 2, district: '', mark1: 0, extra: 'x' }];
const buf = await writeSheet(rows, 'Students'), back = new ExcelJS.Workbook();
await back.xlsx.load(buf);
assert.deepEqual(back.worksheets.map(w => w.name), ['Students']);
const ws = back.worksheets[0];
assert.deepEqual(ws.getRow(1).values.slice(1), ['emis', 'name', 'orank', 'district', 'mark1', 'extra']);
assert.deepEqual(ws.getRow(3).values.slice(1), [1, 'B', 2, '', 0, 'x']);

console.log('Excel write OK');
