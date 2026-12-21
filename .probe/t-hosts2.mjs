import {MOBILE_UA} from './lib.mjs';
async function probe(u) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(u, {headers: {'user-agent': MOBILE_UA, referer: 'https://www.manhuagui.com/'}, signal: ctl.signal});
    const b = await r.arrayBuffer();
    return `${r.status} ${r.headers.get('content-type')} ${b.byteLength}`;
  } catch (e) { return 'ERR'; } finally { clearTimeout(t); }
}
const path = '/ps2/g/Game/act_01/000001.png.webp?e=1798170068&m=6xgTnL8qr9uOX_cCZ49-Ig';
for (const h of ['us','us1','us2','us3','eu2','i']) console.log(h, await probe(`https://${h}.hamreus.com${path}`));
