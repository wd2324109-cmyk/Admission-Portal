import assert from 'node:assert/strict';

process.env.CLOUDFRONT_URL = 'https://files.example.net';
const { isStoredUrl, readStored } = await import('./bucket.js');

assert.equal(isStoredUrl('https://files.example.net/abc.pdf'), true);
assert.equal(isStoredUrl('http://files.example.net/abc.pdf'), false);
assert.equal(isStoredUrl('https://files.example.net.evil.com/abc.pdf'), false);
assert.equal(isStoredUrl('https://169.254.169.254/latest/meta-data'), false);
assert.equal(isStoredUrl('not a url'), false);

const seen = [];
globalThis.fetch = async url => {
  seen.push(String(url));
  if (String(url).endsWith('/gone.pdf')) return new Response('missing', { status: 404, statusText: 'Not Found' });
  return new Response(Buffer.from('%PDF-1.4 test'), { status: 200 });
};

const f = await readStored('https://files.example.net/u/abc.pdf');
assert.equal(f.type, 'application/pdf'); assert.equal(f.buf.toString().slice(0, 4), '%PDF');
assert.equal((await readStored('https://files.example.net/x.JPG')).type, 'image/jpeg');

seen.length = 0;
await assert.rejects(readStored('https://attacker.example.com/abc.pdf'), e => e.status === 404);
await assert.rejects(readStored('https://files.example.net/abc.html'), e => e.status === 404);
assert.equal(seen.length, 0);

await assert.rejects(readStored('https://files.example.net/gone.pdf'), e => e.status === 404);

console.log('Stored file reads OK');
