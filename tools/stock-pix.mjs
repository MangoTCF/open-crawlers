import { firefox } from 'playwright';
import fs from 'node:fs';
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 1000, height: 700 } });
await page.goto('http://localhost:8787/tools/pw-page.html');
await page.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/stock-dbg.js', 'utf8') });
await page.waitForTimeout(3500);
await page.mouse.move(500, 350); await page.mouse.move(620, 420);
await page.waitForTimeout(5000);
const stats = await page.evaluate(() => Array.from(document.querySelectorAll('canvas')).map((c, k) => {
  try {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let maxL = 0, lit = 0, maxA = 0;
    for (let i = 0; i < d.length; i += 4) {
      const l = Math.max(d[i], d[i + 1], d[i + 2]);
      if (l > maxL) maxL = l;
      if (d[i + 3] > maxA) maxA = d[i + 3];
      if (l > 20 && d[i + 3] > 16) lit++;
    }
    return { k, w: c.width, h: c.height, maxL, maxA, lit, style: c.style.cssText.slice(0, 90) };
  } catch (e) { return { k, err: e.message }; }
}));
console.log(JSON.stringify(stats, null, 1));
await b.close();
