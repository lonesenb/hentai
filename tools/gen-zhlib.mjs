#!/usr/bin/env node
// 从 sites/zhlib.json 生成中文图集(comic/gallery)与小说(novel)插件。
// 抓取一律 python3 + curl_cffi(impersonate=chrome)：App 网络栈对 CF 站恒 403，本脚本先逐站实测再落盘。
// 输出格式固定为：(() => { const CFG = {...}; <templates/zhlib.js> })()。
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const JSON_PATH = path.join(ROOT, 'sites/zhlib.json');
const TPL_PATH = path.join(ROOT, 'templates/zhlib.js');
const TMP = '/tmp/gn';
const arg = n => process.argv.find(a => a.startsWith('--' + n + '='))?.slice(n.length + 3);
const only = arg('only');
const dry = process.argv.includes('--dry');

const TPL = fs.readFileSync(TPL_PATH, 'utf8').trimEnd();
const DATA = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
const want = only ? new Set(only.split(',').map(s => s.trim()).filter(Boolean)) : null;
const sites = (DATA.sites || []).filter(s => !want || want.has(s.key));

fs.mkdirSync(TMP, {recursive: true});
const PROBE = path.join(TMP, 'zhlib_probe.py');
fs.writeFileSync(PROBE, String.raw`# -*- coding: utf-8 -*-
# 逐站实测：feed/cover/detail/chapter|textChapter/search，与 templates/zhlib.js 同规则。
import json, re, sys
from urllib.parse import urljoin, urlparse, urldefrag
from curl_cffi import requests as creq

UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
IMG_RE = re.compile(r'<img\b[^>]*>', re.I)
ATTR_RE = re.compile(r'''(data-src|data-lazy-src|data-original|data-echo|src)\s*=\s*(['"])(.*?)\2''', re.I | re.S)
ANCHOR_RE = re.compile(r'<a\b([^>]*)>([\s\S]{0,300}?)</a>', re.I)
HREF_RE = re.compile(r'''href\s*=\s*(['"])([^'"]*)\1''', re.I)
TAG_RE = re.compile(r'<[^>]+>')
PRIVATE = re.compile(r'^https?://(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|localhost)', re.I)

def sess():
    return creq.Session(impersonate='chrome')

S = sess()

def fetch(url, referer=None):
    h = {'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml,image/webp,*/*'}
    if referer:
        h['Referer'] = referer
    try:
        r = S.get(url, headers=h, timeout=30, allow_redirects=True)
        return r.status_code, r.headers.get('content-type', ''), r.content, r.text
    except Exception as exc:
        return 0, '', b'', ''

def probe_img(url, referer=None):
    st, ct, body, _ = fetch(url, referer)
    return st, ct.split(';')[0].strip(), len(body)

def text_of(html):
    s = re.sub(r'<script[\s\S]*?</script>|<style[\s\S]*?</style>', ' ', html, flags=re.I)
    s = re.sub(r'<br\s*/?>|</p>|</div>|</h\d>', '\n', s, flags=re.I)
    s = TAG_RE.sub(' ', s)
    s = s.replace('&nbsp;', ' ').replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&#39;', "'")
    return s

def strip(s):
    return re.sub(r'\s+', ' ', TAG_RE.sub(' ', s)).strip()

def absu(base, raw):
    raw = (raw or '').strip()
    if raw.startswith('http://'):
        raw = 'https://' + raw[7:]
    if not raw or raw.startswith('data:') or raw.startswith('javascript:'):
        return ''
    if raw.startswith('//'):
        raw = 'https:' + raw
    try:
        u = urljoin(base if base.endswith('/') else base + '/', raw)
    except Exception:
        return ''
    u = urldefrag(u)[0]
    return u if u.startswith('http') else ''

def keep_img(u, cfg):
    if not u or PRIVATE.match(u):
        return False
    typed = re.search(r'\.(jpe?g|png|webp|gif|avif|bmp)([!?#]|$)', u, re.I)
    bare = (cfg.get('list') or {}).get('allowNoExt') and not re.search(r'\.(?:html?|php|css|js|json|xml|txt|apk|zip)([?#]|$)', u, re.I) and len(u) > 32
    if not typed and not bare:
        return False
    skip = (cfg.get('list') or {}).get('coverSkip')
    if skip and re.search(skip, u, re.I):
        return False
    return True

def img_src(tag):
    best = ''
    for m in ATTR_RE.finditer(tag):
        v = (m.group(3) or '').strip()
        if not v:
            continue
        if m.group(1).lower() == 'src':
            if not best:
                best = v
        else:
            return v
    return best

def cards(html, base, cfg):
    lst = cfg.get('list') or {}
    item_re = re.compile(lst.get('itemRe') or r'$^')
    skip = re.compile(lst.get('skip')) if lst.get('skip') else None
    out, seen = [], set()
    for m in ANCHOR_RE.finditer(html):
        hm = HREF_RE.search(m.group(1) or '')
        if not hm:
            continue
        url = absu(base, hm.group(2))
        if not url:
            continue
        p = urlparse(url).path or '/'
        if skip and skip.search(p):
            continue
        mm = item_re.search(p)
        if not mm:
            continue
        parts = [g for g in mm.groups() if g]
        if not parts:
            continue
        wid = '/'.join(parts)
        if wid in seen:
            continue
        title = strip(m.group(2))
        if len(title) < 2 or len(title) > 120:
            continue
        win = html[max(0, m.start() - 1600):m.end() + 1600]
        cover = ''
        for im in IMG_RE.finditer(win):
            u = absu(base, img_src(im.group(0)))
            if keep_img(u, cfg):
                cover = u
                break
        if not cover and (lst.get('coverFrom') != 'detail'):
            continue
        seen.add(wid)
        out.append({'id': wid, 'title': title, 'cover': cover, 'url': url})
        if len(out) >= 60:
            break
    return out

def div_block(html, sel):
    # 支持 #id / .cls / tag#id / tag.cls 的简易定位，按 div 嵌套配对取整块。
    if sel.startswith('#'):
        pat = r'<([a-z0-9]+)\b[^>]*id\s*=\s*["\']%s["\'][^>]*>' % re.escape(sel[1:])
    elif sel.startswith('.'):
        pat = r'<([a-z0-9]+)\b[^>]*class\s*=\s*["\'][^"\']*\b%s\b[^"\']*["\'][^>]*>' % re.escape(sel[1:])
    else:
        mm = re.match(r'([a-z0-9]+)([#.].+)$', sel, re.I)
        if not mm:
            if re.fullmatch(r'[a-z0-9]+', sel or '', re.I):
                mm2 = re.search(r'<%s\b[^>]*>' % re.escape(sel), html, re.I)
                if not mm2:
                    return ''
                tag = sel.lower()
                i = mm2.start()
                depth = 0
                for t in re.finditer(r'<(/?)%s\b' % tag, html[i:], re.I):
                    if t.group(1):
                        depth -= 1
                        if depth == 0:
                            return html[i:i + t.end() + 2]
                    else:
                        depth += 1
                return html[i:i + 40000]
            return ''
        tag, rest = mm.group(1), mm.group(2)
        if rest.startswith('#'):
            pat = r'<(%s)\b[^>]*id\s*=\s*["\']%s["\'][^>]*>' % (tag, re.escape(rest[1:]))
        else:
            pat = r'<(%s)\b[^>]*class\s*=\s*["\'][^"\']*\b%s\b[^"\']*["\'][^>]*>' % (tag, re.escape(rest[1:]))
    m = re.search(pat, html, re.I)
    if not m:
        return ''
    tag = m.group(1).lower()
    depth = 0
    i = m.start()
    for t in re.finditer(r'<(/?)%s\b' % tag, html[i:], re.I):
        if t.group(1):
            depth -= 1
            if depth == 0:
                return html[m.start():i + t.end() + 2]
        else:
            depth += 1
    return html[m.start():m.start() + 40000]

TEXT_BASE = ['#content', '#chaptercontent', '#booktxt', '.read-content', '.content', '#htmlContent', 'article']
TEXT_EXTRA = ['.read_chapterDetail', '#nr1', '#txt', '.showtxt', '.text', '#booktext', '.neirong', '#article', '.article-content', '#booktxt']

def text_sels(cfg):
    out = []
    for sel in TEXT_BASE + TEXT_EXTRA + list((cfg.get('text') or {}).get('sel') or []):
        if sel and sel not in out:
            out.append(sel)
    return out

def best_text(html, sels):
    best, blen = '', 0
    for sel in sels or []:
        blk = div_block(html, sel)
        if not blk:
            continue
        t = text_of(blk)
        if len(t) > blen:
            best, blen = t, len(t)
    return best

def paragraphs(raw, noise):
    noise_re = re.compile(noise) if noise else None
    out = []
    for line in re.split(r'\n+', raw):
        s = re.sub(r'[\u00a0\s]+', ' ', line).strip()
        if not s or len(s) > 4000:
            continue
        if noise_re and noise_re.search(s):
            continue
        out.append(s)
    return out

def imgs_of(scope, base, cfg):
    out, seen = [], set()
    for im in IMG_RE.finditer(scope):
        u = absu(base, img_src(im.group(0)))
        if u in seen or not keep_img(u, cfg):
            continue
        seen.add(u)
        out.append(u)
    return out

def extract_imgs(html, base, cfg):
    g = cfg.get('gallery') or {}
    best = imgs_of(html, base, cfg)
    for sel in g.get('sel') or []:
        blk = div_block(html, sel)
        if not blk:
            continue
        got = imgs_of(blk, base, cfg)
        if len(got) > len(best):
            best = got
    return best

def fill(tpl, mp):
    def rep(m):
        return str(mp.get(m.group(1), ''))
    return re.sub(r'\{(\w+)\}', rep, tpl or '')

def probe(cfg):
    base = cfg['homepage'].rstrip('/')
    origin = '%s://%s' % (urlparse(base).scheme, urlparse(base).netloc)
    ev = {'key': cfg['key'], 'engine': cfg['engine'], 'ok': False, 'stage': 'home'}
    st, ct, body, html = fetch(base + '/')
    ev['home'] = st
    ev['homeBytes'] = len(body)
    if st != 200 or not html:
        ev['why'] = 'home %s' % st
        return ev
    items = cards(html, origin, cfg)
    if (cfg.get('list') or {}).get('coverFrom') == 'detail' and items:
        dpl0 = (cfg.get('detail') or {}).get('path') or '/{id}/'
        need = int((cfg.get('list') or {}).get('coverHydrate') or 10)
        got = 0
        for it in items[:need + 8]:
            if got >= need:
                break
            if it.get('cover'):
                got += 1
                continue
            try:
                _, _, _, hd0 = fetch(base + fill(dpl0, {'id': it['id']}), origin + '/')
            except Exception:
                continue
            img = ''
            for mm0 in re.finditer(r'<meta\b[^>]*>', hd0 or '', re.I):
                tag = mm0.group(0)
                if not re.search(r'''(?:property|name)\s*=\s*['"]og:image['"]''', tag, re.I):
                    continue
                cm = re.search(r'''content\s*=\s*(['"])(.*?)\1''', tag, re.I | re.S)
                if cm:
                    img = absu(origin + '/', cm.group(2))
                    break
            if img.startswith('http'):
                it['cover'] = img
                got += 1
        items = [x for x in items if x.get('cover')]
    ev['feed'] = len(items)
    if len(items) < 8:
        ev['why'] = 'feed %d < 8' % len(items)
        return ev
    first = items[0]
    ev['sample'] = {'id': first['id'], 'title': first['title'][:40], 'cover': first['cover'][:90]}
    stc, ctc, cbl = probe_img(first['cover'], origin + '/')
    tried = 0
    while (stc not in (200, 206) or not ctc.startswith('image/')) and tried < 3 and tried + 1 < len(items):
        tried += 1
        alt = items[tried]
        stc, ctc, cbl = probe_img(alt['cover'], base + fill((cfg.get('detail') or {}).get('path') or '/', {'id': alt['id']}))
        if stc in (200, 206) and ctc.startswith('image/'):
            first = alt
            ev['sample'] = {'id': alt['id'], 'title': alt['title'][:40], 'cover': alt['cover'][:90]}
            break
    ev['cover'] = '%s %s %d' % (stc, ctc, cbl)
    ev['coverOk'] = stc in (200, 206) and ctc.startswith('image/')
    if not ev['coverOk']:
        ev['why'] = 'cover %s %s' % (stc, ctc)
        return ev

    durl = base + fill((cfg.get('detail') or {}).get('path') or '/', {'id': first['id']})
    ev['stage'] = 'detail'
    std, ctd, bd, hd = fetch(durl)
    ev['detail'] = std
    ev['detailBytes'] = len(bd)
    if std != 200:
        ev['why'] = 'detail %s' % std
        return ev
    title = ''
    for sel in (cfg.get('detail') or {}).get('titleSel') or []:
        blk = div_block(hd, sel)
        if blk:
            t = strip(blk)
            if len(t) >= 2:
                title = t
                break
    if not title:
        m = re.search(r'<title[^>]*>([\s\S]{0,160}?)</title>', hd, re.I)
        title = strip(m.group(1)) if m else ''
    ev['title'] = title[:48]
    if not title:
        ev['why'] = 'no title'
        return ev

    if cfg['engine'] == 'gallery':
        ev['stage'] = 'chapter'
        imgs = extract_imgs(hd, origin, cfg)
        dpl = (cfg.get('detail') or {}).get('path') or '/{id}/'
        skip = 0
        while not imgs and skip + 1 < len(items) and skip < 6:
            skip += 1
            nxt = items[skip]
            nd = origin + fill(dpl, {'id': nxt['id']})
            nsp, _, nbp, nhp = fetch(nd, origin + '/')
            if nsp != 200 or not nhp:
                continue
            got = extract_imgs(nhp, origin, cfg)
            if got:
                first, durl, hd, imgs = nxt, nd, nhp, got
                ev['detail'] = str(nsp)
                ev['sample'] = {'id': nxt['id'], 'title': nxt['title'][:40], 'cover': nxt['cover'][:90]}
                break
        tpl = (cfg.get('gallery') or {}).get('pageTpl')
        if tpl:
            for p in range(2, int((cfg.get('gallery') or {}).get('maxPage') or 15) + 1):
                surl = base + fill(tpl, {'id': first['id'], 'p': p})
                sp, _, bp, hp = fetch(surl, durl)
                if sp != 200 or not hp:
                    break
                got = extract_imgs(hp, origin, cfg)
                new = [u for u in got if u not in imgs]
                if not new:
                    break
                imgs.extend(new)
        ev['pages'] = len(imgs)
        if not imgs:
            ev['why'] = 'chapter pages 0'
            return ev
        sti, cti, bli = probe_img(imgs[0], origin + '/')
        pi = 0
        while (sti not in (200, 206) or not cti.startswith('image/')) and pi + 1 < len(imgs) and pi < 4:
            pi += 1
            sti, cti, bli = probe_img(imgs[pi], origin + '/')
        ev['img'] = '%s %s %d' % (sti, cti, bli)
        ev['imgOk'] = sti in (200, 206) and cti.startswith('image/')
        if not ev['imgOk']:
            ev['why'] = 'img %s %s' % (sti, cti)
            return ev
    else:
        ev['stage'] = 'chapters'
        ch_re = re.compile((cfg.get('chapter') or {}).get('re') or r'$^')
        chaps = []
        for m in ANCHOR_RE.finditer(hd):
            hm = HREF_RE.search(m.group(1) or '')
            if not hm:
                continue
            p = urlparse(absu(origin, hm.group(2))).path or ''
            mm = ch_re.search(p)
            if not mm or not mm.group(1):
                continue
            t = strip(m.group(2))
            if not t:
                continue
            if mm.group(1) in [c[0] for c in chaps]:
                continue
            chaps.append((mm.group(1), t))
        ev['chapters'] = len(chaps)
        if not chaps:
            ev['why'] = 'chapters 0'
            return ev
        cid = chaps[0][0]
        curl_ = base + fill((cfg.get('chapter') or {}).get('path') or '/', {'id': first['id'], 'cid': cid})
        ev['stage'] = 'textChapter'
        st2, _, b2, h2 = fetch(curl_, durl)
        ev['chapter'] = st2
        ev['chapterBytes'] = len(b2)
        if st2 != 200:
            ev['why'] = 'chapter %s' % st2
            return ev
        raw = best_text(h2, text_sels(cfg))
        paras = paragraphs(raw, (cfg.get('text') or {}).get('noise'))
        nchars = sum(len(p) for p in paras)
        ev['textlen'] = nchars
        ev['paras'] = len(paras)
        if nchars <= 200:
            ev['why'] = 'text %d <= 200' % nchars
            return ev

    ev['stage'] = 'search'
    q = (title or first['title']).split(' ')[0][:12]
    sres = 0
    for tpl in [((cfg.get('search') or {}).get('path') or '')] + list((cfg.get('search') or {}).get('alt') or []):
        if not tpl:
            continue
        try:
            sts, _, _, hs = fetch(base + fill(tpl, {'q': creq.utils.quote(q), 'p': 1}))
        except Exception:
            sts, hs = 0, ''
        if sts != 200 or not hs:
            continue
        got = cards(hs, origin, cfg)
        sres = max(sres, len(got))
        if sres:
            break
    ev['search'] = sres
    ev['ok'] = True
    ev['stage'] = 'pass'
    return ev

sites = json.load(open(sys.argv[1], encoding='utf-8'))['sites']
out = []
for cfg in sites:
    try:
        out.append(probe(cfg))
    except Exception as exc:
        out.append({'key': cfg.get('key'), 'engine': cfg.get('engine'), 'ok': False, 'stage': 'crash', 'why': repr(exc)[:120]})
print(json.dumps(out, ensure_ascii=False))
`);

const res = spawnSync('python3', [PROBE, JSON_PATH], {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024});
if (res.status !== 0) {
  console.error(res.stderr || res.stdout);
  process.exit(1);
}
const evidence = JSON.parse(res.stdout);
const byKey = new Map(evidence.map(e => [e.key, e]));

let wrote = 0, pass = 0;
const report = [];
for (const site of sites) {
  const ev = byKey.get(site.key) || {ok: false, why: 'no evidence'};
  site.evidence = ev;
  report.push(ev);
  if (!ev.ok) continue;
  pass += 1;
  const cfg = Object.assign({}, site, {
    BASE: site.homepage.replace(/\/+$/, ''),
    color: site.color || '#111827',
    description: site.description || (site.engine === 'gallery' ? '中文 cosplay/写真图集，支持最新与搜索' : '中文小说站，支持最新、搜索与正文阅读'),
    imageHeaders: site.imageHeaders || {Referer: site.homepage.replace(/\/+$/, '') + '/'},
  });
  delete cfg.evidence;
  const body = '(function () {\nconst CFG = ' + JSON.stringify(cfg, null, 1) + ';\n' + TPL + '\n})();\n';
  if (!dry) fs.writeFileSync(path.join(ROOT, site.key + '.js'), body);
  wrote += 1;
}
if (!dry) fs.writeFileSync(JSON_PATH, JSON.stringify(DATA, null, 1) + '\n');

report.sort((a, b) => Number(b.ok) - Number(a.ok) || String(a.key).localeCompare(String(b.key)));
for (const r of report) {
  const bits = [r.ok ? 'PASS' : 'FAIL', String(r.key).padEnd(16), 'feed=' + (r.feed ?? '-'), 'cover=' + (r.cover ?? '-'), 'detail=' + (r.detail ?? '-')];
  if (r.engine === 'gallery') bits.push('pages=' + (r.pages ?? '-'), 'img=' + (r.img ?? '-'));
  else bits.push('ch=' + (r.chapters ?? '-'), 'text=' + (r.textlen ?? '-'), 'paras=' + (r.paras ?? '-'));
  bits.push('search=' + (r.search ?? '-'));
  if (!r.ok) bits.push('×' + r.stage + ' ' + (r.why || ''));
  console.log(bits.join(' '));
}
const gpass = report.filter(r => r.ok && r.engine === 'gallery').length;
const npass = report.filter(r => r.ok && r.engine === 'novel').length;
console.log('\n总 ' + sites.length + ' 条，pass ' + pass + ' 条（图集 ' + gpass + ' / 小说 ' + npass + '）；生成 ' + wrote + ' 个 .js' + (dry ? '（dry-run 未落盘）' : ''));
