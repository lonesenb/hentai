// 从 sites/*.json 生成插件脚本：只生成实测通过的站点，并记录站点指纹证据。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SITES = path.join(ROOT, 'sites');
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const arg = n => process.argv.find(a => a.startsWith('--' + n + '='))?.slice(n.length + 3);
const only = arg('only');
const wantFamily = arg('family');
const limit = Number(arg('limit') || 0);

const families = {
  kvs: {tpl: 'kvs.js'},
  madara: {tpl: 'madara.js'},
  wp: {tpl: 'wp.js'},
};

// 从页面里推断「卡片路径前缀」：出现次数最多的 /prefix/<数字>/ 形式。
function detectCardPath(html) {
  const tally = new Map();
  for (const m of html.matchAll(/href="(?:https?:\/\/[^"]+)?\/([a-z][a-z0-9_-]{1,18})\/(\d{1,9})(?:[/"?])/g)) {
    const k = '/' + m[1] + '/';
    if (/^\/(page|tag|tags|cat|category|search|user|model|pornstar|photo|photos|album|date)\//.test(k)) continue;
    tally.set(k, (tally.get(k) || 0) + 1);
  }
  let best = '', n = 0;
  for (const [k, v] of tally) if (v > n) { best = k; n = v; }
  return n >= 5 ? best : '';
}
const LIST_CANDIDATES = ['/latest-updates/', '/new-videos/', '/new/', '/latest/', '/most-recent/', '/videos/', '/recent/', '/fresh/', '/latest-updates/1/', '/new/1/'];

// 作品详情路径不一定是 /manga/：/serie/、/oeuvre/、/comic/ 都见过。取两段式链接里出现最多的首段。
const ITEM_SKIP = /^(?:page|tag|tags|genre|genres|category|cat|categoria|genero|the-loai|author|artist|artists|search|user|users|feed|comment|comments|ajax|api|wp-json|wp-admin|wp-content|wp-includes|login|register|lost-password|chapters|chapter|latest|new|popular|adult|language|languages|images|image|assets|static|baca|collections|collection|manga-genre|manga-tag|manga-author|manga-artist|manga-status|manhwa-genre|manhua-genre|comic-genre|comic-author|book-genre|publication-genre|webtoon-genre|tag-manhwa|manhua-tag|raw-manga|manga-raw)$/i;
const ITEM_TAXON = /(?:^|-)(?:genre|genres|tags?|author|artist|status|language|categor(?:y|ia)|cat)$/i;
// 列表页本身不一定挂在作品前缀下：/manga/page/1/ 可能 404，而 / 或 /page/N/ 才是真列表。
function listingBase(url) {
  const p = String(url || '').replace(/^[a-z]+:\/\/[^/]+/i, '').replace(/\?.*$/, '').replace(/page\/\d+\/?(?=$)/i, '');
  const s = '/' + p.split('/').filter(Boolean).join('/');
  return s === '/' ? '/' : s.replace(/\/+$/, '') + '/';
}
function itemPrefix(html, base) {
  const tally = new Map();
  let host = '';
  try { host = new URL(base).hostname; } catch (_) {}
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    let u;
    try { u = new URL(m[1].startsWith('//') ? 'https:' + m[1] : m[1], base); } catch (_) { continue; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') continue;
    if (host && u.hostname !== host) continue;
    const segs = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (segs.length !== 2 || !segs[1] || segs[1].length > 200) continue;
    if (ITEM_SKIP.test(segs[0]) || ITEM_TAXON.test(segs[0])) continue;
    tally.set(segs[0], (tally.get(segs[0]) || 0) + 1);
  }
  if ((tally.get('manga') || 0) >= 8) return {prefix: 'manga', count: tally.get('manga')};
  let best = '', n = 0;
  for (const [k, v] of tally) if (v > n) { best = k; n = v; }
  return {prefix: best, count: n};
}

const MADARA_PROBES = ['/manga/page/1/?m_orderby=latest', '/manga/page/1/', '/page/2/', '/?page=2', '/'];
async function detectMadara(host, site) {
  const probes = [site.listPath, ...MADARA_PROBES.map(x => host + x)].filter(Boolean);
  let last = {status: 0, cards: 0};
  for (const p of probes) {
    const r = await get(p);
    if (r.status !== 200) { last = {status: r.status, cards: 0}; continue; }
    if (/Just a moment|cf-chl|Access Restricted|Enable JavaScript and cookies/.test(r.body)) return {error: 'challenge'};
    // 老口径（只认 /manga/）与新口径（自动识别作品前缀）取并集，避免漏掉已通过的站。
    const legacy = [...r.body.matchAll(/href="[^"]*\/manga\/[^"/]+\/?"/g)].length;
    const {prefix, count} = itemPrefix(r.body, r.url || p);
    if (legacy >= 8 || count >= 8) return {cardPath: '/' + (prefix || 'manga') + '/', cards: Math.max(legacy, count), html: r.body, url: r.url || p};
    last = {status: r.status, cards: Math.max(legacy, count)};
  }
  return {error: 'madara ' + last.status + '/' + last.cards};
}
async function detectKvs(host, site) {
  const home = await get(host + '/');
  if (home.status !== 200) return {error: 'home ' + home.status};
  const cardPath = site.cardPath || detectCardPath(home.body);
  if (!cardPath) return {error: 'no card path'};
  const re = new RegExp('href="[^"]*' + cardPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\d{1,9}/', 'g');
  const paths = site.listPath ? [site.listPath, ...LIST_CANDIDATES] : LIST_CANDIDATES;
  for (const p of paths) {
    const r = await get(host + p);
    if (r.status !== 200) continue;
    const cards = [...r.body.matchAll(re)].length;
    if (cards >= 8) return {cardPath, listPath: p, cards, html: r.body, url: r.url || host + p};
  }
  return {error: 'no listing path', cardPath};
}

async function get(url, referer) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25000);
  try {
    const res = await fetch(url, {
      signal: ctl.signal, redirect: 'follow',
      headers: {'user-agent': UA, accept: 'text/html,*/*', 'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8', ...(referer ? {referer} : {})},
    });
    const body = await res.text();
    return {status: res.status, body, url: res.url || url};
  } catch (err) {
    return {status: 0, body: '', error: String(err.message || err), url};
  } finally { clearTimeout(timer); }
}

const bare = h => String(h).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');

function hostsIn(html, base) {
  const out = new Set();
  for (const m of html.matchAll(/(?:src|data-src|data-lazy-src|data-original)="(\/\/[^"' ]+|\/[^"' ]+)"/g)) {
    const v = m[1].startsWith('//') ? 'https:' + m[1] : m[1];
    try { out.add(bare(new URL(v, base).hostname)); } catch (_) {}
  }
  return out;
}

const files = fs.readdirSync(SITES).filter(f => f.endsWith('.json') && f !== 'audit.json' && f !== 'gen-report.json');
const report = [];
const seen = new Set();

for (const file of files) {
  const data = JSON.parse(fs.readFileSync(path.join(SITES, file), 'utf8'));
  for (const site of data.sites || []) {
    const fam = site.family || data.family || 'kvs';
    if (!families[fam]) continue;
    if (wantFamily && fam !== wantFamily) continue;
    if (only && site.key !== only) continue;
    if (limit && report.filter(r => r.ok).length >= limit) continue;
    if (seen.has(site.key)) continue;
    let host = String(site.host || '').replace(/\/+$/, '');
    if (!/^https?:\/\//.test(host)) host = 'https://' + host;
    const f = families[fam];
    let det;
    if (fam === 'kvs') {
      det = await detectKvs(host, site);
    } else {
      det = await detectMadara(host, site);
    }
    if (det.error) { report.push({key: site.key, fam, ok: false, why: det.error}); continue; }
    if (/Just a moment|cf-chl|Access Restricted|Enable JavaScript and cookies/.test(det.html)) { report.push({key: site.key, fam, ok: false, why: 'challenge'}); continue; }
    const cards = det.cards;
    const domains = new Set([bare(host)]);
    for (const h of hostsIn(det.html, det.url)) {
      if (domains.size < 10 && h && !/google|facebook|twitter|yandex|cloudflare|jsdelivr|gstatic|w3\.org/.test(h)) domains.add(h);
    }
    const hostEsc = bare(host).replace(/\./g, '\\.');
    const base = {
      key: site.key,
      name: site.name || site.key,
      language: site.lang || 'en',
      color: site.color || (fam === 'kvs' ? '#1E88E5' : '#8E44AD'),
      homepage: host,
      description: site.description || (fam === 'kvs' ? '综合成人视频，支持最新、热门与搜索' : '在线漫画，支持最新、热门与搜索'),
      domains: [...domains],
      BASE: host,
      imageHeaders: {Referer: host + '/'},
      media: {mode: 'native', origin: host, scope: 'session'},
    };
    const cfg = fam === 'kvs' ? {
      ...base,
      cardPath: det.cardPath,
      pathLatest: det.listPath,
      pathPopular: '/most-popular/',
      pathTop: '/top-rated/',
      searchMode: site.searchPath === '/?s=' ? 'query' : 'path',
      trailing: !!site.trailing,
      linkPatterns: [hostEsc + '/video/(\\d{1,9})/([^/?#]+)'],
      idPattern: '^\\d{1,9}/[A-Za-z0-9_-]{1,240}$',
    } : {
      ...base,
      mangaPath: listingBase(det.url) || '/manga/',
      itemPath: det.cardPath || '/manga/',
      pathRe: '',
      linkPatterns: [hostEsc + '/(?:manga|comic|manhua|series|serie|oeuvre)/([^/?#]+)'],
      idPattern: '^[A-Za-z0-9_\\-%.]{1,200}$',
    };
    const tpl = fs.readFileSync(path.join(ROOT, 'templates', f.tpl), 'utf8');
    fs.writeFileSync(path.join(ROOT, site.key + '.js'), '(function () {\nconst CFG = ' + JSON.stringify(cfg, null, 2) + ';\n' + tpl + '\n})();\n');
    seen.add(site.key);
    report.push({key: site.key, fam, ok: true, cards, domains: [...domains].length});
  }
}

fs.writeFileSync(path.join(SITES, 'gen-report.json'), JSON.stringify(report, null, 1));
const ok = report.filter(r => r.ok);
console.log(`生成 ${ok.length} / 检查 ${report.length}`);
const byFam = {};
for (const r of ok) byFam[r.fam] = (byFam[r.fam] || 0) + 1;
console.log(' ', JSON.stringify(byFam));
for (const r of report.filter(r => !r.ok).slice(0, 15)) console.log('  ×', r.key, r.fam, r.why);
