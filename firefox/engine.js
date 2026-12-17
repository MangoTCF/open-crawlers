/*
 * OpenCrawlers engine — seeded generative crawling creatures.
 * No dependencies, no chain. MIT licensed.
 *
 * Two sources of creatures:
 *   generate(seed)   — procedural, invented here from a seed
 *   fromSnapshot(s) — the original Crawlers parameter set harvested from
 *                     Slava Rybin's artwork pages (daily.xyz / OpenSea),
 *                     re-driven by this engine. Names, colors, anatomy and
 *                     gait character come from the original settings; the
 *                     motion model is our own approximation (step-cycle CPG
 *                     with neighbor/side coupling) of the original Tegotae
 *                     system.
 *
 * Exposed as `OpenCrawlers` (browser global) or via require() (Node).
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- random

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedFrom(str) {
    var h = 2166136261 >>> 0;
    str = String(str);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // ---------------------------------------------------------------- helpers

  function frac(v) { return v - Math.floor(v); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(u) { return u * u * (3 - 2 * u); }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function range(rng, a, b) { return a + rng() * (b - a); }

  function hexToRgba(hex, alpha) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16) || 0;
    var g = parseInt(h.slice(2, 4), 16) || 0;
    var b = parseInt(h.slice(4, 6), 16) || 0;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + (alpha == null ? 1 : alpha) + ')';
  }

  var PALETTES = [
    { name: 'blueprint', bg: '#0b1e33', body: '#cfe8ff', leg: '#4aa3ff', joint: '#e8f4ff' },
    { name: 'terminal',  bg: '#081208', body: '#a9f0a9', leg: '#2ecc40', joint: '#eaffea' },
    { name: 'amber',     bg: '#150d04', body: '#ffd9a0', leg: '#ff9f1a', joint: '#fff2d9' },
    { name: 'paper',     bg: '#f2efe6', body: '#22201c', leg: '#d43f3a', joint: '#22201c' },
    { name: 'plotter',   bg: '#101014', body: '#e8e8ec', leg: '#8a7ff0', joint: '#b7aef8' }
  ];

  var NAMES = [
    'Scuttle', 'Skitter', 'Tapcode', 'Href', 'Filament', 'Mycelium',
    'Tapping', 'Nodecrawler', 'Linkweaver', 'Scrapeling', 'Robolopus',
    'Whir', 'Crawl', 'Spiderlink', 'Pagewalker', 'Botnet'
  ];

  function fanSpread(count) {
    // radians, relative to heading, front -> back
    var fans = [];
    for (var i = 0; i < count; i++) fans.push(-1.1 + i * (1.8 / Math.max(1, count - 1)));
    return fans;
  }

  // ------------------------------------------------------------- generation

  // Procedural creature traits from a seed (number or string).
  function generate(seed) {
    seed = typeof seed === 'number' ? seed >>> 0 : seedFrom(seed);
    var rng = mulberry32(seed);
    var t = { seed: seed, mode: 'procedural' };

    var roll = rng();
    var kind = roll < 0.42 ? 'arachnid' : roll < 0.85 ? 'myriapod' : 'anomaly';
    t.kind = kind;
    t.palette = pick(rng, PALETTES);

    t.speed   = range(rng, 45, 170);      // px/s wander speed
    t.gaitHz  = range(rng, 1.6, 5.0);     // step cycles per second
    t.stride  = range(rng, 10, 32);       // px of foot travel per cycle
    t.lift    = range(rng, 4, 14);        // foot lift during swing
    t.jitter  = range(rng, 0, 0.35);      // chaotic twitchiness
    t.bold    = range(rng, 1.2, 3.2);     // line weight
    t.phaseOff = rng();                   // gait phase offset
    t.coupleNeighbors = range(rng, 0.2, 0.8); // Tegotae-flavoured coupling
    t.coupleSides = range(rng, 0.2, 0.8);

    if (kind === 'myriapod') {
      t.segCount = Math.round(range(rng, 9, 26));
      t.segLen   = range(rng, 7, 15);
      t.segWidth = range(rng, 4, 9);
      t.undul    = range(rng, 0.06, 0.22); // body wave amplitude (rad)
      t.legReach = range(rng, 13, 28);
      t.squareSegments = rng() < 0.25;
      t.eyeCount = Math.round(range(rng, 2, 6));
    } else {
      var perSide = kind === 'anomaly' && rng() < 0.5 ? 6 : 4;
      t.hipR     = range(rng, 9, 17);
      t.reach   = range(rng, 30, 62) * (t.hipR / 13);
      t.bodyR   = t.hipR * range(rng, 0.9, 1.3);
      t.abdomenR = t.hipR * range(rng, 1.1, 1.9);
      t.eyeCount = Math.round(range(rng, 2, 8));
      t.fans = fanSpread(perSide);
      t.squareBody = kind === 'anomaly';   // points + squares, per the brief
    }

    t.name = pick(rng, NAMES) + '-\u2116' + String(seed % 9973).padStart(4, '0');
    return t;
  }

  // Recorded specimen: his parameter set, driven by this engine's CPG.
  function fromSnapshot(snap) {
    var s = (snap && snap.settings) || {};
    var mode = snap && snap.mode ? snap.mode : 'spider';
    var t = {
      seed: (s.seed >>> 0) || 0,
      name: (snap && snap.name) || 'Unnamed Crawler',
      mode: mode,
      kind: mode === 'centipede' ? 'myriapod' : mode === 'spider' ? 'arachnid' : 'anomaly',
      palette: {
        name: 'recorded',
        bg: '#050505',
        body: s.body_color || '#fff7dd',
        leg: s.leg_color || '#a22eff',
        joint: s.joint_color || '#10ffaf'
      },
      speed: (s.speed || 2) * 25,
      gaitHz: Math.max(0.5, (s.target_swing_rate || 3) * 0.5),
      stride: 18,
      lift: 8,
      jitter: (s.target_reset || 0) * 0.5,
      bold: s.line_width || 2,
      phaseOff: (((s.seed >>> 0) % 997) / 997),
      coupleNeighbors: s.target_couple_neighbors != null ? s.target_couple_neighbors : 0.5,
      coupleSides: s.target_couple_sides != null ? s.target_couple_sides : 0.5,
      snapshot: true
    };

    if (t.kind === 'myriapod') {
      // original counts segments per side; one leg pair per drawn segment
      t.segCount = clamp(Math.round((s.segments || 8) * 2), 6, 30);
      t.segLen = 9;
      t.segWidth = clamp((s.body_width || 0.35) * 22, 4, 14);
      t.undul = 0.1 * (1 + t.coupleNeighbors);
      t.legReach = clamp((s.leg_scale || 0.6) * 34, 12, 40);
      t.squareSegments = false;
      t.eyeCount = 2;
    } else {
      var perSide = clamp(Math.round(s.legs_per_side || 4), 2, 7);
      t.hipR = clamp((s.body_width || 0.35) * 22, 6, 16);
      t.reach = clamp((s.leg_scale || 0.6) * 60, 26, 90) * (t.hipR / 10);
      t.bodyR = t.hipR * 1.1;
      t.abdomenR = t.hipR * 1.5;
      t.fans = fanSpread(perSide);
      t.eyeCount = clamp(Math.round((s.eye_radius || 0.25) * 20), 2, 8);
      t.squareBody = t.kind === 'anomaly';
    }
    return t;
  }

  // ------------------------------------------------------------ step cycle

  // One leg's step cycle. Returns {along, lift} in px.
  // Stance plants the foot; swing moves it forward with lift.
  function stepCycle(t, c) {
    var duty = 0.62;
    if (c < duty) return { along: -0.5 * t.stride, lift: 0 };
    var u = (c - duty) / (1 - duty);
    return {
      along: (-0.5 + smooth(u)) * t.stride,
      lift: Math.sin(u * Math.PI) * t.lift
    };
  }

  // 2-link IK: knee between hip and foot, links of length l1/l2.
  function ikKnee(hx, hy, fx, fy, l1, l2, bend) {
    var dx = fx - hx, dy = fy - hy;
    var d = Math.hypot(dx, dy);
    var maxD = l1 + l2 - 1e-3;
    var minD = Math.abs(l1 - l2) + 1e-3;
    if (d > maxD) {
      fx = hx + dx * (maxD / d); fy = hy + dy * (maxD / d);
      dx = fx - hx; dy = fy - hy; d = maxD;
    }
    if (d < minD) d = minD;
    var a = (d * d + l1 * l1 - l2 * l2) / (2 * d);
    var h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    var ux = dx / (d || 1), uy = dy / (d || 1);
    return {
      x: hx + ux * a - uy * h * bend,
      y: hy + uy * a + ux * h * bend
    };
  }

  // ---------------------------------------------------------------- scenes

  // Neutral drawing primitives. Renderers (canvas, svg) only paint them.
  function scene(t, st, time) {
    var p = t.palette;
    var s = {
      bg: p.bg,
      legColor: hexToRgba(p.leg, legAlpha(t)),
      bodyColor: hexToRgba(p.body, bodyAlpha(t)),
      jointColor: hexToRgba(p.joint, 0.95),
      footColor: hexToRgba(p.body, 0.8),
      eyeColor: hexToRgba(p.joint, 0.95),
      gridColor: hexToRgba(p.leg, 0.35),
      strokes: [], fills: [], dots: [], joints: []
    };
    if (t.kind === 'myriapod') myriapodScene(t, st, time, s);
    else arachnidScene(t, st, time, s);
    return s;
  }

  function legAlpha(t) { return t.snapshot ? 0.55 : 0.9; }
  function bodyAlpha(t) { return t.snapshot ? 0.75 : 0.9; }

  function drawLegSet(t, s, hips, feet, linkLen, bendSign) {
    for (var i = 0; i < hips.length; i++) {
      var hip = hips[i], foot = feet[i];
      var knee = ikKnee(hip.x, hip.y, foot.x, foot.y, linkLen, linkLen, bendSign(foot.side));
      s.strokes.push({ x1: hip.x, y1: hip.y, x2: knee.x, y2: knee.y, w: t.bold });
      s.strokes.push({ x1: knee.x, y1: knee.y, x2: foot.x, y2: foot.y, w: t.bold });
      s.joints.push({ x: knee.x, y: knee.y, r: Math.max(1.5, t.bold) });
      var r = 1.5 + foot.lift * 0.25;
      s.dots.push({ x: foot.x, y: foot.y, r: r, fill: foot.lift > 0.5 ? s.jointColor : s.footColor });
    }
  }

  function arachnidScene(t, st, time, s) {
    var h = st.heading, x = st.x, y = st.y;
    var legsPerSide = t.fans.length;
    var hips = [], feet = [];

    for (var i = 0; i < legsPerSide; i++) {
      for (var si = 0; si < 2; si++) {
        var side = si === 0 ? -1 : 1;
        var fan = t.fans[i] * side;
        var hipA = h + fan * 0.8;
        var hip = { x: x + Math.cos(hipA) * t.hipR, y: y + Math.sin(hipA) * t.hipR };
        // neighbor coupling: legs a step further back phase a little later
        var coupling = i * 0.18 * t.coupleNeighbors + si * 0.5 * t.coupleSides;
        var c = frac(time * t.gaitHz + coupling + t.phaseOff);
        var step = stepCycle(t, c);
        var twitch = 1 + t.jitter * Math.sin(time * 3 + i * 2.1 + si);
        var reach = t.reach * twitch;
        var footA = h + fan;
        var foot = {
          x: hip.x + Math.cos(footA) * reach + Math.cos(h) * step.along,
          y: hip.y + Math.sin(footA) * reach + Math.sin(h) * step.along,
          lift: step.lift,
          side: side
        };
        hips.push(hip);
        feet.push(foot);
      }
    }
    drawLegSet(t, s, hips, feet, t.reach * 0.62, function (side) { return side; });

    var abx = x - Math.cos(h) * (t.hipR + t.abdomenR * 0.6);
    var aby = y - Math.sin(h) * (t.hipR + t.abdomenR * 0.6);
    s.fills.push({ kind: 'circle', x: abx, y: aby, r: t.abdomenR, fill: s.bodyColor });
    if (t.squareBody) {
      s.fills.push({ kind: 'rect', x: x, y: y, w: t.bodyR * 1.8, h: t.bodyR * 1.8, rot: h, fill: s.bodyColor });
    } else {
      s.fills.push({ kind: 'circle', x: x, y: y, r: t.bodyR, fill: s.bodyColor });
    }
    for (var e = 0; e < t.eyeCount; e++) {
      var spread = (e - (t.eyeCount - 1) / 2) * 0.35;
      var a = h + spread;
      s.dots.push({
        x: x + Math.cos(a) * (t.bodyR * 0.65),
        y: y + Math.sin(a) * (t.bodyR * 0.65),
        r: 1.4 + (e % 2),
        fill: s.eyeColor
      });
    }
  }

  function myriapodScene(t, st, time, s) {
    var px = st.x, py = st.y, theta = st.heading;
    var segs = [];
    for (var i = 0; i < t.segCount; i++) {
      segs.push({ x: px, y: py, theta: theta });
      theta += Math.sin(time * t.gaitHz * 0.8 + i * 0.55) * t.undul;
      px -= Math.cos(theta) * t.segLen;
      py -= Math.sin(theta) * t.segLen;
    }

    var hips = [], feet = [];
    for (var j = 0; j < segs.length; j++) {
      var seg = segs[j];
      for (var si = 0; si < 2; si++) {
        var side = si === 0 ? -1 : 1;
        var nA = seg.theta + side * Math.PI / 2;
        var hip = {
          x: seg.x + Math.cos(nA) * t.segWidth * 0.7,
          y: seg.y + Math.sin(nA) * t.segWidth * 0.7
        };
        var coupling = j * 0.35 * t.coupleNeighbors + si * 0.5 * t.coupleSides;
        var c = frac(time * t.gaitHz + coupling + t.phaseOff);
        var step = stepCycle({ stride: t.stride * 0.6, lift: t.lift * 0.7 }, c);
        var twitch = 1 + t.jitter * Math.sin(time * 4 + j * 1.7);
        var reach = t.legReach * twitch;
        var foot = {
          x: hip.x + Math.cos(nA) * reach + Math.cos(seg.theta) * step.along,
          y: hip.y + Math.sin(nA) * reach + Math.sin(seg.theta) * step.along,
          lift: step.lift,
          side: side
        };
        hips.push(hip);
        feet.push(foot);
      }
    }
    drawLegSet(t, s, hips, feet, t.legReach * 0.62, function (side) { return side; });

    // tail -> head so the head sits on top
    for (var k = segs.length - 1; k >= 0; k--) {
      var q = segs[k];
      var isHead = k === 0;
      var r = t.segWidth * (isHead ? 1.3 : 1);
      if (t.squareSegments && !isHead && k % 2 === 0) {
        s.fills.push({ kind: 'rect', x: q.x, y: q.y, w: r * 1.7, h: r * 1.7, rot: q.theta, fill: k % 4 === 0 ? s.jointColor : s.bodyColor });
      } else {
        s.fills.push({ kind: 'circle', x: q.x, y: q.y, r: r, fill: isHead ? s.bodyColor : s.bodyColor });
      }
    }
    for (var e = 0; e < t.eyeCount; e++) {
      var spread = (e - (t.eyeCount - 1) / 2) * 0.4;
      var a = segs[0].theta + spread;
      s.dots.push({
        x: segs[0].x + Math.cos(a) * (t.segWidth * 0.8),
        y: segs[0].y + Math.sin(a) * (t.segWidth * 0.8),
        r: 1.2,
        fill: s.eyeColor
      });
    }
  }

  // -------------------------------------------------------------- steering

  // Advance a live state {x, y, heading} by dt seconds.
  function advance(t, st, dt, time, target, bounds) {
    var wander =
      Math.sin(time * 0.7 + (t.seed % 7)) * 0.6 +
      Math.sin(time * 1.9 + (t.seed % 13)) * 0.9 +
      Math.sin(time * 4.3 + (t.seed % 29)) * t.jitter * 2;
    st.heading += wander * dt * (0.4 + t.jitter);

    if (target) {
      var dx = target.x - st.x, dy = target.y - st.y;
      var want = Math.atan2(dy, dx);
      var diff = want - st.heading;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      st.heading += clamp(diff, -3, 3) * dt * 2.5;
    }

    st.x += Math.cos(st.heading) * t.speed * dt;
    st.y += Math.sin(st.heading) * t.speed * dt;

    if (bounds) {
      var pad = 60;
      if (st.x < pad) { st.x = pad; st.heading = Math.PI - st.heading; }
      if (st.x > bounds.w - pad) { st.x = bounds.w - pad; st.heading = Math.PI - st.heading; }
      if (st.y < pad) { st.y = pad; st.heading = -st.heading; }
      if (st.y > bounds.h - pad) { st.y = bounds.h - pad; st.heading = -st.heading; }
    }
  }

  function initialState(t, w, h) {
    var rng = mulberry32(t.seed ^ 0x5eed);
    return {
      x: range(rng, w * 0.25, w * 0.75),
      y: range(rng, h * 0.25, h * 0.75),
      heading: rng() * Math.PI * 2
    };
  }

  // ------------------------------------------------------------- describe

  function describe(t) {
    var legs = t.kind === 'myriapod' ? t.segCount * 2 : t.fans.length * 2;
    return [
      t.mode === 'procedural' ? t.kind : t.mode,
      legs + ' legs',
      t.gaitHz.toFixed(1) + ' Hz gait',
      t.palette.name
    ].join(' \u00b7 ');
  }

  var api = {
    seedFrom: seedFrom,
    generate: generate,
    fromSnapshot: fromSnapshot,
    scene: scene,
    advance: advance,
    initialState: initialState,
    describe: describe,
    PALETTES: PALETTES
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OpenCrawlers = api;
})(typeof window !== 'undefined' ? window : globalThis);
