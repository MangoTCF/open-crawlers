import { firefox } from 'playwright';
import fs from 'node:fs';
const b = await firefox.launch();
const results = [];
for (let i = 0; i < 10; i++) {
  const page = await b.newPage({ viewport: { width: 848, height: 1174 } });
  await page.goto('http://localhost:8787/tools/pw-page.html');
  await page.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/picker-dbg.js', 'utf8') });
  await page.waitForTimeout(300);
  await page.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('spider')).click(); });
  await page.waitForTimeout(3000);
  const r = await page.evaluate(() => {
    const s = window.OpenCrawlerOverlay.stats;
    const d = s.E.scene(s.crawler, s.st, s.time).strokes.map(k => Math.atan2(k.y2 - k.y1, k.x2 - k.x1) * 57.3);
    let m = 0;
    for (const a of d) for (const c of d) { let x = Math.abs(a - c) % 360; if (x > 180) x = 360 - x; if (x > m) m = x; }
    return { spread: Math.round(m), x: Math.round(s.st.x), y: Math.round(s.st.y), hdg: +s.st.heading.toFixed(2), frames: s.frames, dt: +s.lastDt.toFixed(3) };
  });
  results.push(r);
  await page.close();
}
console.log(JSON.stringify(results, null, 1));
const collapsed = results.filter((r) => r.spread < 60).length;
console.log('collapsed:', collapsed + '/10');
await b.close();
