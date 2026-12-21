import {decompressFromBase64} from './lz.mjs';
// Dean Edwards packer unpacker (pure parse, no eval) + shared probe helpers.
export function readJsString(s, i) {
  const q = s[i];
  if (q !== "'" && q !== '"') throw new Error('not a string at ' + i);
  let out = '';
  i++;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      const n = s[i + 1];
      const map = {n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0'};
      if (n === 'x') { out += String.fromCharCode(parseInt(s.substr(i + 2, 2), 16)); i += 4; continue; }
      if (n === 'u') { out += String.fromCharCode(parseInt(s.substr(i + 2, 4), 16)); i += 6; continue; }
      out += map[n] !== undefined ? map[n] : n;
      i += 2;
      continue;
    }
    if (c === q) return {value: out, next: i + 1};
    out += c;
    i++;
  }
  throw new Error('unterminated string');
}
export function unpackPacker(src) {
  const at = src.indexOf('eval(function(p,a,c,k,e,d)');
  if (at < 0) return null;
  // find the argument list start: '}(' after the packer body
  const bodyEnd = src.indexOf('}(', at);
  if (bodyEnd < 0) return null;
  let i = bodyEnd + 2;
  const p = readJsString(src, i); i = p.next;
  while (src[i] === ',' || src[i] === ' ') i++;
  let j = i; while (/[0-9]/.test(src[j])) j++;
  const a = parseInt(src.slice(i, j), 10); i = j;
  while (src[i] === ',' || src[i] === ' ') i++;
  j = i; while (/[0-9]/.test(src[j])) j++;
  const c = parseInt(src.slice(i, j), 10); i = j;
  while (src[i] === ',' || src[i] === ' ') i++;
  const k = readJsString(src, i); i = k.next;
  // skip '.split('|')'
  let keys = k.value.split('|');
  if (keys.length === 1 && /^[A-Za-z0-9+/=]+$/.test(k.value)) {
    const b64 = k.value + '='.repeat((4 - (k.value.length % 4)) % 4);
    const dec = Buffer.from(b64, 'base64').toString('utf8');
    if (dec.includes('|')) keys = dec.split('|');
    else {
      const lz = decompressFromBase64(k.value);
      if (lz && lz.includes('|')) keys = lz.split('|');
    }
  }
  // replicate the packer decoder
  const e = (n) => (n < a ? '' : e(Math.floor(n / a))) + ((n = n % a) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
  const d = {};
  const dict = {};
  let counter = c;
  while (counter--) {
    dict[e(counter)] = keys[counter] || e(counter);
  }
  let out = p.value;
  for (let n = c - 1; n >= 0; n--) {
    if (keys[n]) out = out.replace(new RegExp('\\b' + e(n) + '\\b', 'g'), keys[n]);
  }
  return out;
}
export function extractJsArray(text, name) {
  const re = new RegExp('(?:var\\s+)?' + name + '\\s*=\\s*\\[([\\s\\S]*?)\\]');
  const m = re.exec(text);
  if (!m) return [];
  const body = m[1];
  const out = [];
  const reStr = /'([^']*)'|"([^"]*)"/g;
  let x;
  while ((x = reStr.exec(body))) out.push(x[1] !== undefined ? x[1] : x[2]);
  return out;
}
export const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
export async function get(url, headers = {}, timeout = 25000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, {headers: {'user-agent': MOBILE_UA, accept: 'text/html,*/*', 'accept-language': 'zh-CN,zh;q=0.9', ...headers}, signal: ctl.signal, redirect: 'follow'});
    return {status: r.status, headers: r.headers, body: await r.text(), url: r.url};
  } catch (e) { return {status: 0, body: '', error: String(e.message || e), url}; }
  finally { clearTimeout(t); }
}
