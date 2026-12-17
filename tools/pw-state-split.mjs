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
  const spread = (st2, time) => {
    const d = E.scene(t, st2, time).strokes.map(k => Math.atan2(k.y2 - k.y1, k.x2 - k.x1) * 57.3);
    let m = 0;
    for (const a of d) for (const c of d) { let x = Math.abs(a - c) % 360; if (x > 180) x = 360 - x; if (x > m) m = x; }
    return Math.round(m);
  };
  const live = spread(st, s.time);
  // (a) fresh body state at the live attractor
  const stA = { x: Math.round(st.x), y: 500, heading: -1.55 };
  let timeA = s.time;
  for (let i = 0; i < 90; i++) { E.advance(t, stA, 1 / 60, timeA, null, { w: 848, h: 1174 }); timeA += 1 / 60; }
  const freshAtAttractor = spread(stA, timeA);
  // (b) live body state, gait state wiped
  const stB = { x: st.x, y: st.y, heading: st.heading };
  let timeB = s.time;
  for (let i = 0; i < 90; i++) { E.advance(t, stB, 1 / 60, timeB, null, { w: 848, h: 1174 }); timeB += 1 / 60; }
  const freshGaitLiveBody = spread(stB, timeB);
  // (c) the live gait internals
  const g = st._gait;
  const gaitDump = g ? { n: g.n, planted: Array.from(g.planted || []).map(Number), swing: Array.from(g.swing || []).map(v => +v.toFixed(2)) } : null;
  return { live, freshAtAttractor, freshGaitLiveBody, body: { x: Math.round(st.x), y: Math.round(st.y), hdg: +st.heading.toFixed(2) }, gaitDump };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
