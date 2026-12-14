import path from 'node:path';
import crypto from 'node:crypto';
import { HttpError } from './http.js';
import { readUpload } from './upload.js';

const PRESIGN_API = () => process.env.PRESIGN_API_URL || 'https://n07agelk4l.execute-api.ap-south-1.amazonaws.com/uploadsv1';
const VIEW_BASE = () => (process.env.CLOUDFRONT_URL || 'https://d2n7f898nmjqsn.cloudfront.net').replace(/\/+$/, '');
const TYPE = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const TIMEOUT = 20000;
const RETRIES = 3;
const wait = ms => new Promise(r => setTimeout(r, ms));
const snippet = async r => { try { return (await r.text()).replace(/\s+/g, ' ').slice(0, 200); } catch { return ''; } };

async function fetchAws(label, url, init) {
  let last;
  for (let i = 1; i <= RETRIES; i++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) });
      if (r.ok) return r;
      last = new Error(`${label} answered ${r.status} ${r.statusText} ${await snippet(r)}`.trim());
      if (![429, 500, 502, 503, 504].includes(r.status)) throw last;
    } catch (e) {
      if (e === last) throw e;
      last = new Error(`${label} could not be reached: ${e.cause?.code || e.name || ''} ${e.message}`.trim());
    }
    if (i < RETRIES) await wait(400 * i * i);
  }
  throw last;
}
const fail = (msg, e) => { if (e) console.error(msg, e.message || e); return new HttpError('The file could not be uploaded. Please try again.', 502); };

const presignedUrlOf = body => {
  let j = body;
  try { j = JSON.parse(body); } catch {}
  const u = typeof j === 'string' ? j : j?.presigned_url ?? j?.url ?? j?.uploadUrl ?? j?.presignedUrl ?? j?.signedUrl ?? j?.data?.url ?? j?.body?.url;
  return typeof u === 'string' ? u.trim().replace(/^"|"$/g, '') : '';
};

export async function uploadFile(fileName, fileData) {
  const { buf, ext, name } = readUpload(fileName, fileData);
  let presigned;
  try {
    const q = new URLSearchParams({ filename: crypto.randomUUID(), extension: ext.slice(1) });
    const r = await fetchAws('presign API', `${PRESIGN_API()}?${q}`, {});
    presigned = presignedUrlOf(await r.text());
  } catch (e) { throw fail('Presigned URL request failed:', e); }
  let key;
  try { key = new URL(presigned).pathname.replace(/^\/+/, ''); } catch {}
  if (!key) throw fail('Presign API did not return a usable URL:', presigned);
  try {
    await fetchAws('bucket', presigned, { method: 'PUT', headers: { 'Content-Type': TYPE[ext] }, body: buf });
  } catch (e) { throw fail('Bucket upload failed:', e); }
  return { name, url: `${VIEW_BASE()}/${key}` };
}
const MAX_FILE = 4 * 1024 * 1024;
export const isStoredUrl = url => { try { const u = new URL(url); return u.protocol === 'https:' && u.origin === new URL(VIEW_BASE()).origin; } catch { return false; } };
export async function readStored(url) {
  if (!isStoredUrl(url)) throw new HttpError('File is missing', 404);
  const ext = path.extname(new URL(url).pathname).toLowerCase(), type = TYPE[ext];
  if (!type) throw new HttpError('File is missing', 404);
  let r;
  try { r = await fetchAws('file host', url, {}); }
  catch (e) { console.error('Stored file could not be read:', e.message || e); throw new HttpError(/ 40[34] /.test(e.message) ? 'File is missing' : 'The file could not be loaded right now. Please try again.', / 40[34] /.test(e.message) ? 404 : 502); }
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_FILE) throw new HttpError('The file could not be loaded right now. Please try again.', 502);
  return { buf, type };
}
