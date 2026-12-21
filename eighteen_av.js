/* 18AV（mm-cg）：繁中 JAV 目录。列表/详情原生解析；播放是混淆脚本动态生成的，交应用内网页。 */
Park.register({
  i18n: {
    'zh-Hant': {'繁中AV目录，中文字幕、无码、素人与里番；播放走应用内网页': '繁中AV目錄，中文字幕、無碼、素人與裡番；播放走應用內網頁'},
    'ja': {'繁中AV目录，中文字幕、无码、素人与里番；播放走应用内网页': '繁体字中国語のAVカタログ。字幕・無修正・素人・アニメ。再生はアプリ内Webページ'},
    'ko': {'繁中AV目录，中文字幕、无码、素人与里番；播放走应用内网页': '번체 중국어 AV 카탈로그; 자막, 무수정, 아마추어, 애니메이션. 재생은 앱 내 웹페이지'},
    'en': {'繁中AV目录，中文字幕、无码、素人与里番；播放走应用内网页': 'Traditional-Chinese JAV catalog with subtitled, uncensored, amateur and anime sections; playback uses the in-app web page'},
    'es': {'繁中AV目录，中文字幕、无码、素人与里番；播放走应用内网页': 'Catálogo JAV en chino tradicional; reproducción en la página web integrada'},
    'ru': {'繁中AV目录，中文字幕、无码、素人与里番；播放走应用内网页': 'Каталог JAV на традиционном китайском; воспроизведение на встроенной веб-странице'},
    'ar': {'繁中AV目录，中文字幕、无码、素人与里番；播放走应用内网页': 'فهرس JAV بالصينية التقليدية؛ التشغيل عبر صفحة الويب داخل التطبيق'},
  },
  key: 'eighteen_av', name: '18AV', version: '0.1.0', minAppVersion: '0.15.6',
  type: 'video', category: 'jav', language: 'zh-Hant', color: '#E53935',
  homepage: 'https://18av.mm-cg.com/zh/',
  description: '繁中AV目录，中文字幕、无码、素人与里番；播放走应用内网页',
  domains: ['mm-cg.com', 'imgstream1.com', 'mjv18va.com', 'mmfree1.com'],
  network: {mode: 'browser', origin: 'https://18av.mm-cg.com', vpnHint: true},
  imageHeaders: {Referer: 'https://18av.mm-cg.com/'},
  defaultFeed: 'chinese',
  feeds: [
    {key: 'chinese', label: '中文字幕'},
    {key: 'censored', label: '有码'},
    {key: 'uncensored', label: '无码'},
    {key: 'amateur', label: '素人'},
    {key: 'mosaic', label: '破坏马赛克'},
    {key: 'animation', label: 'H动画'},
  ],
  linkPatterns: ['18av\\.mm-cg\\.com/zh/([a-z-]+_content)/(\\d{1,9})/([A-Za-z0-9_-]{1,40})\\.html'],
  idPattern: '^[a-z-]+_content/\\d{1,9}/[A-Za-z0-9_-]{1,40}$',
  BASE: 'https://18av.mm-cg.com',

  idValue(value) {
    const id = String(value).trim().replace(/^\/+/, '').replace(/\.html$/, '');
    if (!/^[a-z-]+_content\/\d{1,9}\/[A-Za-z0-9_-]{1,40}$/.test(id)) throw Park.error('NOT_FOUND', '影片编号无效');
    return id;
  },
  siteUrl(value) { return Park.url.site(this, value); },
  mediaUrl(value) {
    try {
      const u = new URL(String(value).trim(), this.BASE);
      return Park.url.parse(u.href, this.BASE, [u.hostname])?.href || '';
    } catch (_) { return ''; }
  },
  coverUrl(value) { return this.mediaUrl(value); },
  workUrl(value) { return this.BASE + '/zh/' + this.idValue(value) + '.html'; },

  async page(url) {
    if (!this.siteUrl(url)) throw Park.error('CONFIG', '页面地址无效');
    const res = await this.http.get(url);
    if (!res.ok) {
      if (res.status === 404) throw Park.error('NOT_FOUND', '内容不存在');
      throw Park.error('HTTP', '站点返回 HTTP {status}', {params: {status: res.status}, status: res.status});
    }
    Park.url.response(this, res, url);
    const doc = Park.html.parse(res.body);
    if (/cf-browser-verification|challenge-platform/.test(res.body)) {
      throw Park.error('CLOUDFLARE', '站点要求人机验证');
    }
    return {html: res.body, doc};
  },

  cards(doc, wantType) {
    const items = [], seen = new Set();
    for (const a of doc.querySelectorAll('a[href*="_content/"]')) {
      const u = this.siteUrl(a.getAttribute('href'));
      const m = u && /^\/zh\/([a-z-]+_content)\/(\d{1,9})\/([A-Za-z0-9_-]{1,40})\.html$/.exec(u.pathname);
      if (!m || seen.has(m[2])) continue;
      if (wantType && m[1] !== wantType) continue;
      const img = a.querySelector('img');
      const cover = this.coverUrl(img?.getAttribute('src') || img?.getAttribute('data-src'));
      const box = a.closest('.post') || a.parentElement;
      const code = m[3];
      const raw = Park.html.text(box?.querySelector('h2, .title, figcaption') || a).replace(/\s+/g, ' ').trim();
      const title = raw && raw.length > 1 ? raw : code;
      if (!cover) continue;
      seen.add(m[2]);
      items.push({
        id: m[1] + '/' + m[2] + '/' + code, title, cover, coverAspect: 16 / 9,
        url: this.BASE + '/zh/' + m[1] + '/' + m[2] + '/' + code + '.html',
        workCode: code, language: 'zh',
      });
    }
    return items;
  },

  async feed(key, req) {
    const sections = {
      chinese: 'chinese_random', censored: 'censored_random', uncensored: 'uncensored_random',
      amateur: 'amateurjav_random', mosaic: 'reducing-mosaic_random', animation: 'animation_random',
    };
    const section = sections[key];
    if (!section) throw Park.error('CONFIG', '未知列表');
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const url = this.BASE + '/zh/' + section + '/all/' + (page > 1 ? page + '.html' : 'index.html');
    const {doc} = await this.page(url);
    const items = this.cards(doc);
    if (!items.length) this.log({code: 'PARSE', action: 'feed', reason: 'UPSTREAM_EMPTY'});
    return {items, page, hasNext: items.length > 0};
  },

  async search(req) {
    const keyword = String(req.keyword || '').trim();
    if (!keyword) return {items: [], page: 1, hasNext: false};
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const url = this.BASE + '/zh/fc_search/all/' + encodeURIComponent(keyword) + '/' + page + '.html';
    const {doc} = await this.page(url);
    const items = this.cards(doc);
    return {items, page, hasNext: items.length > 0};
  },

  async detail(value) {
    const id = this.idValue(value), url = this.workUrl(id), {doc} = await this.page(url);
    const heading = Park.html.text(doc.querySelector('h1 b, h1')).replace(/\s+/g, ' ').trim();
    if (!heading) throw Park.error('NOT_FOUND', '影片不存在');
    const code = (/\b([A-Z]{2,6}-\d{2,6})\b/.exec(id.split('/')[2] + ' ' + heading) || [])[1] || id.split('/')[2];
    const title = heading.replace(/^\[[^\]]{1,12}\]\s*/, '').trim() || heading;
    const cover = this.coverUrl(doc.querySelector('img.thumb')?.getAttribute('src')
      || doc.querySelector('img[src*="fbhost"], img[src*="imgstream"]')?.getAttribute('src'));
    const keywords = doc.querySelector('meta[name="keywords"]')?.getAttribute('content') || '';
    const tags = [];
    for (const part of keywords.split(/[,，]/)) {
      const name = part.trim();
      if (!name || name.length > 40 || /^[A-Z]{2,6}-\d{2,6}$/.test(name) || tags.some(t => t.name === name)) continue;
      tags.push({name, keyword: name});
      if (tags.length >= 12) break;
    }
    return {
      id, title, cover, coverAspect: 16 / 9, url,
      workCode: code, language: 'zh', authors: [],
      tags: tags.length ? [{namespace: 'tag', label: '标签', tags}] : [],
      chapters: null, related: this.cards(doc).filter(x => x.id !== id).slice(0, 12),
    };
  },

  // 播放页由 content_mv_protect.js 在浏览器里生成地址；改为应用内网页按原站逻辑播放。
  async webVideo(value) {
    return {
      url: this.workUrl(value),
      navigationDomains: ['18av.mm-cg.com'],
      frameDomains: ['imgstream1.com', 'mjv18va.com', 'mmfree1.com', 'mm-cg.com'],
    };
  },
});
