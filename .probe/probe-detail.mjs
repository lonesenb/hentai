import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..');
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const map = {
  mhua5com: 'https://mhua5.com/index.php/comic/quanshaodetieshenfanyiguan',
  twmangacom: 'https://twmanga.com/comic/youlianpengyouyulianrennihuixuannayige-yugonghexi',
  manhuaguicc: 'https://www.manhuagui.cc/comic/dafengdagengren',
  rawbakasite: 'https://rawbaka.site/manga/genkai-shuuraku-wo-datsu-mura-shi-ta-renkinjutsu-shi-tokai-de-saikyou-na-no-ga-bare-makuru-rougai-do-78854/',
  wnacgcom: 'https://www.wnacg.com/photos-index-aid-412642.html',
  '8comiccom': 'https://www.8comic.com/html/24547.html',
  fumanhuacom: 'https://www.fumanhua.net/manhua/1/',
  manhuaguicom: 'https://www.manhuagui.com/comic/11227/',
  twmanhuagui: 'https://tw.manhuagui.com/comic/16034/',
  dm5com: 'https://www.dm5.com/m1864408/',
  dm9com: 'https://www.dm9.com/m1864408/',
  '1kkkcom': 'https://www.1kkk.com/m1864408/',
  mangabzcom: 'https://www.mangabz.com/27191bz/',
  yymanhuacom: 'https://www.yymanhua.com/35266yy/',
  baozimhorg: 'https://www.baozimh.org/manga/wuliandianfeng-pikapi',
};
async function get(url, referer) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(url, {headers: {'user-agent': UA, accept: 'text/html,*/*', 'accept-language': 'zh-CN,zh;q=0.9', ...(referer ? {referer} : {})}, signal: ctl.signal, redirect: 'follow'});
    const body = await r.text();
    return {status: r.status, body, url: r.url};
  } catch (e) { return {status: 0, body: '', error: String(e.message || e), url}; }
  finally { clearTimeout(t); }
}
const out = [];
for (const [key, url] of Object.entries(map)) {
  if (process.argv[2] && process.argv[2] !== key) continue;
  const r = await get(url);
  fs.writeFileSync(path.join(ROOT, '.probe', key + '-detail.html'), r.body || '');
  out.push({key, status: r.status, bytes: (r.body || '').length, final: r.url, error: r.error});
  console.log(key.padEnd(14), r.status, String((r.body || '').length).padEnd(8), r.url, r.error || '');
}
fs.writeFileSync(path.join(ROOT, '.probe', 'detail-report.json'), JSON.stringify(out, null, 1));
