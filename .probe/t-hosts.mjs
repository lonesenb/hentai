import {MOBILE_UA} from './lib.mjs';
async function probe(u, ref) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(u, {headers: {'user-agent': MOBILE_UA, ...(ref ? {referer: ref} : {})}, signal: ctl.signal});
    const b = await r.arrayBuffer();
    return `${r.status} ${r.headers.get('content-type')} ${b.byteLength}`;
  } catch (e) { return 'ERR ' + e.message.slice(0, 40); } finally { clearTimeout(t); }
}
const cases = [
  ['mhg', '/ps2/g/Game/act_01/000001.png.webp?e=1798170068&m=6xgTnL8qr9uOX_cCZ49-Ig', 'https://www.manhuagui.com/comic/11227/114272.html'],
  ['tw', '/ps3/26/12/62716/' + encodeURI('短篇') + '/001.jpg.webp?e=1798251735&m=xHEaZq1owGpnZyq-g4nZlw', 'https://tw.manhuagui.com/comic/62716/929902.html'],
];
for (const [tag, path, ref] of cases) {
  for (const h of ['i', 'eu', 'us', 'eu1']) {
    console.log(tag, h, await probe(`https://${h}.hamreus.com${path}`, ref));
  }
}
