import {get, unpackPacker, extractJsArray} from './lib.mjs';
const cases = {
  dm5: ['https://www.dm5.com/m1868295/', 'https://www.dm5.com/m1868295/'],
  kkk: ['https://www.1kkk.com/ch305-1868295/', 'https://www.1kkk.com/ch305-1868295/'],
  mangabz: ['https://www.mangabz.com/m548767/', 'https://www.mangabz.com/m548767/'],
  yy: ['https://www.yymanhua.com/m385185/', 'https://www.yymanhua.com/m385185/'],
};
async function head(url, headers) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, {headers: {'user-agent': (await import('./lib.mjs')).MOBILE_UA, ...headers}, signal: ctl.signal, redirect: 'follow'});
    const b = await r.arrayBuffer();
    return [r.status, r.headers.get('content-type'), b.byteLength, r.url];
  } catch (e) { return [0, String(e.message||e)]; } finally { clearTimeout(t); }
}
for (const [k, [u, ref]] of Object.entries(cases)) {
  const r = await get(u);
  const un = unpackPacker(r.body); const arr = extractJsArray(un||'', 'newImgs');
  if (!arr.length) { console.log(k, 'no imgs'); continue; }
  const img = arr[0];
  console.log(k, 'img', img.slice(0, 90));
  console.log('  noref', await head(img, {}));
  console.log('  ref  ', await head(img, {referer: ref}));
}
