#!/usr/bin/env node
/* Leg-motion probe on real Gecko: how far do feet and leg strokes travel
 * over one second while the body walks? */
'use strict';
import { firefox } from 'playwright';

const browser = await firefox.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://localhost:8787/tools/pw-page.html');

const out = await page.evaluate(async () => {
  const E = window.OpenCrawlers;
  const t = E.generate(12345, 'spider');
  t.speed *= 2.5; // viewport-scaled like the overlay does
  const st = { x: -80, y: 468, heading: 0 };
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;';
  document.body.appendChild(canvas);
  const w = 1280, h = 720;
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  let entered = false, steps = 0, prevDone = null;

  function frame(now) {
    return new Promise((res) => requestAnimationFrame(res)).then((ts) => {
      void now;
      return ts;
    });
  }

  const t0 = performance.now();
  let last = t0;
  let samples = [];
  await new Promise((resolve) => {
    function loop(now) {
      const time = (now - t0) / 1000;
      const dt = 1/160; // force 160 Hz like the user display
      last = now;
      E.advance(t, st, dt * (entered ? 1 : 2.2), (now - t0)/1000 * 1, null, entered ? { w, h } : null); last = now;
      if (!entered && st.x > 0) entered = true;
      const g = st._gait;
      if (g) {
        steps += g.swingDone.filter(Boolean).length;
        if (prevDone === null) prevDone = g.swingDone.slice();
      }
      window.OpenCrawlersCanvas.draw(ctx, t, st, time, w, h, { bg: 'rgba(0,0,0,0)', grid: false });
      if (time >= 5 && samples.length < 2) {
        if (samples.length === 1 && time - samples[0].time < 1) { /* wait */ }
        else {
          const s = E.scene(t, st, time);
          samples.push({
            time: +time.toFixed(2),
            feet: s.dots.map((d) => [+d.x.toFixed(1), +d.y.toFixed(1)]),
            strokeEnds: s.strokes.map((k) => [+k.x2.toFixed(1), +k.y2.toFixed(1)]),
            steps
          });
        }
      }
      if (samples.length >= 2) resolve();
      else requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  });

  const [a, b] = samples;
  // per-foot displacement over the gap (nearest-match)
  let footDisp = 0;
  for (const f of a.feet) {
    let best = 1e9;
    for (const g2 of b.feet) best = Math.min(best, Math.hypot(f[0] - g2[0], f[1] - g2[1]));
    footDisp += best;
  }
  footDisp /= a.feet.length;
  let endDisp = 0;
  for (const f of a.strokeEnds) {
    let best = 1e9;
    for (const g2 of b.strokeEnds) best = Math.min(best, Math.hypot(f[0] - g2[0], f[1] - g2[1]));
    endDisp += best;
  }
  endDisp /= a.strokeEnds.length;
  return {
    gapSeconds: +(b.time - a.time).toFixed(2),
    bodyMoved: +Math.hypot(0, 0).toFixed(0),
    stepsInGap: b.steps - a.steps,
    meanFootDisp: +footDisp.toFixed(1),
    meanStrokeEndDisp: +endDisp.toFixed(1)
  };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();