/* WordPress 图集/图文模板站点：由 tools/gen.mjs 从 sites/*.json 生成，勿手改。 */
Park.register(Object.assign({}, CFG, {
  version: '0.1.0',
  minAppVersion: '0.15.6',
  network: {mode: 'native', vpnHint: true},
  defaultFeed: 'latest',
  feeds: [{key: 'latest', label: '最新'}],
  rankings: [{key: 'fresh', label: '最新', category: 'gallery', section: 'site', metric: 'date', feed: 'latest'}],

  siteUrl(value) { return Park.url.site(this, value); },
  abs(value) {
    const raw = String(value || '').trim();
    if (!raw || /^data:/.test(raw)) return '';
    try { return Park.url.parse(new URL(raw.replace(/^\/\//, 'https://'), this.BASE).href, this.BASE, [new URL(raw.replace(/^\/\//, 'https://'), this.BASE).hostname])?.href || ''; }
    catch (_) { return ''; }
  },
  idValue(value) {
    const raw = String(value).trim();
    const m = /(?:^|\/)([A-Za-z0-9%_-]{2,120})\/?$/.exec(raw.replace(/^https?:\/\/[^/]+/, ''));
    if (!m) throw Park.error('NOT_FOUND', '作品编号无效');
    return decodeURIComponent(m[1]);
  },
  workUrl(value) { return this.BASE + '/' + encodeURIComponent(this.idValue(value)) + '/'; },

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
    return this.abs(img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original') || img.getAttribute('src') || '');
  },

  cards(doc) {
    const items = [], seen = new Set();
    const rows = doc.querySelectorAll('article, .post, .item, .entry');
    for (const row of rows) {
      const a = row.querySelector('h2 a, h3 a, .entry-title a, a[rel="bookmark"], a[href]');
      if (!a) continue;
      const href = a.getAttribute('href') || '';
      if (!href || /#|category|tag|author|page\//.test(href)) continue;
      let slug = '';
      try { slug = this.idValue(href); } catch (_) { continue; }
      if (seen.has(slug)) continue;
      const title = (Park.html.text(a).trim() || a.getAttribute('title') || '');
      const cover = this.coverIn(row);
      if (!title || !cover) continue;
      seen.add(slug);
      items.push({id: slug, title, cover, coverAspect: 3 / 4, url: this.workUrl(slug)});
    }
    return items;
  },

  async listing(req) {
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const url = this.BASE + (page > 1 ? '/page/' + page + '/' : '/');
    const {doc} = await this.page(url);
    const items = this.cards(doc);
    return {items, page, hasNext: items.length > 0};
  },

  async feed(key, req) { return this.listing(req || {}); },

  async search(req) {
    const keyword = String(req.keyword || '').trim();
    if (!keyword) return {items: [], page: 1, hasNext: false};
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const url = this.BASE + (page > 1 ? '/page/' + page + '/' : '/') + '?s=' + encodeURIComponent(keyword);
    const {doc} = await this.page(url);
    const items = this.cards(doc);
    return {items, page, hasNext: items.length > 0};
  },

  async detail(value) {
    const id = this.idValue(value), url = this.workUrl(id), {doc} = await this.page(url);
    const title = (Park.html.text(doc.querySelector('h1.entry-title, h1, .post-title')) || '').trim()
      || doc.querySelector('meta[property="og:title"]')?.getAttribute('content') || '';
    if (!title) throw Park.error('NOT_FOUND', '作品不存在');
    const body = doc.querySelector('.entry-content, .post-content, article');
    const imgs = [];
    for (const img of (body || doc).querySelectorAll('img')) {
      const u = this.abs(img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('src') || '');
      if (u && !imgs.includes(u) && !/logo|avatar|icon|spinner/i.test(u)) imgs.push(u);
    }
    const cover = this.abs(doc.querySelector('meta[property="og:image"]')?.getAttribute('content')) || imgs[0] || '';
    const desc = (Park.html.text(body) || '').slice(0, 600);
    const tags = [];
    for (const a of doc.querySelectorAll('.tags a, .entry-tags a, a[rel="tag"]')) {
      const name = Park.html.text(a).trim();
      if (name && name.length <= 32 && !tags.some(t => t.name === name)) tags.push({name, keyword: name});
    }
    return {
      id, title, cover, coverAspect: 3 / 4, url, description: desc || undefined,
      tags: tags.length ? [{namespace: 'tag', label: '标签', tags}] : [],
      pages: imgs.length || undefined,
      chapters: [{id: '_', title: '查看图集（' + imgs.length + ' 张）', count: Math.max(1, imgs.length)}],
      singleChapterId: '_',
      related: this.cards(doc).filter(x => x.id !== id).slice(0, 12),
    };
  },

  async chapter(value) {
    const id = this.idValue(value), url = this.workUrl(id), {doc} = await this.page(url);
    const pages = [], seen = new Set();
    for (const img of doc.querySelectorAll('.entry-content img, .post-content img, article img, img')) {
      const u = this.abs(img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('data-original') || img.getAttribute('src') || '');
      if (!u || seen.has(u) || !/\.(jpe?g|png|webp|gif|avif)/i.test(u)) continue;
      if (/logo|avatar|icon|spinner|banner/i.test(u)) continue;
      seen.add(u);
      pages.push({url: u, headers: {Referer: url}});
    }
    if (!pages.length) throw Park.error('PARSE', '没有解析到图片');
    return {pages};
  },
}));
