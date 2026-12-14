const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
const MIN_SERIAL = 1, MAX_SERIAL = 80000;

export const isExcelSerial = v => {
  const s = String(v ?? '').trim();
  if (!/^\d+(\.\d+)?$/.test(s)) return false;
  const n = +s;
  return n >= MIN_SERIAL && n <= MAX_SERIAL;
};

const pad = n => String(n).padStart(2, '0');

export function dobText(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) return `${pad(v.getUTCDate())}-${pad(v.getUTCMonth() + 1)}-${v.getUTCFullYear()}`;
  const s = String(v).trim();
  if (!s) return null;
  if (!isExcelSerial(s)) return s;
  const d = new Date(EXCEL_EPOCH + Math.floor(+s) * 86400000);
  return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
}
