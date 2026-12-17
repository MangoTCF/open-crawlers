import { firefox } from 'playwright';
import fs from 'node:fs';
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 848, height: 1174 } });
await page.goto('http://localhost:8787/tools/pw-page.html');
await page.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/picker-dbg.js', 'utf8') });
await page.waitForTimeout(300);
await page.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('spider')).click(); });
await page.waitForTimeout(3000);
const out = await page.evaluate(() => {
  const s = window.OpenCrawlerOverlay.stats;
  const E = s.E, t = s.crawler, st = s.st;
  const g = st._gait;
  const round = (a) => Array.from(a || []).map(v => +(+v).toFixed(1));
  const frame = E.bodyFrame ? E.bodyFrame(t, st, s.time) : null;
  const sc = E.scene(t, st, s.time);
  return {
    gaitKeys: g ? Object.keys(g) : null,
    planted: g && round(g.planted),
    targets: g && g.target && Array.from(g.target).map(p => [Math.round(p[0]), Math.round(p[1])]),
    liveT: g && g.live && Array.from(g.live).map(p => [Math.round(p[0]), Math.round(p[1])]),
    restDirs: g && g.restDir && g.restDir.map(d => +(Math.atan2(d[1], d[0]) * 57.3).toFixed(0)),
    body: { x: Math.round(st.x), y: Math.round(st.y), hdg: +st.heading.toFixed(2) },
    strokeDirs: sc.strokes.map(k => Math.round(Math.atan2(k.y2 - k.y1, k.x2 - k.x1) * 57.3)),
    feet: sc.dots.map(d => [Math.round(d.x), Math.round(d.y)])
  };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
