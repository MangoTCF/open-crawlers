import { firefox } from 'playwright';
import fs from 'node:fs';
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 1000, height: 700 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 200)));
const payload = fs.readFileSync('/tmp/opencode/dbtest/stock-dbg.js', 'utf8');
await page.goto('http://localhost:8787/tools/pw-page.html');
await page.evaluate(() => {
  window.__errs = [];
  const ce = console.error.bind(console);
  console.error = (...a) => {
    window.__errs.push(a.map((x) => (x instanceof Error ? '[' + x.name + ': ' + x.message + ']' : String(x))).join(' | '));
  };
});
await page.addScriptTag({ content: payload }); // boot 1
await page.waitForTimeout(3500);
await page.mouse.move(500, 350);
await page.mouse.move(620, 420);
await page.waitForTimeout(4000);
const s1 = await page.evaluate(() => ({
  chip: (document.getElementById('oc-stock-chip') || {}).textContent,
  canvases: document.querySelectorAll('canvas').length,
  ink: Array.from(document.querySelectorAll('canvas')).map((c) => {
    try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
      for (let i = 0; i < d.length; i += 40) if (d[i + 3] > 8 && (d[i] > 40 || d[i + 1] > 40 || d[i + 2] > 40)) n++;
      return n; } catch (e) { return 'err'; }
  }),
  errs: window.__errs
}));
console.log('boot 1:', JSON.stringify(s1));
await page.addScriptTag({ content: payload }); // boot 2 — different specimen
await page.waitForTimeout(3500);
const s2 = await page.evaluate(() => ({
  chip: (document.getElementById('oc-stock-chip') || {}).textContent,
  runtimes: document.querySelectorAll('#crawler-runtime').length,
  chips: document.querySelectorAll('#oc-stock-chip').length,
  canvases: document.querySelectorAll('canvas').length
}));
console.log('boot 2:', JSON.stringify(s2));
await page.screenshot({ path: '/tmp/opencode/stock-book.png' });
await b.close();
