// 中文/亚洲向非 KVS 视频站生成器：读 sites/zhvideo.json，逐站实探（列表/封面/详情/播放/搜索），
// 只有五关全过的站才产出根目录 <key>.js，并把实测数字写回 sites/zhvideo.json 的 evidence。
// 用法：node tools/gen-zhvideo.mjs [--only=key1,key2] [--dry]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const APP = process.env.PARK_APP || path.resolve(ROOT, '..', 'Hentai-Park-main');
const SITES_FILE = path.join(ROOT, 'sites', 'zhvideo.json');
const TEMPLATE_FILE = path.join(ROOT, 'templates', 'zhvideo.js');
const STAMP = '__zhvideo_probe.js';
// 与 tools/audit.mjs 完全一致的 UA / Range：本地实探即审计口径。
const UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

const onlyArg = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const dry = process.argv.includes('--dry');
const only = onlyArg ? onlyArg.split(',').map((s) => s.trim()).filter(Boolean) : null;

const host = await import(new URL('file://' + path.join(APP, 'tools/source-runner/host.mjs')).href);
const template = fs.readFileSync(TEMPLATE_FILE, 'utf8');
const db = JSON.parse(fs.readFileSync(SITES_FILE, 'utf8'));

async function probe(url, headers = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'user-agent': UA, range: 'bytes=0-2047', ...headers },
      signal: ctl.signal,
      redirect: 'follow',
    });
    try {
      await res.arrayBuffer();
    } catch (_) {}
    return {
      status: res.status,
      type: String(res.headers.get('content-type') || ''),
      bytes: Number(res.headers.get('content-length') || 0),
      final: res.url,
    };
  } catch (err) {
    return {status: 0, type: '', bytes: 0, error: String(err.message || err).slice(0, 80)};
  } finally {
    clearTimeout(timer);
  }
}

async function page(url) {
  try {
    const res = await fetch(url, {
      headers: {'user-agent': UA, accept: 'text/html,*/*'},
      redirect: 'follow',
    });
    const body = await res.text();
    return {status: res.status, bytes: body.length, body};
  } catch (err) {
    return {status: 0, bytes: 0, body: '', error: String(err.message || err).slice(0, 80)};
  }
}

function buildSource(cfg) {
  return '(function () {\nconst CFG = ' + JSON.stringify(cfg, null, 2) + ';\n' + template + '\n})();\n';
}

function keywordOf(detail, first) {
  const tag = detail?.tags?.[0]?.name;
  if (tag && String(tag).length <= 24) return String(tag);
  const word = String(detail?.title || first?.title || '').split(/\s+/)[0] || '';
  return word.length <= 24 ? word : '';
}

async function checkSite(site) {
  const {evidence: _drop, ...cfg} = site;
  const evidence = {checkedAt: new Date().toISOString()};
  fs.writeFileSync(path.join(APP, 'assets', 'sources', STAMP), buildSource(cfg));
  let loaded;
  try {
    loaded = await host.loadSource(STAMP);
  } catch (err) {
    fs.rmSync(path.join(APP, 'assets', 'sources', STAMP), {force: true});
    evidence.load = {ok: false, why: String(err.message || err).slice(0, 160)};
    return {key: cfg.key, pass: false, evidence};
  }
  fs.rmSync(path.join(APP, 'assets', 'sources', STAMP), {force: true});

  const manifest = loaded.manifest || {};
  const imageHeaders = manifest.imageHeaders || {};
  evidence.manifest = {
    key: manifest.key,
    type: manifest.type,
    category: manifest.category,
    domains: manifest.domains || [],
    capabilities: manifest.capabilities || {},
  };

  // 0) 首页裸探（不看 DOM，只看这个站对 Node 是否友好）
  const home = await page(cfg.host + '/');
  evidence.home = {status: home.status, bytes: home.bytes};

  let items = [];
  let first = null;
  let detail = null;
  let videos = [];
  let keyword = '';
  let searchItems = 0;

  // 1) 列表
  const feedKey = manifest.defaultFeed || manifest.feeds?.[0]?.key;
  try {
    const feed = await loaded.call('feed', feedKey, {page: 1});
    items = (feed.items || []).filter((x) => x && x.id && x.cover);
    first = items[0] || null;
    evidence.list = {
      ok: items.length >= 8,
      cards: items.length,
      hasNext: Boolean(feed.hasNext),
      sample: first ? {id: first.id, title: String(first.title).slice(0, 50), cover: String(first.cover).slice(0, 100)} : null,
    };
  } catch (err) {
    evidence.list = {ok: false, cards: 0, why: String(err.message || err).slice(0, 160)};
    return {key: cfg.key, pass: false, evidence};
  }

  // 2) 封面
  if (first) {
    const cover = await probe(first.cover, imageHeaders);
    evidence.cover = {
      ok: [200, 206].includes(cover.status) && /^image\//.test(cover.type),
      status: cover.status,
      type: cover.type,
      bytes: cover.bytes,
      url: String(first.cover).slice(0, 110),
    };
  }

  // 3) 详情
  try {
    detail = await loaded.call('detail', first.id);
    evidence.detail = {
      ok: Boolean(detail && detail.title),
      status: 200,
      title: String(detail?.title || '').slice(0, 90),
      cover: String(detail?.cover || '').slice(0, 100),
      tags: (detail?.tags || []).map((t) => t.name).slice(0, 6),
      url: String(detail?.url || '').slice(0, 100),
    };
  } catch (err) {
    evidence.detail = {ok: false, why: String(err.message || err).slice(0, 160)};
    return {key: cfg.key, pass: false, evidence};
  }

  // 4) 播放
  try {
    videos = await loaded.call('videos', first.id);
    const v0 = videos[0];
    const play = await probe(v0.url, v0.headers || {});
    evidence.play = {
      ok: [200, 206].includes(play.status),
      sources: videos.length,
      status: play.status,
      type: play.type,
      bytes: play.bytes,
      format: v0.format,
      url80: String(v0.url).slice(0, 80),
    };
  } catch (err) {
    evidence.play = {ok: false, sources: 0, why: String(err.message || err).slice(0, 160)};
  }

  // 5) 搜索
  keyword = keywordOf(detail, first);
  if (keyword) {
    try {
      const res = await loaded.call('search', {keyword, page: 1});
      searchItems = (res.items || []).length;
      evidence.search = {ok: searchItems >= 1, items: searchItems, keyword};
    } catch (err) {
      evidence.search = {ok: false, items: 0, keyword, why: String(err.message || err).slice(0, 120)};
    }
  } else {
    evidence.search = {ok: false, items: 0, keyword: '', why: '详情没有可用关键词'};
  }

  const pass = Boolean(
    evidence.list?.ok &&
      evidence.cover?.ok &&
      evidence.detail?.ok &&
      evidence.play?.ok &&
      (evidence.search?.items || 0) >= 1
  );
  return {key: cfg.key, pass, evidence};
}

const targets = db.sites.filter((s) => !only || only.includes(s.key));
const results = [];
for (const site of targets) {
  process.stderr.write(`… 探测 ${site.key} (${site.host})\n`);
  const r = await checkSite(site);
  results.push(r);
  const e = r.evidence;
  const line = [
    r.key.padEnd(12),
    r.pass ? 'PASS' : 'FAIL',
    `home=${e.home?.status ?? '-'}/${e.home?.bytes ?? '-'}`,
    `list=${e.list?.cards ?? '-'}`,
    `cover=${e.cover?.status ?? '-'} ${String(e.cover?.type || '').slice(0, 12)}`,
    `detail=${e.detail?.ok ? 'ok' : 'no'}`,
    `play=${e.play?.status ?? '-'} ${String(e.play?.type || '').slice(0, 16)}`,
    `search=${e.search?.items ?? '-'}`,
  ].join('  ');
  console.log(line);
  if (!r.pass) {
    const why =
      e.list?.why || e.cover?.ok === false ? '封面/列表未过' : e.play?.why || e.detail?.why || '未通过';
    if (why) console.log('   ↳', why);
  }
}

// 写回 evidence + 产出插件
const byKey = new Map(results.map((r) => [r.key, r]));
for (const site of db.sites) {
  const r = byKey.get(site.key);
  if (!r) continue;
  site.evidence = {pass: r.pass, ...r.evidence};
  const outFile = path.join(ROOT, site.key + '.js');
  if (r.pass && !dry) {
    const {evidence: _e, ...cfg} = site;
    fs.writeFileSync(outFile, buildSource(cfg));
    console.log(`  ✔ 生成 ${site.key}.js (${fs.statSync(outFile).size} B)`);
  }
}

db.generated = new Date().toISOString().slice(0, 10);
db.sites.sort((a, b) => Number(b.evidence?.pass) - Number(a.evidence?.pass) || a.key.localeCompare(b.key));
if (!dry) fs.writeFileSync(SITES_FILE, JSON.stringify(db, null, 2) + '\n');
const passCount = results.filter((r) => r.pass).length;
console.log(`\n通过 ${passCount}/${results.length}；sites/zhvideo.json 共 ${db.sites.length} 条`);
