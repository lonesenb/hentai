import {get} from './lib.mjs';
function b64(s) {
  try { const d = Buffer.from(s + '='.repeat((4 - s.length % 4) % 4), 'base64').toString('utf8'); return d; } catch { return ''; }
}
const c = await get('https://tw.manhuagui.com/comic/62716/929902.html');
const b = c.body;
const i = b.indexOf(",\x27", b.indexOf('function(p,a,c,k,e,d)') + 300);
const at = b.indexOf('function(p,a,c,k,e,d)');
const j = b.indexOf('}(', at) + 2;
// p string end -> find ,<a>,<c>,
const pEnd = b.indexOf("',", j);
const kRest = b.slice(pEnd + 2);
const nums = /^(\d+),(\d+),'/.exec(kRest);
console.log('nums', nums && nums.slice(1));
const kStart = pEnd + 2 + nums[0].length - 1;
const kEnd = b.indexOf("'[", kStart + 1);
const k = b.slice(kStart + 1, kEnd);
console.log('k len', k.length, k.slice(0, 40));
const dec = b64(k);
console.log('b64 dec head', dec.slice(0, 60).replace(/[^\x20-\x7e]/g, '.'));
const tokens = k.includes('|') ? k.split('|') : (dec.includes('|') ? dec.split('|') : [k]);
console.log('tokens', tokens.length);
for (const t of tokens) {
  if (t.length > 100) {
    const d = b64(t);
    if (d.includes('"u"')) { console.log('FOUND token', t.length, d.slice(0, 200)); }
  }
}
