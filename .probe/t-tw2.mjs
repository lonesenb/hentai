import {get, unpackPacker} from './lib.mjs';
for (const u of ['https://tw.manhuagui.com/comic/49265/929927.html','https://tw.manhuagui.com/comic/60467/']) {
  const r = await get(u);
  const b = r.body || '';
  console.log(u, r.status, b.length, 'SMH', b.includes('SMH'), 'packer', b.includes('function(p,a,c,k,e,d)'), 'imgs', (b.match(/<img/g)||[]).length);
  const at = b.indexOf('function(p,a,c,k,e,d)');
  if (at >= 0) {
    const un = unpackPacker('eval(' + b.slice(at));
    console.log('  unpack', !!un, un && un.length, un && un.slice(0,160).replace(/\s+/g,' '));
  }
  const chs = [...new Set([...b.matchAll(/href="(\/comic\/\d+\/\d+\.html)"/g)].map(m=>m[1]))];
  console.log('  chs', chs.length, chs.slice(0,4));
}
