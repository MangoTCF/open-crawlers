/*
 * OpenCrawlers canvas renderer — paints a scene onto a 2D canvas context.
 * Depends on engine.js (window.OpenCrawlers). MIT licensed.
 */
(function (root) {
  'use strict';

  function draw(ctx, crawler, state, time, w, h, opts) {
    opts = opts || {};
    var s = root.OpenCrawlers.scene(crawler, state, time);

    ctx.save();
    // always erase first — a fully transparent bg fill is a no-op, so
    // transparent-bg callers (page overlay) would otherwise smear trails
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = opts.bg || s.bg;
    ctx.fillRect(0, 0, w, h);

    // faint dot grid — the "paper" the crawlers read
    if (opts.grid !== false) {
      ctx.fillStyle = s.gridColor;
      var gap = 28;
      for (var gx = gap; gx < w; gx += gap)
        for (var gy = gap; gy < h; gy += gap) ctx.fillRect(gx, gy, 1, 1);
    }

    // legs — landed steps carry a travelling glow (style animation)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var i = 0; i < s.strokes.length; i++) {
      var st = s.strokes[i];
      var glow = st.glow || 0;
      var lit = glow > 0.15;
      ctx.strokeStyle = lit ? s.glowColor : s.legColor;
      ctx.lineWidth = st.w * (1 + (lit ? glow * 1.2 : 0));
      ctx.beginPath();
      ctx.moveTo(st.x1, st.y1);
      ctx.lineTo(st.x2, st.y2);
      ctx.stroke();
    }

    // joints (knees)
    for (var j = 0; j < s.joints.length; j++) {
      var jt = s.joints[j];
      var jg = jt.glow || 0;
      ctx.fillStyle = jg > 0.15 ? s.glowColor : s.jointColor;
      ctx.beginPath();
      ctx.arc(jt.x, jt.y, jt.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // body shapes
    for (var f = 0; f < s.fills.length; f++) {
      var sh = s.fills[f];
      ctx.fillStyle = sh.fill;
      if (sh.kind === 'circle') {
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, sh.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot || 0);
        ctx.fillRect(-sh.w / 2, -sh.h / 2, sh.w, sh.h);
        ctx.restore();
      }
    }

    // dots: eyes + feet
    for (var d = 0; d < s.dots.length; d++) {
      var dot = s.dots[d];
      ctx.fillStyle = dot.fill;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return s;
  }

  var api = { draw: draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OpenCrawlersCanvas = api;
})(typeof window !== 'undefined' ? window : globalThis);
