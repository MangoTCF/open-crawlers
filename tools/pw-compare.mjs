import { firefox } from 'playwright';
import fs from 'node:fs';
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 848, height: 1174 } });
await page.goto('http://localhost:8787/tools/pw-page.html');
await page.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/picker-dbg.js', 'utf8') });
await page.waitForTimeout(400);
await page.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('spider')).click(); });
await page.waitForTimeout(4000);
const out = await page.evaluate(() => {
  const s = window.OpenCrawlerOverlay.stats;
  const E = s.E, t = s.crawler;
  const dirsOf = (st, time) => {
    const sc = E.scene(t, st, time);
    return sc.strokes.map(k => Math.round(Math.atan2(k.y2 - k.y1, k.x2 - k.x1) * 57.3));
  };
  const liveDirs = dirsOf(s.st, s.time);
  // fresh synchronous sim on the same crawler params
  const st2 = { x: -80, y: 1174 * 0.65, heading: 0 };
  let entered = false, time = 0;
  for (let i = 0; i < 700; i++) {
    const dt = 1 / 143;
    E.advance(t, st2, dt * (entered ? 1 : 2.2), time, null, entered ? { w: 848, h: 1174 } : null);
    if (!entered && st2.x > 0) entered = true;
    time += dt;
  }
  const simDirs = dirsOf(st2, time);
  const spread = (d) => { let m = 0; for (const a of d) for (const c of d) { let x = Math.abs(a - c) % 360; if (x > 180) x = 360 - x; if (x > m) m = x; } return Math.round(m); };
  return { liveSpread: spread(liveDirs), simSpread: spread(simDirs), liveDirs: liveDirs.slice(0, 8), simDirs: simDirs.slice(0, 8), speed: Math.round(t.speed) };
});
console.log(JSON.stringify(out, null, 1));
await page.screenshot({ path: '/tmp/opencode/pw-compare.png' });
await b.close();
