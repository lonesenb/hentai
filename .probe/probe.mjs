// 探测 zh-comic.json 各站列表页：状态、大小、卡片候选计数。
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..');
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'sites/zh-comic.json'), 'utf8'));
const only = process.argv[2];
async function get(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(url, {headers: {'user-agent': UA, accept: 'text/html,*/*', 'accept-language': 'zh-CN,zh;q=0.9'}, signal: ctl.signal, redirect: 'follow'});
    const body = await r.text();
    return {status: r.status, body, url: r.url};
  } catch (e) { return {status: 0, body: '', error: String(e.message || e), url}; }
  finally { clearTimeout(t); }
}
const rows = [];
for (const s of data.sites) {
  if (only && s.key !== only) continue;
  const base = String(s.host).replace(/\/+$/, '');
  let u = s.list?.url || '/';
  u = u.replace('%d', '1');
  const url = /^https?:/.test(u) ? u : base + u;
  const r = await get(url);
  fs.writeFileSync(path.join(ROOT, '.probe', s.key + '-list.html'), r.body || '');
  const hrefs = [...(r.body || '').matchAll(/href="([^"]+)"/g)].map(m => m[1]);
  const abs = hrefs.filter(h => /\.html|^\/[^/]+\/?$|comic|manga|manhua|book|album|chapter|comics/.test(h)).length;
  rows.push({key: s.key, mode: s.pages?.mode, status: r.status, bytes: (r.body || '').length, hrefs: hrefs.length, interesting: abs, final: r.url, err: r.error});
  console.log([s.key.padEnd(16), String(s.pages?.mode).padEnd(14), r.status, String((r.body || '').length).padEnd(8), 'hrefs=' + hrefs.length, r.error || ''].join(' '));
}
fs.writeFileSync(path.join(ROOT, '.probe', 'list-report.json'), JSON.stringify(rows, null, 1));
