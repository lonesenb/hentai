// 由插件脚本生成 index.json：manifest 与摘要始终来自脚本本体，避免手写清单漂移。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const APP = process.env.PARK_APP || path.resolve(ROOT, '..', 'Hentai-Park-main');
const REPO_NAME = process.env.PARK_REPO_NAME || 'HentaiPark 第三方站点（自建）';

const host = await import(new URL('file://' + path.join(APP, 'tools/source-runner/host.mjs')).href);
const PASS = path.join(ROOT, 'sites', 'pass-all.txt');
const ALLOW = fs.existsSync(PASS) ? new Set(fs.readFileSync(PASS, 'utf8').split(/\s+/).filter(Boolean)) : null;
const FILES = fs.readdirSync(ROOT).filter(n => n.endsWith('.js') && !n.includes(path.sep) && (!ALLOW || ALLOW.has(n.slice(0, -3))));
const stamp = '__ext_index.js';
const sources = [];

for (const name of FILES.sort()) {
  const bytes = fs.readFileSync(path.join(ROOT, name));
  const target = path.join(APP, 'assets/sources', stamp);
  fs.writeFileSync(target, bytes);
  try {
    const {manifest} = await host.loadSource(stamp);
    sources.push({
      key: manifest.key,
      name: manifest.name,
      version: manifest.version,
      minAppVersion: manifest.minAppVersion,
      type: manifest.type,
      category: manifest.category,
      description: manifest.description,
      file: name,
      apiVersion: 2,
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    });
  } finally {
    fs.rmSync(target, {force: true});
  }
}

const index = {name: REPO_NAME, apiVersion: 2, sources};
fs.writeFileSync(path.join(ROOT, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(`index.json：${sources.length} 个站点`);
for (const s of sources) console.log(`  ${s.key.padEnd(12)} ${s.version}  ${s.file}  ${s.sha256.slice(0, 12)}…`);
