import {get} from './lib.mjs';
const r = await get('https://tw.manhuagui.com/update/');
console.log('list', r.status, (r.body||'').length);
const links = [...(r.body||'').matchAll(/href="(\/comic\/\d+\/)"/g)].map(m=>m[1]);
console.log('comics', [...new Set(links)].slice(0,5));
const slug = [...new Set(links)][0];
const d = await get('https://tw.manhuagui.com' + slug);
console.log('detail', d.status, d.body.length);
const chs = [...new Set([...d.body.matchAll(/href="(\/comic\/\d+\/\d+\.html)"/g)].map(m=>m[1]))];
console.log('chapters', chs.length, chs.slice(0,3));
if (chs.length) {
  const c = await get('https://tw.manhuagui.com' + chs[0]);
  console.log('chapter', c.status, c.body.length, 'SMH', c.body.includes('SMH'), 'imgData', c.body.includes('imgData'), 'eval', c.body.includes('eval(function'));
  const i = c.body.indexOf('imgData');
  console.log(c.body.slice(Math.max(0,i-200), i+300).replace(/\s+/g,' '));
}
