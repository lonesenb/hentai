const {parseHTML} = await import('/Users/lafei/Downloads/逆向/聚合apk/Hentai-Park-main/tools/source-runner/node_modules/linkedom/esm/index.js');
import fs from 'node:fs';
const T = JSON.parse(fs.readFileSync('lab3.json', 'utf8'));
for (const c of T) {
  const html = fs.readFileSync(c.file, 'utf8');
  const {document} = parseHTML(html);
  console.log('\n##', c.tag, c.file);
  for (const sel of c.sels) {
    let n = 0, sample = '';
    try {
      const els = document.querySelectorAll(sel);
      n = els.length;
      if (n) {
        const el = els[0];
        const a = el.tagName === 'A' ? el : el.querySelector('a[href]');
        sample = `${el.tagName} ${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)} | imgsrc=${el.querySelector?.('img')?.getAttribute('src') || ''} | href=${a?.getAttribute('href') || ''}`;
      }
    } catch (e) { sample = 'ERR ' + e.message.slice(0, 40); }
    console.log(`  ${String(n).padStart(3)}  ${sel}   ${sample}`);
  }
}
