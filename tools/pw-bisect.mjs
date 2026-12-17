import { firefox } from 'playwright';
import fs from 'node:fs';
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 848, height: 1174 } });
await page.goto('http://localhost:8787/tools/pw-page.html');
await page.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/picker-dbg.js', 'utf8') });
await page.waitForTimeout(400);
await page.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('spider')).click(); });
await page.waitForTimeout(3000);
const out = await page.evaluate(async () => {
  const s = window.OpenCrawlerOverlay.stats;
  const E = s.E, C = window.OpenCrawlersCanvas, t = s.crawler;
  const spread = (st, time) => {
    const d = E.scene(t, st, time).strokes.map(k => Math.atan2(k.y2 - k.y1, k.x2 - k.x1) * 57.3);
    let m = 0;
    for (const a of d) for (const c of d) { let x = Math.abs(a - c) % 360; if (x > 180) x = 360 - x; if (x > m) m = x; }
    return Math.round(m);
  };
  const canvas = document.createElement('canvas');
  canvas.width = 848; canvas.height = 1174;
  const ctx = canvas.getContext('2d');

  function runRaf(useDraw) {
    return new Promise((resolve) => {
      const st = { x: -80, y: 1174 * 0.65, heading: 0 };
      let entered = false, time = 0, last = performance.now();
      const t0 = last;
      function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        time = (now - t0) / 1000;
        E.advance(t, st, dt * (entered ? 1 : 2.2), time, { x: 255, y: 55 }, entered ? { w: 848, h: 1174 } : null);
        if (!entered && st.x > 0) entered = true;
        if (useDraw) { ctx.save(); C.draw(ctx, t, st, time, 848, 1174, { bg: 'rgba(0,0,0,0)', grid: false }); ctx.restore(); }
        if (time >= 4) resolve({ spread: spread(st, time), x: Math.round(st.x), y: Math.round(st.y), hdg: +st.heading.toFixed(2) });
        else requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    });
  }

  const withDraw = await runRaf(true);
  const noDraw = await runRaf(false);

  // reset the live crawler's gait state, keep body state
  const st3 = s.st;
  delete st3._gait; delete st3._style; delete st3._chain;
  let time3 = s.time;
  for (let i = 0; i < 120; i++) { E.advance(t, st3, 1 / 143, time3, null, { w: 848, h: 1174 }); time3 += 1 / 143; }
  const reset = { spread: spread(st3, time3), x: Math.round(st3.x), y: Math.round(st3.y), hdg: +st3.heading.toFixed(2) };

  return { liveBeforeReset: spread(s.st, s.time), withDraw, noDraw, reset };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
