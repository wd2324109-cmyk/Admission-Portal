import ExcelJS from 'exceljs';

export async function writeSheet(rows, name) {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(name);
  const keys = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!keys.includes(k)) keys.push(k);
  if (keys.length) ws.addRow(keys);
  for (const r of rows) ws.addRow(keys.map(k => (r[k] === undefined ? null : r[k])));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

