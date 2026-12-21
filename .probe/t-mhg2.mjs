import {get, unpackPacker} from './lib.mjs';
for (const u of ['https://tw.manhuagui.com/comic/62716/929902.html','https://www.manhuagui.com/comic/11227/114272.html']) {
  const c = await get(u);
  const b = c.body;
  const at = b.indexOf('function(p,a,c,k,e,d)');
  const un = at >= 0 ? unpackPacker('eval(' + b.slice(at)) : null;
  console.log('\n', u, c.status, b.length, 'unpack', !!un, un && un.length);
  if (un) console.log(un.slice(0, 600).replace(/\s+/g, ' '));
}
