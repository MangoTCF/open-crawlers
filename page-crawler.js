/*
 * OpenCrawlers page overlay — releases a crawler onto any page.
 * The homage to the original's bookmarklet trick, minus the bookmarklet.
 *
 *   OpenCrawlerOverlay.attach(crawler)   // crawler from E.generate / E.fromSnapshot
 *
 * The creature walks in from offscreen, then wanders; click anywhere to
 * send it somewhere. MIT licensed.
 */
(function (root) {
  'use strict';

  var E = root.OpenCrawlers;
  var C = root.OpenCrawlersCanvas;

  function attach(crawler, opts) {
    opts = opts || {};
    var canvas = document.createElement('canvas');
    canvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483647;';
    document.body.appendChild(canvas);

    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = window.innerWidth, h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    var ctx = canvas.getContext('2d');

    // scale wander speed to the viewport — a 60 px/s crawl reads as frozen
    // on a 2560-wide screen
    crawler.speed *= Math.min(3, Math.max(1, Math.hypot(w, h) / 1200));

    // walk in from offscreen left, mid-height
    var st = { x: -80, y: h * 0.65, heading: 0 };
    var entered = false;
    var target = null;
    var t0 = performance.now(), last = t0;

    window.addEventListener('resize', onResize);
    document.addEventListener('click', onClick);

    function onResize() {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
    }
    function onClick(ev) {
      if (ev.target === canvas) return;
      target = { x: ev.clientX, y: ev.clientY };
    }

    var raf = 0;
    var stats = (root.OpenCrawlerOverlay.stats =
      root.OpenCrawlerOverlay.stats || { frames: 0, lastDt: 0, x: 0, y: 0 });
    (function loop(now) {
      var time = (now - t0) / 1000;
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      var bounds = entered ? { w: w, h: h } : null;
      E.advance(crawler, st, dt * (entered ? 1 : 2.2), time, entered ? target : null, bounds);
      if (!entered && st.x > 0) entered = true;
      stats.frames++;
      stats.lastDt = dt;
      stats.x = st.x;
      stats.y = st.y;
      // live-page probes can reach the real scene state through stats
      stats.st = st;
      stats.crawler = crawler;
      stats.time = time;
      stats.E = E;
      ctx.save();
      ctx.scale(dpr, dpr);
      C.draw(ctx, crawler, st, time, w, h, { bg: 'rgba(0,0,0,0)', grid: false });
      ctx.restore();
      raf = requestAnimationFrame(loop);
    })(t0);

    return {
      detach: function () {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', onResize);
        document.removeEventListener('click', onClick);
        canvas.remove();
      }
    };
  }

  var api = { attach: attach };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OpenCrawlerOverlay = api;
})(typeof window !== 'undefined' ? window : globalThis);
