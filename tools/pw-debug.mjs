#!/usr/bin/env node
/* Runtime debug harness on real Firefox (Gecko): releases a crawler,
 * lets it walk, screenshots, and reports leg geometry. */
'use strict';

import { firefox } from 'playwright';

const SHOT = process.argv[2] || '/tmp/opencode/pw-spider.png';
const KIND = process.argv[3] || 'spider';
const SECONDS = +(process.argv[4] || 6);

(async () => {
  const browser = await firefox.launch();
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 2
  });
  page.on('console', (m) => console.log('[console]', m.type(), m.text()));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));

  await page.goto('http://localhost:8787/tools/pw-page.html');
  // release through the same overlay the bookmarklet uses
  const report = await page.evaluate(async ([kind, seconds]) => {
    const E = window.OpenCrawlers;
    const t = E.generate(12345, kind);
    const st = { x: -80, y: window.innerHeight * 0.65, heading: 0 };
    // mimic page-crawler attach inline so we keep a handle on state
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;';
    document.body.appendChild(canvas);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    let entered = false, t0 = performance.now(), last = t0;
    await new Promise((resolve) => {
      function loop(now) {
        const time = (now - t0) / 1000;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        E.advance(t, st, dt * (entered ? 1 : 2.2), time, null, entered ? { w, h } : null);
        if (!entered && st.x > 0) entered = true;
        window.OpenCrawlersCanvas.draw(ctx, t, st, time, w, h, { bg: 'rgba(0,0,0,0)', grid: false });
        if (time < seconds) requestAnimationFrame(loop);
        else resolve();
      }
      requestAnimationFrame(loop);
    });
    const g = st._gait;
    const scene = E.scene(t, st, (performance.now() - t0) / 1000);
    // leg direction histogram: which way do strokes point?
    const dirs = scene.strokes.map((k) => {
      const a = Math.atan2(k.y2 - k.y1, k.x2 - k.x1);
      return +(a * 180 / Math.PI).toFixed(0);
    });
    const hist = {};
    for (const d of dirs) {
      const bucket = Math.round(d / 45) * 45;
      hist[bucket] = (hist[bucket] || 0) + 1;
    }
    return {
      body: [+st.x.toFixed(0), +st.y.toFixed(0)],
      speed: +t.speed.toFixed(0),
      reach: +(t.reach || t.legReach || 0).toFixed(0),
      strokeDirs: hist,
      feet: scene.dots.slice(0, 10).map((d) => [+d.x.toFixed(0), +d.y.toFixed(0)]),
      swingDuty: g ? +(g.swing.filter((x) => x > 0).length / g.n).toFixed(2) : null
    };
  }, [KIND, SECONDS]);

  console.log(JSON.stringify(report, null, 1));
  // close-up clip around the body (deviceScaleFactor 2 -> clip is in CSS px)
  const bx = report.body[0], by = report.body[1];
  await page.screenshot({
    path: SHOT,
    clip: {
      x: Math.max(0, bx - 160),
      y: Math.max(0, by - 120),
      width: 320,
      height: 240
    }
  });
  await browser.close();
})();