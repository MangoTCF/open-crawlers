import { firefox } from 'playwright';
import fs from 'node:fs';

const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 1000, height: 700 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 200)));
page.on('console', (m) => console.log('[console]', m.type(), m.text().slice(0, 160)));

const spec = JSON.parse(fs.readFileSync('data/snapshots/0001-rhaphonotus-unctipensis.json', 'utf8'));
const runtime = fs.readFileSync('reference/0010-runtime.js', 'utf8');

await page.goto('http://localhost:8787/tools/pw-page.html');
await page.evaluate(() => { window.__errs = []; const ce = console.error.bind(console); console.error = (...a) => { window.__errs.push(a.map(x => (x instanceof Error) ? ('[' + x.name + ': ' + x.message + '] ' + (x.stack || '').split('\n').slice(1, 4).join(' ~ ')) : String(x)).join(' | ')); ce(...a); }; });
await page.evaluate(({ spec, runtime }) => {
  const vp = document.createElement('div');
  vp.id = 'generator-viewport';
  vp.setAttribute('data-initializing', '');
  const mwt = document.createElement('div');
  mwt.id = 'mw-content-text';
  const po = document.createElement('div');
  po.className = 'mw-parser-output';
  po.innerHTML = '<h1 id="firstHeading">Test specimen</h1><p>A paragraph of article text.</p><p>Another paragraph.</p>';
  mwt.appendChild(po);
  vp.appendChild(mwt);
  const cage = document.createElement('div');
  cage.id = 'spider-cage';
  cage.setAttribute('aria-hidden', 'true');
  const feed = document.createElement('div');
  feed.id = 'feed';
  feed.setAttribute('data-page-species', spec.mode);
  const feedInner = document.createElement('div');
  feedInner.setAttribute('data-page-species', spec.mode);
  feedInner.innerHTML = '<section><h2>Ecology</h2><p>Feed content paragraph.</p></section>';
  feed.appendChild(feedInner);
  document.body.appendChild(feed);
  const data = document.createElement('script');
  data.type = 'application/json';
  data.id = 'crawler-data';
  data.textContent = JSON.stringify(spec);
  document.body.append(vp, cage, data);
  const rt = document.createElement('script');
  rt.id = 'crawler-runtime';
  rt.textContent = runtime;
  document.body.appendChild(rt);
}, { spec, runtime });

await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const b = document.getElementById('cage-expand') || document.querySelector('.crawler-canvas-button');
    if (b) b.click();
  });
await page.mouse.move(500, 350);
await page.mouse.move(600, 400);
await page.waitForTimeout(6000);
const dump = await page.evaluate(() => {
  const ids = ['generator-viewport', 'spider-cage', 'generator-tools', 'crawler-canvas', 'cage-expand', 'feed'];
  const out = {};
  for (const id of ids) {
    const el = document.getElementById(id);
    out[id] = el ? { tag: el.tagName, kids: el.childElementCount, html: el.innerHTML.slice(0, 120) } : null;
  }
  out.bodyKids = Array.from(document.body.children).map((c) => c.id || c.tagName).slice(0, 15);
  out.errs = window.__errs;
  out.initializing = document.querySelectorAll('[data-initializing]').length;
  out.canvases = Array.from(document.querySelectorAll('canvas')).map((c) => [c.width, c.height]);
  out.canvasVisible = Array.from(document.querySelectorAll('canvas')).map((c) => getComputedStyle(c).display + '/' + getComputedStyle(c).visibility);
  out.canvasInk = Array.from(document.querySelectorAll('canvas')).map((c) => {
    try {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let ink = 0;
      for (let i = 0; i < d.length; i += 40) if (d[i + 3] > 8 && (d[i] > 40 || d[i + 1] > 40 || d[i + 2] > 40)) ink++;
      return ink;
    } catch (e) { return 'err ' + e.message; }
  });
  return out;
});
console.log(JSON.stringify(dump, null, 1));
const bbox = await page.evaluate(() => {
    const c = document.querySelectorAll('canvas')[2];
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) {
      const i = (y * c.width + x) * 4;
      if (d[i + 3] > 8 && (d[i] > 40 || d[i + 1] > 40 || d[i + 2] > 40)) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    const r = c.getBoundingClientRect();
    return { x: r.x + x0, y: r.y + y0, w: Math.max(40, x1 - x0 + 20), h: Math.max(40, y1 - y0 + 20) };
  });
  const dataUrl = await page.evaluate(() => document.querySelectorAll('canvas')[2].toDataURL('image/png'));
  const fs2 = await import('node:fs');
  fs2.writeFileSync('/tmp/opencode/stock-canvas.png', Buffer.from(dataUrl.split(',')[1], 'base64'));
  const clip = { x: Math.max(0, bbox.x - 10), y: Math.max(0, bbox.y - 10) };
  clip.width = Math.min(1000 - clip.x, bbox.w + 20);
  clip.height = Math.min(700 - clip.y, bbox.h + 20);
  if (clip.width > 30 && clip.height > 30) await page.screenshot({ path: '/tmp/opencode/stock-boot2.png', clip });
  else await page.screenshot({ path: '/tmp/opencode/stock-boot2.png' });
  console.log('bbox', JSON.stringify(bbox));
await b.close();
