import {get} from './lib.mjs';
import fs from 'node:fs';
import {execSync} from 'node:child_process';
const h = fs.readFileSync('raw-ch.html', 'utf8');
const m = /<script type="application\/octet-stream" class="mr-state">([^<]+)<\/script>/.exec(h);
const b = Buffer.from(m[1], 'base64');
const p = b.subarray(33); const out = Buffer.alloc(p.length);
for (let i = 0; i < p.length; i++) out[p.length - 1 - i] = p[i] ^ b[1 + (i % 32)];
let i = 0; const cnt = out.readUInt32LE(0); i = 4;
for (let k = 0; k < cnt; k++) {
  const rid = out.subarray(i, i + 8).toString('hex'); i += 8;
  const ln = out.readUInt32LE(i); i += 4;
  const url = out.subarray(i, i + ln).toString('utf8'); i += ln;
  console.log(rid, url);
  const r = await get(url);
  console.log('  ->', r.status, r.headers.get('content-type'), (r.body || '').length);
  const img = await fetch(url, {headers: {'user-agent': (await import('./lib.mjs')).MOBILE_UA}});
  console.log('  bytes', img.status, img.headers.get('content-type'), (await img.arrayBuffer()).byteLength);
}
