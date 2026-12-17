import { firefox } from 'playwright';
import fs from 'node:fs';
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 848, height: 1174 } });
await page.goto('http://localhost:8787/tools/pw-page.html');
await page.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/picker-dbg.js', 'utf8') });
await page.waitForTimeout(400);
await page.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('spider')).click(); });
await page.waitForTimeout(4000);
const probe = await page.evaluate(() => {
  const s = window.OpenCrawlerOverlay.stats;
  const st = s.st, t = s.crawler;
  const sc = s.E.scene(t, st, s.time);
  return {
    heading: +st.heading.toFixed(2), x: Math.round(st.x), y: Math.round(st.y),
    speed: Math.round(t.speed), reach: +t.reach.toFixed(1),
    strokeDirs: sc.strokes.map(k => Math.round(Math.atan2(k.y2 - k.y1, k.x2 - k.x1) * 57.3)),
    feet: sc.dots.slice(0, 4).map(d => [Math.round(d.x), Math.round(d.y)])
  };
});
console.log(JSON.stringify(probe, null, 1));
await page.screenshot({ path: '/tmp/opencode/pw-livepath.png' });
await b.close();
