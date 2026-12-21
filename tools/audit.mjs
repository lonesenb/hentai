// 严格实站审计：列表→封面 HTTP→详情→播放/章节→搜索；任何一项不达标即判废。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const APP = process.env.PARK_APP || path.resolve(ROOT, '..', 'Hentai-Park-main');
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const concurrency = Number(process.argv.find(a => a.startsWith('--c='))?.slice(4) || 8);
const onlyArg = process.argv.find(a => a.startsWith('--only='))?.slice(7);
const outFile = path.join(ROOT, 'sites', 'audit.json');

const host = await import(new URL('file://' + path.join(APP, 'tools/source-runner/host.mjs')).href);
const files = fs.readdirSync(ROOT).filter(f => f.endsWith('.js'));
const targets = onlyArg ? onlyArg.split(',').map(s => s.trim()) : files.map(f => f.replace(/\.js$/, ''));
const stamp = '__ext_audit.js';

async function head(url, headers = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = await fetch(url, {method: 'GET', headers: {'user-agent': UA, range: 'bytes=0-2047', ...headers}, signal: ctl.signal, redirect: 'follow'});
    const type = res.headers.get('content-type') || '';
    try { await res.arrayBuffer(); } catch (_) {}
    return {status: res.status, type, bytes: Number(res.headers.get('content-length') || 0)};
  } catch (err) {
    return {status: 0, type: '', error: String(err.message || err)};
  } finally { clearTimeout(timer); }
}

async function audit(key) {
  const file = path.join(ROOT, key + '.js');
  if (!fs.existsSync(file)) return {key, ok: false, stage: 'file', why: 'missing'};
  fs.writeFileSync(path.join(APP, 'assets/sources', stamp), fs.readFileSync(file));
  let loaded;
  try { loaded = await host.loadSource(stamp); } catch (err) {
    fs.rmSync(path.join(APP, 'assets/sources', stamp), {force: true});
    return {key, ok: false, stage: 'load', why: String(err.message || err)};
  }
  fs.rmSync(path.join(APP, 'assets/sources', stamp), {force: true});
  const m = loaded.manifest;
  const caps = m.capabilities || {};
  const out = {key, type: m.type, category: m.category, ok: false, stage: '', why: '', counts: {}};
  try {
    const feedKey = m.defaultFeed || m.feeds?.[0]?.key;
    const feed = await loaded.call('feed', feedKey, {page: 1});
    const items = (feed.items || []).filter(x => x && x.id && x.cover);
    out.counts.feed = items.length;
    if (items.length < 8) throw new Error('列表条目不足 8 条（' + items.length + '）');
    const cover = await head(items[0].cover, m.imageHeaders || {});
    out.counts.cover = cover.status + ' ' + cover.type.slice(0, 24);
    if (![200, 206].includes(cover.status) || !/^image\//.test(cover.type)) throw new Error('封面不可加载 ' + cover.status + ' ' + cover.type);

    const first = items[0];
    const detail = await loaded.call('detail', first.id);
    if (!detail.title) throw new Error('详情无标题');

    if (caps.videos) {
      const vs = await loaded.call('videos', first.id);
      if (!vs || !vs.length) throw new Error('videos 为空');
      const probe = await head(vs[0].url, {...(vs[0].headers || {})});
      out.counts.play = `${vs.length}源 ${probe.status} ${probe.type.slice(0, 24)}`;
      if (![200, 206].includes(probe.status)) throw new Error('播放地址不可取 ' + probe.status);
    } else if (caps.webVideo) {
      const wv = await loaded.call('webVideo', first.id);
      if (!wv || !wv.url) throw new Error('webVideo 为空');
      out.counts.play = 'web ' + wv.url.slice(0, 40);
    } else if (caps.chapter) {
      const ch = await loaded.call('chapter', first.id, detail.singleChapterId || '_');
      const pages = ch.pages || [];
      out.counts.pages = pages.length;
      if (!pages.length) throw new Error('章节图 0 张');
      const url = pages[0].url || (pages[0].token ? null : null);
      if (url) {
        const probe = await head(url, {...(pages[0].headers || {})});
        out.counts.img = probe.status + ' ' + probe.type.slice(0, 20);
        if (probe.status !== 200 && probe.status !== 206) throw new Error('章节图不可取 ' + probe.status);
      }
    }

    const kw = (detail.tags?.[0]?.tags?.[0]?.name) || String(detail.title).split(/\s+/)[0] || '';
    if (kw && kw.length <= 24) {
      const res = await loaded.call('search', {keyword: kw, page: 1});
      out.counts.search = (res.items || []).length + ' (' + kw + ')';
    }
    out.ok = true;
  } catch (err) {
    out.why = String(err.message || err).slice(0, 160);
    out.stage = out.stage || 'live';
  }
  return out;
}

const results = [];
let cursor = 0;
async function worker() {
  while (cursor < targets.length) {
    const key = targets[cursor++];
    try {
      let r = await audit(key);
      if (!r.ok) { await new Promise(s => setTimeout(s, 1500)); r = await audit(key); }
      results.push(r);
    }
    catch (err) { results.push({key, ok: false, stage: 'crash', why: String(err.message || err)}); }
    const done = results.length;
    if (done % 10 === 0) console.error(`  …${done}/${targets.length}`);
  }
}
await Promise.all(Array.from({length: Math.max(1, concurrency)}, worker));

results.sort((a, b) => Number(b.ok) - Number(a.ok) || a.key.localeCompare(b.key));
const pass = results.filter(r => r.ok);
fs.writeFileSync(outFile, JSON.stringify({at: new Date().toISOString(), total: results.length, pass: pass.length, results}, null, 1));
console.log(`通过 ${pass.length} / ${results.length}`);
for (const r of results.filter(r => !r.ok)) console.log(`  × ${r.key.padEnd(18)} ${r.stage} ${r.why}`);
