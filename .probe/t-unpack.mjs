import {get, unpackPacker, extractJsArray} from './lib.mjs';
const targets = {
  dm5: 'https://www.dm5.com/m1868295/',
  kkk: 'https://www.1kkk.com/ch305-1868295/',
  mangabz: 'https://www.mangabz.com/m548767/',
  yy: 'https://www.yymanhua.com/m385185/',
};
for (const [k, u] of Object.entries(targets)) {
  const r = await get(u);
  const un = unpackPacker(r.body);
  let arr = un ? extractJsArray(un, 'newImgs') : [];
  console.log(k, r.status, r.url, 'unpack', !!un, 'len', un ? un.length : 0, 'imgs', arr.length);
  if (arr.length) console.log('  first', arr[0], '\n  last', arr[arr.length-1]);
  else console.log('  head', (un||r.body).slice(0,200).replace(/\s+/g,' '));
}
