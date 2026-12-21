import {get, MOBILE_UA} from './lib.mjs';
async function probe(u, hdrs = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(u, {headers: {'user-agent': MOBILE_UA, ...hdrs}, signal: ctl.signal});
    const b = await r.arrayBuffer();
    return `${r.status} ${r.headers.get('content-type')} ${b.byteLength}`;
  } catch (e) { return 'ERR ' + e.message; } finally { clearTimeout(t); }
}
const mhg = 'https://cf.mhgui.com/ps2/g/Game/act_01/000001.png.webp';
console.log('mhg', await probe(mhg));
console.log('mhg ref', await probe(mhg, {referer: 'https://www.manhuagui.com/comic/11227/114272.html'}));
const base = 'https://cf.mhgui.com/ps3/26/12/62716/' + encodeURIComponent('短篇') + '/001.jpg.webp';
console.log('tw plain', await probe(base));
console.log('tw sl', await probe(base + '?e=1798251735&m=xHEaZq1owGpnZyq-g4nZlw'));
const p = encodeURI('/ps3/26/12/62716/短篇/001.jpg.webp');
console.log('tw sl2', await probe('https://cf.mhgui.com' + p + '?e=1798251735&m=xHEaZq1owGpnZyq-g4nZlw'));
