import { firefox } from 'playwright';
import fs from 'node:fs';
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 848, height: 1174 } });
await page.goto('http://localhost:8787/tools/pw-page.html');
await page.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/picker-dbg.js', 'utf8') });
await page.waitForTimeout(400);
const btn = await page.evaluate(() => {
  const b = Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('spider'));
  const r = b.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
console.log('button at', btn);
await page.evaluate((p) => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('spider')).click(); }, btn);
await page.waitForTimeout(3000);
const out = await page.evaluate((btn) => {
  const s = window.OpenCrawlerOverlay.stats;
  const E = s.E, t = s.crawler;
  const dirsOf = (st, time) => E.scene(t, st, time).strokes.map(k => Math.round(Math.atan2(k.y2 - k.y1, k.x2 - k.x1) * 57.3));
  const spread = (d) => { let m = 0; for (const a of d) for (const c of d) { let x = Math.abs(a - c) % 360; if (x > 180) x = 360 - x; if (x > m) m = x; } return Math.round(m); };
  const run = (target) => {
    const st = { x: -80, y: 1174 * 0.65, heading: 0 };
    let entered = false, time = 0;
    for (let i = 0; i < 700; i++) {
      const dt = 1 / 143;
      E.advance(t, st, dt * (entered ? 1 : 2.2), time, entered ? target : null, entered ? { w: 848, h: 1174 } : null);
      if (!entered && st.x > 0) entered = true;
      time += dt;
    }
    return { spread: spread(dirsOf(st, time)), x: Math.round(st.x), y: Math.round(st.y), hdg: +st.heading.toFixed(2) };
  };
  return { live: { spread: spread(dirsOf(s.st, s.time)), x: Math.round(s.st.x), y: Math.round(s.st.y), hdg: +s.st.heading.toFixed(2) }, simNoTarget: run(null), simWithTarget: run(btn) };
}, btn);
console.log(JSON.stringify(out, null, 1));
await b.close();
