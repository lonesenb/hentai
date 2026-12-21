// 校验仓库：清单与脚本一致、SHA-256 匹配、manifest 可加载；--live 再打一次真实站点。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const APP = process.env.PARK_APP || path.resolve(ROOT, '..', 'Hentai-Park-main');
const live = process.argv.includes('--live');
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);

const host = await import(new URL('file://' + path.join(APP, 'tools/source-runner/host.mjs')).href);
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'index.json'), 'utf8'));
if (index.apiVersion !== 2) throw new Error('仓库 apiVersion 必须为 2');
if (!Array.isArray(index.sources) || !index.sources.length) throw new Error('sources 为空');

const problems = [];
const rows = [];
const stamp = '__ext_verify.js';

for (const entry of index.sources) {
  if (only && entry.key !== only) continue;
  const file = path.join(ROOT, entry.file);
  const bytes = fs.readFileSync(file);
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  if (entry.sha256 !== sha) problems.push(`${entry.key}: sha256 与文件不一致`);
  if (entry.apiVersion !== 2) problems.push(`${entry.key}: apiVersion 必须为 2`);

  const target = path.join(APP, 'assets/sources', stamp);
  fs.writeFileSync(target, bytes);
  let loaded;
  try { loaded = await host.loadSource(stamp); } finally { fs.rmSync(target, {force: true}); }
  const m = loaded.manifest;
  for (const field of ['key', 'name', 'version', 'minAppVersion', 'type', 'category']) {
    if (m[field] !== entry[field]) problems.push(`${entry.key}: 清单 ${field} 与脚本不一致（${entry[field]} ≠ ${m[field]}）`);
  }
  if (!/^\d+\.\d+\.\d+$/.test(m.version)) problems.push(`${entry.key}: version 不是三段数字`);

  const row = {key: m.key, version: m.version, type: m.type, live: '-'};
  if (live) {
    try {
      const caps = m.capabilities || {};
      const feedKey = m.defaultFeed || m.feeds?.[0]?.key;
      const feed = await loaded.call('feed', feedKey, {page: 1});
      const items = feed.items || [];
      if (!items.length) throw new Error('feed 返回空列表');
      const first = items[0];
      if (!first.id || !first.cover) throw new Error('列表条目缺少 id 或封面');
      const detail = await loaded.call('detail', first.id);
      if (!detail.title) throw new Error('详情缺少标题');
      let play = '';
      if (caps.videos) {
        const vs = await loaded.call('videos', first.id);
        if (!vs.length) throw new Error('videos 返回空');
        play = `${vs.length}源/${vs[0].format || 'mp4'}/${vs[0].quality || '?'}`;
      } else if (caps.webVideo) {
        const wv = await loaded.call('webVideo', first.id);
        play = wv.url ? 'web' : '';
      } else if (caps.chapter) {
        const ch = await loaded.call('chapter', first.id, detail.singleChapterId || '_');
        play = `${ch.pages.length}图`;
      }
      row.live = `列表${items.length} 详情✓ 播放${play || '—'}`;
    } catch (err) {
      row.live = `失败: ${err.code || ''} ${err.message}`.slice(0, 120);
      problems.push(`${entry.key}: 实站校验失败 ${err.code || ''} ${err.message}`);
    }
  }
  rows.push(row);
}

for (const r of rows) console.log(`  ${r.key.padEnd(12)} ${r.version.padEnd(7)} ${r.type.padEnd(7)} ${r.live}`);
if (problems.length) {
  console.error('\n问题：');
  for (const p of problems) console.error('  ✗ ' + p);
  process.exit(1);
}
console.log(`\n✓ ${rows.length} 个站点通过${live ? '（含实站）' : ''}校验`);
