(function () {
const CFG = {
  "key": "manhuapluscom",
  "name": "Home - ManhuaPlus",
  "language": "en",
  "color": "#8E44AD",
  "homepage": "https://manhuaplus.com",
  "description": "在线漫画，支持最新、热门与搜索",
  "domains": [
    "manhuaplus.com",
    "aqle3.com"
  ],
  "BASE": "https://manhuaplus.com",
  "imageHeaders": {
    "Referer": "https://manhuaplus.com/"
  },
  "media": {
    "mode": "native",
    "origin": "https://manhuaplus.com",
    "scope": "session"
  },
  "mangaPath": "/manga/",
  "pathRe": "",
  "linkPatterns": [
    "manhuaplus\\.com/(?:manga|comic|manhua|series)/([^/?#]+)"
  ],
  "idPattern": "^[A-Za-z0-9_\\-%.]{1,200}$"
};
/* Madara / WordPress 漫画模板站点：由 tools/gen.mjs 从 sites/manga.json 生成，勿手改。 */
Park.register(Object.assign({}, CFG, {
  version: '0.1.0',
  minAppVersion: '0.15.6',
  type: 'comic',
  category: 'doujin',
  network: {mode: 'native', vpnHint: true},
  defaultFeed: 'latest',
  feeds: [{key: 'latest', label: '最新更新'}, {key: 'popular', label: '热门'}, {key: 'new', label: '新上架'}],
  rankings: [
    {key: 'hot', label: '热门', category: 'doujin', section: 'site', metric: 'views', feed: 'popular'},
    {key: 'fresh', label: '新上架', category: 'doujin', section: 'site', metric: 'date', feed: 'new'},
  ],

  siteUrl(value) { return Park.url.site(this, value); },
  abs(value) {
    const raw = String(value || '').trim();
    if (!raw || /^data:/.test(raw)) return '';
    try {
      const u = new URL(raw.replace(/^\/\//, 'https://'), this.BASE);
      return Park.url.parse(u.href, this.BASE, [u.hostname])?.href || '';
    } catch (_) { return ''; }
  },
  slugOf(href) {
    const u = this.siteUrl(href);
    if (!u) return '';
    const m = this.pathRe ? new RegExp(this.pathRe).exec(u.pathname) : /^\/(?:manga|comic|manhua|series)\/([^/]+)/.exec(u.pathname);
    return m ? decodeURIComponent(m[1]) : '';
  },
  idValue(value) {
    const raw = String(value).trim().replace(/^\/+|\/+$/g, '').replace(/^.*\/(?:manga|comic|manhua|series)\//, '');
    const slug = raw.split('/')[0].split('?')[0];
    if (!slug || slug.length > 200) throw Park.error('NOT_FOUND', '作品编号无效');
    return slug;
  },
  workUrl(value) { return this.BASE + this.mangaPath + this.idValue(value) + '/'; },

  async page(url) {
    if (!this.siteUrl(url)) throw Park.error('CONFIG', '页面地址无效');
    const res = await this.http.get(url);
    if (!res.ok) {
      if (res.status === 404) throw Park.error('NOT_FOUND', '页面不存在');
      throw Park.error('HTTP', '站点返回 HTTP {status}', {params: {status: res.status}, status: res.status});
    }
    Park.url.response(this, res, url);
    return {html: res.body, doc: Park.html.parse(res.body)};
  },

  coverIn(el) {
    const img = el.querySelector('img');
    if (!img) return '';
    const raw = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original') || img.getAttribute('src') || '';
    return this.abs(raw);
  },

  cards(doc) {
    const items = [], seen = new Set();
    const rows = doc.querySelectorAll('div.page-item-detail, div.c-tabs-item__content, .manga__item, .page-listing-item, .row.c-tabs-item__content, article');
    const scan = rows.length ? rows : doc.querySelectorAll('a[href*="/manga/"]');
    for (const row of scan) {
      const a = row.querySelector('h3 a, .post-title a, .h4 a, a[href*="/manga/"], a[href*="/comic/"], a[href*="/manhua/"]');
      if (!a) continue;
      const slug = this.slugOf(a.getAttribute('href'));
      if (!slug || seen.has(slug)) continue;
      const title = Park.html.text(a).trim() || a.getAttribute('title') || '';
      const cover = this.coverIn(row);
      if (!title || !cover) continue;
      seen.add(slug);
      const chapter = Park.html.text(row.querySelector('.chapter, .latest-chap, .chapter-item')).trim();
      items.push({id: slug, title, subtitle: chapter || undefined, cover, coverAspect: 3 / 4, url: this.workUrl(slug)});
    }
    return items;
  },

  async listing(req, query) {
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const url = this.BASE + '/manga/page/' + page + '/' + (query || '');
    const {doc} = await this.page(url);
    const items = this.cards(doc);
    return {items, page, hasNext: items.length >= 8};
  },

  async feed(key, req) {
    if (key === 'popular') return this.listing(req, '?m_orderby=views');
    if (key === 'new') return this.listing(req, '?m_orderby=new-manga');
    return this.listing(req, '?m_orderby=latest');
  },

  async search(req) {
    const keyword = String(req.keyword || '').trim();
    if (!keyword) return {items: [], page: 1, hasNext: false};
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const url = this.BASE + (page > 1 ? '/page/' + page + '/' : '/') + '?s=' + encodeURIComponent(keyword) + '&post_type=wp-manga';
    const {doc} = await this.page(url);
    const items = this.cards(doc);
    return {items, page, hasNext: items.length >= 8};
  },

  async detail(value) {
    const id = this.idValue(value), url = this.workUrl(id), {doc} = await this.page(url);
    const title = (Park.html.text(doc.querySelector('.post-title h1, h1.entry-title, h1')) || '').trim()
      || doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || '';
    if (!title) throw Park.error('NOT_FOUND', '作品不存在');
    const cover = this.abs(doc.querySelector('.summary_image img, .tab-summary img, meta[property="og:image"]')?.getAttribute('content')
      || doc.querySelector('.summary_image img, .tab-summary img')?.getAttribute('src'));
    const desc = (Park.html.text(doc.querySelector('.description-summary, .summary__content, .manga-excerpt')) || '').slice(0, 800);
    const authors = [];
    for (const a of doc.querySelectorAll('.author-content a, .manga-authors a')) {
      const name = Park.html.text(a).trim();
      if (name && !authors.includes(name)) authors.push(name);
    }
    const genres = [];
    for (const a of doc.querySelectorAll('.genres-content a, .wp-manga-tags-list a')) {
      const name = Park.html.text(a).trim();
      if (name && name.length <= 32 && !genres.some(g => g.name === name)) genres.push({name, keyword: name});
    }
    const chapters = [];
    for (const a of doc.querySelectorAll('li.wp-manga-chapter a, .chapter-item a, .listing-chapters_wrap a')) {
      const href = a.getAttribute('href');
      const cu = this.siteUrl(href);
      if (!cu) continue;
      const cslug = decodeURIComponent(cu.pathname.replace(/\/+$/, '').split('/').pop() || '');
      if (!cslug || chapters.some(c => c.id === cslug)) continue;
      chapters.push({id: cslug, title: Park.html.text(a).trim() || cslug, count: 1});
    }
    return {
      id, title, cover, coverAspect: 3 / 4, url, authors,
      description: desc || undefined,
      tags: genres.length ? [{namespace: 'genre', label: '分类', tags: genres}] : [],
      pages: chapters.length || undefined,
      chapters: chapters.length ? chapters : [{id: '_', title: '开始阅读', count: 1}],
      singleChapterId: chapters.length ? undefined : '_',
      related: this.cards(doc).filter(x => x.id !== id).slice(0, 12),
    };
  },

  chapterUrl(value, chapterId) {
    const id = this.idValue(value);
    const cid = String(chapterId || '').replace(/^\/+|\/+$/g, '');
    if (!cid || cid === '_') return this.workUrl(id);
    if (/^https?:/.test(cid)) return cid;
    return this.workUrl(id) + encodeURIComponent(cid) + '/';
  },

  async chapter(value, chapterId) {
    const url = this.chapterUrl(value, chapterId);
    const {doc} = await this.page(url);
    const pages = [];
    const seen = new Set();
    for (const img of doc.querySelectorAll('div.reading-content img, .reading-content img, #chapter-content img, .entry-content img')) {
      const raw = img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original') || img.getAttribute('src') || '';
      const u = this.abs(raw);
      if (!u || seen.has(u)) continue;
      seen.add(u);
      pages.push({url: u, headers: {Referer: url}});
    }
    if (!pages.length) {
      for (const img of doc.querySelectorAll('img')) {
        const raw = img.getAttribute('data-src') || img.getAttribute('src') || '';
        const u = this.abs(raw);
        if (!u || seen.has(u) || !/\.(jpe?g|png|webp|gif|avif)/i.test(u)) continue;
        seen.add(u);
        pages.push({url: u, headers: {Referer: url}});
      }
    }
    if (!pages.length) throw Park.error('PARSE', '没有解析到章节图片');
    return {pages};
  },
}));

})();
