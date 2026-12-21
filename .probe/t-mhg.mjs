import {get, unpackPacker} from './lib.mjs';
import fs from 'node:fs';
const h = fs.readFileSync('mhg-ch-desktop.html','utf8');
let at = h.indexOf('function(p,a,c,k,e,d)');
console.log('packer at', at);
let tail = h.slice(at);
// build a fake eval( prefix so unpackPacker finds it
const un = unpackPacker('eval(' + tail.slice(0, 20000));
console.log('unpacked?', !!un, un && un.length);
if (un) {
  console.log(un.slice(0, 400));
  const m = /imgData\s*=\s*["']([^"']+)["']/.exec(un);
  console.log('imgData found', !!m, m && m[1].length);
  if (m) {
    const j = await import('./lib.mjs');
    const s = Buffer.from(m[1], 'base64').toString('utf8');
    console.log(s.slice(0, 300));
    const data = JSON.parse(s);
    console.log(Object.keys(data), 'pages', (data.u||[]).length, (data.u||[]).slice(0,3));
  }
}
