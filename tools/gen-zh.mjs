#!/usr/bin/env node
// 从 sites/zh-comic.json 生成中文漫画站插件（仅 HTML 可解析 / 可解包的新式页面）。
// 输出格式固定为：(function () { const CFG = {...}; <templates/zhcomic.js> })();
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const JSON_PATH = path.join(ROOT, 'sites/zh-comic.json');
const TPL_PATH = path.join(ROOT, 'templates/zhcomic.js');
const TPL = fs.readFileSync(TPL_PATH, 'utf8');
const DATA = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
const SITES = DATA.sites || [];

// pages.mode 为 spa 或需要站点私有解密器的站直接跳过；rawbakasite 已存在同名插件，避免覆盖。
const SKIP = {
  manhuayucn: 'SPA（Nuxt 客户端渲染，无服务端章节图）',
  boylovecc: 'SPA（Vue 模板渲染章节）',
  kanmancom: 'SPA（章节页由前端拼接）',
  kuaikanmanhua: 'SPA（Nuxt）',
  acqqcom: 'SPA（图片地址由加密 DATA 变量 + 客户端解密）',
  bilibilicom: 'SPA（登录态 + 签名接口）',
  webtoonszh: 'SPA（图片经 Canvas 分片，非 <img> 直链）',
  dongmanmanhua: 'SPA（同 webtoons）',
  somancom: 'SPA（无章节数据）',
  mangacopy: 'SPA（章节走 api/v3 签名接口）',
  baozimhorg: '章节图由 /assets/runtime/chapter-decoder.js 加密，未实现解密器',
  '8comiccom': '页面无稳定 img 选择器（图源为 JS 注入），未做',
  rawbakasite: '仓库已有同名插件 rawbakasite.js（kvs 模板），不覆盖',
};

// 覆盖表：JSON 里的选择器在真实 HTML 上有偏差的，以本表为准（依据 .probe 实抓样本）。
const CURATED = {
  mhua5com: {
    listUrl: '/index.php/custom/update',
    cardSelector: '.update-item',
    cardLink: 'p.comic-name a',
    cardTitle: 'p.comic-name a',
    cardCover: 'img[data-src], img',
    detailUrlTpl: '/index.php/comic/%s',
    detailTitle: 'h1.comic-name, p.comic-title.j-comic-title',
    detailCover: '.de-info__cover img, img[data-src*="oss.mkzcdn.com/comic/cover"]',
    chapterLink: 'a.j-chapter-link, .catalog-list li.chapter-item a',
    pagesKind: 'html',
    pageSelector: 'ul.comic-list li.comic-page img, .rd-article-wr .rd-article__pic img.lazy-read',
    pageAttr: 'data-original, data-src, src',
    referer: false,
    searchUrl: '/index.php/search',
    searchParam: 'key',
    domains: ['mhua5.com', 'www.mhua5.com'],
    imageHosts: ['oss.mkzcdn.com'],
  },
  twmangacom: {
    listUrl: '/list/new',
    listPagePattern: '/list/new?page=%d',
    cardSelector: '.comics-card',
    cardLink: 'a.comics-card__poster',
    cardTitle: 'h3',
    cardCover: 'amp-img, img',
    detailUrlTpl: '/comic/%s',
    detailTitle: 'h1.comics-detail__title',
    detailCover: 'img[src*="cpic"], og:image',
    chapterLink: 'a.comics-chapters__item',
    pagesKind: 'html',
    pageSelector: 'ul.comic-contain amp-img.comic-contain__item, amp-img.comic-contain__item',
    pageAttr: 'data-src, src',
    referer: false,
    searchUrl: '/search',
    searchParam: 'q',
    domains: ['twmanga.com', 'www.twmanga.com', 'twbzmg.com', 'www.twbzmg.com'],
    imageHosts: ['s1.bzcdn.net', 'static-tw.baozimh.com'],
    pageHostRewrite: [['s1.bzcdn.net', 'static-tw.baozimh.com']],
  },
  manhuaguicom: {
    listUrl: '/list/',
    cardSelector: '#detail li',
    cardLink: 'a[href^="/comic/"]',
    cardTitle: 'h3',
    cardCover: 'img[data-src], img',
    detailUrlTpl: '/comic/%s/',
    detailTitle: 'h1',
    detailCover: '.book-detail .thumb img, .book-cover p.hcover img, img[src*="cpic"]',
    chapterLink: '#chapterList li a, #chapter-list-0 .chapter-list ul li a, .chapter-list li a',
    chapterSkipRe: '/comic/\\d+/$',
    pagesKind: 'mhg',
    referer: true,
    searchPathTpl: '/s/%s.html',
    // www.manhuagui.com 对移动 UA 301 到 http://m.manhuagui.com（协议降级会被框架拦），
    // 所以直接打 https 的 m 站。
    base: 'https://m.manhuagui.com',
    domains: ['manhuagui.com', 'm.manhuagui.com'],
    imageHosts: ['cf.mhgui.com', 'mhgui.com', 'hamreus.com'],
  },
  manhuaguicc: {
    listUrl: '/update',
    cardSelector: 'a.update-card',
    cardLink: null,
    cardTitle: '.update-title',
    cardCover: 'img',
    detailUrlTpl: '/comic/%s',
    detailTitle: 'h1',
    detailCover: 'img[src*="bgm.tv"], og:image',
    chapterLink: 'a.chapter-item',
    pagesKind: 'html',
    pageSelector: 'img.manga-img',
    pageAttr: 'data-src, src',
    pageHostFilter: true,
    referer: false,
    domains: ['manhuagui.cc', 'www.manhuagui.cc'],
    imageHosts: ['s1.bzcdn.net', 'static-tw.baozimh.com', 'lain.bgm.tv'],
    pageHostRewrite: [['s1.bzcdn.net', 'static-tw.baozimh.com']],
  },
  dm5com: {
    listUrl: '/manhua-list-s2/',
    cardSelector: 'ul.manga-list-2 li',
    cardLink: 'a[href^="/manhua-"]',
    cardTitle: 'p.manga-list-2-title a',
    cardCover: 'img.manga-list-2-cover-img, img',
    detailUrlTpl: '/%s/',
    detailTitle: 'title',
    detailCover: 'img.detail-main-bg, img.detail-main-cover img, og:image',
    chapterLink: 'a[href^="/m"]',
    pagesKind: 'packed',
    referer: true,
    searchUrl: '/search',
    searchParam: 'title',
    domains: ['dm5.com', 'www.dm5.com', 'm.dm5.com'],
    imageHosts: ['cdndm5.com', 'dm5.com'],
  },
  dm9com: {
    listUrl: '/manhua-list-s2/',
    cardSelector: 'ul.manga-list-2 li',
    cardLink: 'a[href^="/manhua-"]',
    cardTitle: 'p.manga-list-2-title a',
    cardCover: 'img.manga-list-2-cover-img, img',
    detailUrlTpl: '/%s/',
    detailTitle: 'title',
    detailCover: 'img.detail-main-bg, img.detail-main-cover img, og:image',
    chapterLink: 'a[href^="/m"]',
    pagesKind: 'packed',
    referer: true,
    searchUrl: '/search',
    searchParam: 'title',
    domains: ['dm9.com', 'www.dm9.com', 'm.dm9.com', 'dm5.com', 'www.dm5.com', 'm.dm5.com'],
    imageHosts: ['cdndm5.com', 'dm5.com'],
  },
  '1kkkcom': {
    listUrl: '/manhua-list-s2/',
    cardSelector: 'ul.manga-list-2 li',
    cardLink: 'a[href^="/manhua"]',
    cardTitle: 'p.manga-list-2-title a',
    cardCover: 'img.manga-list-2-cover-img, img',
    detailUrlTpl: '/%s/',
    detailTitle: '.detail-main-info-title, title',
    detailCover: '.detail-main-cover img, img[src*="cdndm5"], og:image',
    chapterLink: 'a[href^="/ch"]',
    pagesKind: 'packed',
    referer: true,
    searchUrl: '/search',
    searchParam: 'title',
    domains: ['1kkk.com', 'www.1kkk.com', 'm.1kkk.com'],
    imageHosts: ['cdndm5.com'],
  },
  mangabzcom: {
    listUrl: '/manga-list-0-0-0/',
    listPagePattern: '/manga-list-%d-0-0/',
    cardSelector: '.manga-i-list-item',
    cardLink: 'a[href$="bz/"], a[href]',
    cardTitle: '.manga-i-list-title',
    cardCover: 'img.manga-i-cover, img',
    detailUrlTpl: '/%s/',
    detailTitle: 'p.detail-main-title, span.detail-main-top-info-title',
    detailCover: 'img.detail-main-cover, img.detail-info-cover, og:image',
    chapterLink: 'a[href^="/m"]',
    pagesKind: 'packed',
    referer: true,
    searchUrl: '/search',
    searchParam: 'keyword',
    domains: ['mangabz.com', 'www.mangabz.com'],
    imageHosts: ['mangabz.com', 'image.mangabz.com', 'cover.mangabz.com'],
  },
  yymanhuacom: {
    listUrl: '/manga-list-1-0-0/',
    listPagePattern: '/manga-list-%d-0-0/',
    cardSelector: '.manga-i-list-item',
    cardLink: 'a[href]',
    cardTitle: '.manga-i-list-title',
    cardCover: 'img.manga-i-cover, img',
    detailUrlTpl: '/%s/',
    detailTitle: 'span.detail-main-top-info-title, p.detail-info-title',
    detailCover: '.detail-main-top-cover-img img, img.detail-main-cover, og:image',
    chapterLink: 'a[href^="/m"]',
    pagesKind: 'packed',
    referer: true,
    searchUrl: '/search',
    searchParam: 'keyword',
    domains: ['yymanhua.com', 'www.yymanhua.com'],
    imageHosts: ['yymanhua.com', 'image.yymanhua.com', 'cover.yymanhua.com'],
  },
  fumanhuacom: {
    listUrl: '/update/',
    cardSelector: 'div.media',
    cardLink: 'a[href^="/manhua/"]',
    cardTitle: 'p.ph11 a',
    cardCover: 'img.a1, img',
    detailUrlTpl: '/manhua/%s/',
    detailTitle: 'h1.text-left, h1',
    detailCover: 'img.a1, img[src*="upload2"]',
    chapterLink: 'a[href^="/manhua/{id}/"][href$=".html"]',
    pagesKind: 'qtcms',
    referer: false,
    domains: ['fumanhua.net', 'www.fumanhua.net'],
    imageHosts: ['fumanhua.net'],
  },
  wnacgcom: {
    listUrl: '/albums-index-cate-1.html',
    listPagePattern: '/albums-index-cate-%d.html',
    cardSelector: 'li.cate-1',
    cardLink: 'a.ImgA',
    cardTitle: 'a.txtA',
    cardCover: 'img[src*="qy0.ru"], img',
    detailUrlTpl: '/%s.html',
    detailTitle: 'title',
    detailCover: 'img[src*="qy0.ru"]',
    chapterLink: 'a[href^="/photos-view-id-"]',
    pagesKind: 'html',
    pageSelector: 'img.photo',
    pageAttr: 'src',
    referer: false,
    syntheticTpl: '/photos-view-id-{num}-1.html',
    syntheticLabel: '第 1 页',
    domains: ['wnacg.com', 'www.wnacg.com'],
    imageHosts: ['qy0.ru', 'img1.qy0.ru', 'img5.qy0.ru', 't4.qy0.ru'],
  },
  twmanhuagui: {
    listUrl: '/list/',
    cardSelector: '#contList li',
    cardLink: 'a.bcover',
    cardTitle: 'p.ell a',
    cardCover: 'img',
    detailUrlTpl: '/comic/%s/',
    detailTitle: 'h1',
    detailCover: 'img[src*="cpic"], og:image',
    chapterLink: '#chapter-list-0 a, .chapter-list a, a[href*="/comic/{id}/"]',
    chapterSkipRe: '/comic/\\d+/$',
    pagesKind: 'mhg',
    referer: true,
    searchPathTpl: '/s/%s.html',
    domains: ['manhuagui.com', 'tw.manhuagui.com'],
    imageHosts: ['cf.mhgui.com', 'mhgui.com', 'hamreus.com'],
  },
};

const COLOR = {
  mhua5com: '#E86A17',
  twmangacom: '#F2A03D',
  manhuaguicom: '#2F7ED8',
  manhuaguicc: '#3D8BE0',
  dm5com: '#D9483B',
  dm9com: '#C0392B',
  '1kkkcom': '#E74C3C',
  mangabzcom: '#1F8EFA',
  yymanhuacom: '#2E9BF0',
  fumanhuacom: '#9B59B6',
  wnacgcom: '#34495E',
  twmanhuagui: '#2F7ED8',
};

function manifestFor(key, curated) {
  const site = SITES.find((s) => s.key === key) || {};
  const base = String(curated.base || site.host || '').replace(/\/+$/, '');
  if (!base) throw new Error(key + ': 缺少 host');
  const cfg = {
    key,
    name: site.name || key,
    language: 'zh',
    color: COLOR[key] || '#666666',
    homepage: base,
    description: (site.name || key) + ' 中文漫画（HTML 解析 + 章节图直链）',
    domains: curated.domains,
    BASE: base,
    imageHeaders: {},
    media: {mode: 'native', origin: base, scope: 'session'},
    imageHosts: curated.imageHosts || [],
    listUrl: curated.listUrl,
    listPagePattern: curated.listPagePattern || null,
    searchUrl: curated.searchUrl || null,
    searchParam: curated.searchParam || null,
    searchPathTpl: curated.searchPathTpl || null,
    cardSelector: curated.cardSelector,
    cardLink: curated.cardLink || null,
    cardTitle: curated.cardTitle || null,
    cardCover: curated.cardCover || 'img',
    detailUrlTpl: curated.detailUrlTpl,
    detailTitle: curated.detailTitle,
    detailCover: curated.detailCover,
    chapterLink: curated.chapterLink,
    chapterSkipRe: curated.chapterSkipRe || null,
    pagesKind: curated.pagesKind,
    pageSelector: curated.pageSelector || null,
    pageAttr: curated.pageAttr || 'data-src, src',
    pageHostFilter: Boolean(curated.pageHostFilter),
    referer: Boolean(curated.referer),
    pageHostRewrite: curated.pageHostRewrite || [],
    syntheticTpl: curated.syntheticTpl || null,
    syntheticLabel: curated.syntheticLabel || null,
  };
  return cfg;
}

const written = [];
const skipped = [];
for (const site of SITES) {
  const key = site.key;
  if (SKIP[key]) {
    skipped.push({key, why: SKIP[key]});
    continue;
  }
  const curated = CURATED[key];
  if (!curated) {
    skipped.push({key, why: '未实现：pages.mode=' + (site.pages && site.pages.mode)});
    continue;
  }
  const cfg = manifestFor(key, curated);
  const body = '(function () {\nconst CFG = ' + JSON.stringify(cfg, null, 2) + ';\n\n' + TPL.trim() + '\n})();\n';
  fs.writeFileSync(path.join(ROOT, key + '.js'), body);
  written.push(key);
}

const report = {
  generated: written.length,
  written,
  skipped,
  at: new Date().toISOString(),
};
fs.mkdirSync(path.join(ROOT, 'sites'), {recursive: true});
fs.writeFileSync(path.join(ROOT, 'sites/zh-comic-gen-report.json'), JSON.stringify(report, null, 2));
console.log('生成插件 ' + written.length + ' 个: ' + written.join(', '));
console.log('跳过 ' + skipped.length + ' 个:');
for (const s of skipped) console.log('  - ' + s.key.padEnd(16) + ' ' + s.why);
