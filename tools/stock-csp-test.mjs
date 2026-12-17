import { firefox } from 'playwright';
import fs from 'node:fs';
const b = await firefox.launch();

// Path 1: strict-CSP page, extension simulation (content script injects
// stock.js, bookmarklet dispatches the event)
const p1 = await b.newPage({ viewport: { width: 1000, height: 700 } });
p1.on('pageerror', (e) => console.log('[p1 pageerror]', e.message.slice(0, 160)));
await p1.goto('http://localhost:8787/tools/csp-page.html');
// stock.js as a same-origin script tag (allowed by script-src 'self'),
// launch via evaluate (CSP-free, like the content script's world)
await p1.evaluate(() => new Promise((res, rej) => {
  const s = document.createElement('script');
  s.src = '/firefox/stock.js'; s.onload = res; s.onerror = () => rej(new Error('script load failed'));
  document.head.appendChild(s);
}));
await p1.evaluate(() => {
  const ok = typeof window.__ocStockLaunch === 'function';
  if (!ok) return 'no __ocStockLaunch';
  // stand in for the content script's listener
  window.dispatchEvent(new CustomEvent('oc-stock'));
  if (window.__ocStockLaunch) window.__ocStockLaunch();
  return ok ? 'launched' : 'failed';
});
await p1.waitForTimeout(3500);
await p1.mouse.move(500, 350); await p1.mouse.move(620, 420);
await p1.waitForTimeout(4000);
const s1 = await p1.evaluate(() => ({
  chip: (document.getElementById('oc-stock-chip') || {}).textContent || null,
  canvases: document.querySelectorAll('canvas').length,
  ink: Array.from(document.querySelectorAll('canvas')).map((c) => {
    try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
      for (let i = 0; i < d.length; i += 40) if (Math.max(d[i], d[i + 1], d[i + 2]) > 20 && d[i + 3] > 16) n++;
      return n; } catch (e) { return 'err'; }
  })
}));
console.log('strict-CSP + extension:', JSON.stringify(s1));
await p1.screenshot({ path: '/tmp/opencode/stock-csp.png' });

// Path 2: lenient page, no extension → fetch fallback boot
const p2 = await b.newPage({ viewport: { width: 1000, height: 700 } });
p2.on('pageerror', (e) => console.log('[p2 pageerror]', e.message.slice(0, 160)));
await p2.goto('http://localhost:8787/tools/pw-page.html');
await p2.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/stock-dbg.js', 'utf8') });
await p2.waitForTimeout(4500);
const s2 = await p2.evaluate(() => ({
  chip: (document.getElementById('oc-stock-chip') || {}).textContent || null,
  canvases: document.querySelectorAll('canvas').length
}));
console.log('lenient + fallback:', JSON.stringify(s2));
await b.close();
