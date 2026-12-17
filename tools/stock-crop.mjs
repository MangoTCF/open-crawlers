import { firefox } from 'playwright';
import fs from 'node:fs';
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 1000, height: 700 } });
await page.goto('http://localhost:8787/tools/pw-page.html');
await page.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/stock-dbg.js', 'utf8') });
await page.waitForTimeout(3500);
await page.mouse.move(500, 350); await page.mouse.move(620, 420);
await page.waitForTimeout(5000);
const dataUrl = await page.evaluate(() => {
  let best = null, bestLit = -1;
  const scan = (c) => {
    try {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let lit = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) > 20 && d[i + 3] > 16) lit++;
      return lit;
    } catch (e) { return 0; }
  };
  for (const c of document.querySelectorAll('canvas')) {
    const lit = scan(c);
    if (lit > bestLit) { bestLit = lit; best = c; }
  }
  if (!best) return null;
  const d = best.getContext('2d').getImageData(0, 0, best.width, best.height).data;
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < best.height; y += 2) for (let x = 0; x < best.width; x += 2) {
    const i = (y * best.width + x) * 4;
    if (Math.max(d[i], d[i + 1], d[i + 2]) > 20 && d[i + 3] > 16) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  const pad = 60;
  const o = document.createElement('canvas');
  o.width = Math.min(best.width, x1 - x0 + 1 + pad * 2);
  o.height = Math.min(best.height, y1 - y0 + 1 + pad * 2);
  o.getContext('2d').drawImage(best, -x0 + pad, -y0 + pad);
  return o.toDataURL('image/png');
});
if (dataUrl) {
  fs.writeFileSync('/tmp/opencode/stock-crop.png', Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('wrote /tmp/opencode/stock-crop.png');
} else console.log('no canvas with ink');
await b.close();
