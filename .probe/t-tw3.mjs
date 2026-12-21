import {get, unpackPacker} from './lib.mjs';
const list = await get('https://tw.manhuagui.com/list/');
console.log('list', list.status, list.body.length);
const cards = [...list.body.matchAll(/<a[^>]+href="(\/comic\/\d+\/)"[^>]*>([^<]{0,60})</g)].slice(0, 6).map(m=>[m[1], m[2].trim()]);
console.log(cards);
const first = cards[0][0];
const d = await get('https://tw.manhuagui.com' + first);
const chs = [...new Set([...d.body.matchAll(/href="(\/comic\/\d+\/\d+\.html)"/g)].map(m=>m[1]))].filter(x=>x.startsWith(first.replace(/\/$/,'')));
console.log('detail', d.status, d.body.length, 'own chs', chs.length, chs.slice(0,3));
if (chs.length) {
  const c = await get('https://tw.manhuagui.com' + chs[0]);
  const b = c.body;
  console.log('chapter', c.status, b.length, 'packer', b.includes('function(p,a,c,k,e,d)'));
  const at = b.indexOf('function(p,a,c,k,e,d)');
  const un = at>=0 ? unpackPacker('eval('+b.slice(at)) : null;
  console.log('unpacked', !!un, un && un.length);
  if (un) console.log(un.slice(0,400).replace(/\s+/g,' '));
}
