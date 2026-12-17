/*
 * OpenCrawlers engine — seeded generative crawling creatures.
 * No dependencies, no chain. MIT licensed.
 *
 * Two sources of creatures:
 *   generate(seed)   — procedural, invented here from a seed
 *   fromSnapshot(s) — the original Crawlers parameter set harvested from
 *                     Slava Rybin's artwork pages (daily.xyz / OpenSea),
 *                     re-driven by this engine. Names, colors, anatomy and
 *                     every gait knob come from the original settings; the
 *                     motion core is a 2D re-implementation of the author's
 *                     leg stepper — phase-coupled oscillators with
 *                     neighbour/side coupling, speed-scaled swing rate,
 *                     lookahead foot targets, lift eligibility and learned
 *                     stance lengths (Tegotae-style, cf. Ijspeert 2007 /
 *                     Owaki 2017). Same parameter names, our own code.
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
    // radians, relative to heading, front -> back on ONE side
    // (0.3..2.3 rad ≈ 17°..132°: front-quarter to rear-quarter), mirrored
    // to the other side by the caller — a real spider stance. A fan that
    // crosses the heading axis makes every leg point sideways/up.
    var fans = [];
    for (var i = 0; i < count; i++) fans.push(0.3 + i * (2.0 / Math.max(1, count - 1)));
    return fans;
  }

  // ------------------------------------------------------------ leg CPG
  // Re-implementation of the author's leg stepper: per-leg phase
  // oscillators whose rate scales with body speed, coupled between
  // neighbours (metachronal wave) and across sides, with lookahead foot
  // targets, lift eligibility, learned stance lengths, and swing phases
  // smoothstep-interpolated toward the live target while stance phases
  // hold the planted foot. Rates are normalised to seconds; the original
  // worked in frame units.
  //
  // Default values are the author's own UI defaults (min/max/value rows
  // in his Stepping/CPG control set).

  var CPG_DEFAULTS = {
    restLength: 0.637, restDamping: 0.1, lookahead: 0.251,
    liftLength: 1, liftAngle: 1, targetAngle: 1,
    livePosDamping: 0.2, liveRotDamping: 0.2,
    swingRate: 4, minSwingRate: 1, stanceMultiplier: 0.29,
    stanceRecovery: 0.01, stanceLearning: 0.2,
    coupling: 1, coupleNeighbors: 0.5, coupleSides: 0.5
  };

  function cpgOf(overrides) {
    var c = {};
    for (var k in CPG_DEFAULTS) c[k] = CPG_DEFAULTS[k];
    if (overrides) for (var o in overrides) if (overrides[o] != null && isFinite(overrides[o])) c[o] = overrides[o];
    return c;
  }

  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function wrapPi(v) { return ((v + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; }
  function damp(e, t) { return 1 - Math.pow(1 - e, t); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function copy2(e, t) { e[0] = t[0] || 0; e[1] = t[1] || 0; }

  // his phase_coupling: a wrap-aware error signal; exactly half a cycle
  // off means "trust the sign", otherwise double the offset
  function phaseCoupling(diff, sign) {
    var i = diff - Math.round(diff);
    return Math.abs(i) === 0.5 ? sign : 2 * i;
  }

  function arr(n, v) { var a = new Array(n); for (var i = 0; i < n; i++) a[i] = v || 0; return a; }
  function vecs(n) { var a = new Array(n); for (var i = 0; i < n; i++) a[i] = [0, 0]; return a; }

  function LegGait(n, cfg, initStance) {
    this.n = n; this.cfg = cfg;
    this.rest = vecs(n); this.prevRest = vecs(n);
    this.live = vecs(n); this.target = vecs(n);
    this.prevTarget = vecs(n); this.planted = vecs(n); this.localStart = vecs(n);
    this.latched = vecs(n);
    this.restVel = vecs(n); this.bodyVel = vecs(n); this.moveDir = vecs(n);
    this.restDir = vecs(n); this.prevBody = vecs(n); this.prevDir = vecs(n);
    this.angVel = arr(n);
    this.phase = arr(n, 0.171); this.coupledPhase = arr(n); this.baseRate = arr(n);
    this.beta = arr(n); this.isSwing = arr(n); this.prevSwing = arr(n);
    this.prevStance = arr(n); this.extLift = arr(n); this.swing = arr(n);
    this.swingDone = arr(n); this.lift = arr(n);
    this.timer = arr(n); this.coupling = arr(n);
    this.stanceLength = arr(n, initStance || 20);
    this.speed = 0; this.autoLength = initStance || 20; this.meanLength = initStance || 20;
    this.reachScale = 25;
    this.ready = false;
  }

  // Per-frame target prediction — our 2D re-implementation of the author's
  // predict(): rest points laid along each leg's reach, rest/body velocities
  // damped out of the anchors' motion, rest directions rotated toward travel,
  // then a lookahead live target: the rest offset carried by body velocity
  // and rotated by angular velocity, its angle clamped to the leg's fan
  // (target_angle), scaled to leg length. Lift eligibility: a target too
  // close to the body or off-fan by lift_angle*PI counts as a lifted step.
  // World px, seconds throughout (his code mixed frame and unit spaces).
  LegGait.prototype.predict = function (frame, cfg, dt) {
    var n = this.n, o = 60 * dt;
    if (!this.ready) {
      // first tick: no motion history yet — snap prevRest to the anchors
      for (var w = 0; w < n; w++) {
        copy2(this.prevRest[w], frame.anchors[w]);
        copy2(this.prevDir[w], frame.dirs[w]);
        copy2(this.restDir[w], frame.dirs[w]);
      }
    }
    var l = damp(cfg.restDamping, o);
    var hp = damp(clamp01(cfg.livePosDamping), o);
    var hr = damp(clamp01(cfg.liveRotDamping), o);
    var speedAcc = 0;
    for (var g = 0; g < n; g++) {
      var A = frame.anchors[g];

      // rest point at a fraction of the leg's reach (recomputed first —
      // velocities measure rest-to-rest, the author's own order)
      var len = frame.reach[g], d = frame.dirs[g];
      var rest = this.rest[g];
      rest[0] = A[0] + d[0] * len * cfg.restLength;
      rest[1] = A[1] + d[1] * len * cfg.restLength;

      var p = this.restVel[g], u = this.prevRest[g];
      var bx = rest[0] - u[0], by = rest[1] - u[1];
      p[0] = lerp(p[0], bx / o, l);
      p[1] = lerp(p[1], by / o, l);
      speedAcc += 60 * Math.hypot(p[0], p[1]);

      var v = this.moveDir[g], mag = Math.hypot(bx, by);
      if (mag > 0.01) { v[0] = bx / mag; v[1] = by / mag; }

      var rd = this.restDir[g];
      var E = Math.atan2(rd[1], rd[0]);
      var travel = Math.atan2(by, bx);
      var k = Math.atan2(v[1], v[0]) + 0.2 * wrapPi(Math.atan2(rest[1] - A[1], rest[0] - A[0]) - Math.atan2(v[1], v[0]));
      E = E + wrapPi(k - E) * damp(0.05, o);
      rd[0] = Math.cos(E); rd[1] = Math.sin(E);

      var z = this.bodyVel[g];
      z[0] = lerp(z[0], bx / dt, hp);
      z[1] = lerp(z[1], by / dt, hp);
      var dir = frame.dirs[g], pd = this.prevDir[g];
      var q = wrapPi(Math.atan2(dir[1], dir[0]) - Math.atan2(pd[1], pd[0])) / dt;
      this.angVel[g] = lerp(this.angVel[g], q, hr);

      // lookahead: rotate the rest offset by angVel*lookahead, carry by
      // vel*lookahead — but cap the carry at a fraction of the leg's own
      // length: his carry was a few percent of his frame-unit legs, while
      // our px-space crawl (150 px/s) would otherwise drag every target
      // onto the travel axis and collapse the whole fan into one bundle
      var j = this.angVel[g] * cfg.lookahead;
      var cs = Math.cos(j), sn = Math.sin(j);
      var S = rest[0] - A[0], O = rest[1] - A[1];
      var cx = z[0] * cfg.lookahead, cy = z[1] * cfg.lookahead;
      var cm = Math.hypot(cx, cy), ccap = len * 0.15;
      if (cm > ccap && cm > 1e-8) { cx *= ccap / cm; cy *= ccap / cm; }
      var N = cx + S * cs - O * sn;
      var Nm = cy + S * sn + O * cs;
      var F = Math.hypot(N, Nm);
      var W = F ? Math.min(F, len) / F : 0;
      N *= W; Nm *= W;

      // clamp its angle to +-target_angle*PI around the rest direction,
      // then scale onto the leg vector (base -> tip)
      var U = d[0] * len, L = d[1] * len, H = len || 1;
      var R = cfg.targetAngle * Math.PI;
      var V = E + clamp(wrapPi(Math.atan2(Nm, N) - E), -R, R) - Math.atan2(L, U);
      var J = Math.hypot(N, Nm);
      var G = J / H;
      var X = Math.cos(V), Y = Math.sin(V);
      var live = this.live[g];
      live[0] = A[0] + (U * X - L * Y) * G;
      live[1] = A[1] + (U * Y + L * X) * G;

      // lift eligibility against the previous target — in px, the threshold
      // is a fraction of the leg's own length (the author's literal "1" was
      // a few percent of his frame-unit leg; a flat 1 px never fires here)
      var tg = this.target[g];
      var dx = tg[0] - A[0], dy = tg[1] - A[1];
      var dist = Math.hypot(dx, dy);
      var angOff = Math.abs(wrapPi(Math.atan2(L, U) - Math.atan2(dy, dx)));
      this.extLift[g] =
        ((len - dist) <= (len || 1) * (1 - cfg.liftLength) * 0.25 ||
         angOff >= cfg.liftAngle * Math.PI) ? 1 : 0;

      copy2(u, rest);
      copy2(this.prevBody[g], A);
      copy2(pd, dir);
    }
    this.speed = speedAcc / n;
    this.ready = true;
  };

  // Swing rate in cycles per second. The author's max(60*min, speed*rate/2)
  // lived in frame units over a normalised body; ours calibrates body
  // travel-per-second against leg reach so speeds read the same.
  LegGait.prototype.swingRateHz = function (cfg) {
    var calib = this.reachScale || 25;
    return Math.max(cfg.minSwingRate, (this.speed * cfg.swingRate) / (2 * calib));
  };

  // Phase-coupled oscillators, verbatim structure: swing phases run fast
  // (rate scales with body speed), stance phases creep slowly at a rate
  // set by the learned stance length; neighbour and side coupling pull the
  // phases together; a leg may only leave stance if lift-eligible.
  LegGait.prototype.advanceCpg = function (cfg, dt) {
    var n = this.n, a = n / 2, speed = this.speed;
    var r = this.swingRateHz(cfg);
    var o = ((speed || 1) / (r || 1)) * 0.5 * cfg.stanceMultiplier;
    var l = this.autoLength / (this.autoLength + o || 1);
    var h = 0.5 * speed / (this.autoLength || 1) * cfg.stanceMultiplier;
    for (var e = 0; e < n; e++) {
      var ph = this.phase[e];
      this.beta[e] = l;
      this.coupledPhase[e] = ph >= 0.5
        ? l + (1 - l) * clamp01(2 * ph - 1)
        : l * clamp01(2 * ph);
      this.baseRate[e] = ph >= 0.5 ? r : h;
    }
    var total = 0;
    for (var rr = 0; rr < n; rr++) {
      var cp = this.coupledPhase[rr];
      var loc = rr % a;
      var nCount = (loc > 0 ? 1 : 0) + (loc < a - 1 ? 1 : 0);
      var d = loc % 2 ? -1 : 1;
      var gsum = 0;
      if (loc > 0) gsum += phaseCoupling(this.coupledPhase[rr - 1] - cp + cfg.coupleNeighbors, d);
      if (loc < a - 1) gsum += phaseCoupling(this.coupledPhase[rr + 1] - cp - cfg.coupleNeighbors, d);
      if (nCount) gsum /= nCount;
      var side = rr < a ? 1 : -1;
      var u = phaseCoupling(this.coupledPhase[(rr + a) % n] - cp + side * cfg.coupleSides, side);
      var p = lerp(gsum, u, 0.5);
      var m = 1 + lerp(this.coupling[rr], p, 0.5) * cfg.coupling;
      var f = this.phase[rr];
      var nx = f + m * this.baseRate[rr] * dt;
      var wasStance = f < 0.5;
      var b = nx >= 1 && f >= 0.5 ? 0 : ((nx % 1) + 1) % 1;
      // Tegotae gate: a leg in stance only steps out if it is allowed to lift
      if (wasStance && (this.extLift[rr] || (nx >= 0.5 && f < 0.5))) b = 0.5;
      this.phase[rr] = b;
      this.swing[rr] = clamp01(2 * b - 1);
      this.swingDone[rr] = nx >= 1 ? 1 : 0;
      this.isSwing[rr] = b >= 0.5 ? 1 : 0;
      var w = b < 0.5 ? 1 : 0;
      if (w && !this.prevStance[rr]) this.timer[rr] = 0;
      if (wasStance) this.timer[rr] += speed * dt; // px walked while planted
      var v = this.stanceLength[rr];
      if (this.extLift[rr] && this.prevStance[rr]) {
        v = lerp(v, this.timer[rr], cfg.stanceLearning);
      }
      this.stanceLength[rr] = lerp(v, this.autoLength, damp(cfg.stanceRecovery, 60 * dt));
      total += this.stanceLength[rr];
      this.prevStance[rr] = w;
      this.coupling[rr] = p;
    }
    this.autoLength = this.meanLength;
    this.meanLength = lerp(this.meanLength, total / n, damp(0.02, 60 * dt));
  };

  // Foot placement, the author's animate(): at swing onset the current
  // target is recorded in the rest frame; while swinging, the foot
  // smoothstep-interpolates toward the live target; while planted it holds
  // the planted point (world-locked — feet stick to the ground).
  LegGait.prototype.animate = function () {
    for (var e = 0; e < this.n; e++) {
      var rest = this.rest[e], rd = this.restDir[e], live = this.live[e];
      var ls = this.localStart[e], tg = this.target[e], pl = this.planted[e];
      if (this.isSwing[e] && !this.prevSwing[e]) {
        copy2(this.prevTarget[e], tg);
        var a = tg[0] - rest[0], b = tg[1] - rest[1];
        ls[0] = a * rd[0] + b * rd[1];
        ls[1] = rd[0] * b - rd[1] * a;
      }
      if (!this.isSwing[e] && this.prevSwing[e]) copy2(pl, live);
      var ox = rest[0] + ls[0] * rd[0] - ls[1] * rd[1];
      var oy = rest[1] + ls[0] * rd[1] + ls[1] * rd[0];
      var h = this.swing[e];
      var c = h * h * (3 - 2 * h); // smoothstep
      if (this.isSwing[e]) {
        tg[0] = lerp(ox, live[0], c);
        tg[1] = lerp(oy, live[1], c);
      } else {
        tg[0] = pl[0]; tg[1] = pl[1];
      }
      this.prevSwing[e] = this.isSwing[e];
    }
  };

  // ------------------------------------------------------------- generation

  // Procedural creature traits from a seed (number or string).
  function generate(seed, forceKind) {
    seed = typeof seed === 'number' ? seed >>> 0 : seedFrom(seed);
    var rng = mulberry32(seed);
    var t = { seed: seed, mode: 'procedural' };

    var roll = rng();
    var kind =
      forceKind === 'spider' ? 'arachnid' :
      forceKind === 'centipede' ? 'myriapod' :
      forceKind === 'weirdo' ? 'anomaly' :
      roll < 0.42 ? 'arachnid' : roll < 0.85 ? 'myriapod' : 'anomaly';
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
    t.joints  = kind === 'myriapod' ? 2 : 3;   // leg chain points (2 = straight leg)
    t.legBend = kind === 'myriapod' ? range(rng, 0.4, 0.9) : range(rng, 0.9, 1.6);
    t.steerRate = range(rng, 2.5, 6.0);   // rad/s steering responsiveness
    t.arrive = range(rng, 20, 60);        // px arrival zone
    t.cpg = cpgOf({
      swingRate: range(rng, 2.5, 5.5),
      minSwingRate: range(rng, 0.6, 1.4),
      stanceMultiplier: range(rng, 0.2, 0.5),
      lookahead: range(rng, 0.1, 0.35),
      restLength: range(rng, 0.5, 0.9),
      coupleNeighbors: t.coupleNeighbors,
      coupleSides: t.coupleSides
    });
    t.stepHeight = t.lift;
    t.breatheAmp = range(rng, 0, 0.05);
    t.breatheHz = range(rng, 0.15, 0.4);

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
      t.reach   = t.hipR * range(rng, 2.0, 3.2);   // legs ~2-3x the body radius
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
    // Every gait knob straight from the recorded settings
    t.cpg = cpgOf({
      restLength: s.target_rest_length, restDamping: s.target_rest_damping,
      lookahead: s.target_lookahead, liftLength: s.target_lift_length,
      liftAngle: s.target_lift_angle, targetAngle: s.target_target_angle,
      livePosDamping: s.target_live_position_damping,
      liveRotDamping: s.target_live_rotation_damping,
      swingRate: s.target_swing_rate, minSwingRate: s.target_min_swing_rate,
      stanceMultiplier: s.target_stance_multiplier,
      stanceRecovery: s.target_stance_recovery,
      stanceLearning: s.target_stance_learning,
      coupling: s.target_coupling,
      coupleNeighbors: s.target_couple_neighbors,
      coupleSides: s.target_couple_sides
    });
    t.stepHeight = clamp((s.step_height != null ? s.step_height : 0.15) * 40, 2, 26);
    // body/leg structure + render effects
    t.joints = clamp(Math.round(s.joints || 3), 2, 6);
    var coxa = num(s.coa, 0.4), jgain = num(s.joint_gain, 0.1);
    t.legBend = Math.PI * (0.15 + 0.3 * coxa + 0.25 * jgain);
    t.steerRate = clamp((s.steering || 0.15) * 40, 1, 9);
    t.arrive = (s.arrive_distance != null ? s.arrive_distance : 1) * 30;
    t.breatheAmp = (s.body_grid_breathing_amplitude || 0) * 0.15;
    t.breatheHz = s.body_grid_breathing_frequency || 0.25;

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
      t.reach = t.hipR * (1.2 + (s.leg_scale || 0.6) * 0.9); // leg span scales with body
      t.bodyR = t.hipR * 1.1;
      t.abdomenR = t.hipR * 1.5;
      t.fans = fanSpread(perSide);
      t.eyeCount = clamp(Math.round((s.eye_radius || 0.25) * 20), 2, 8);
      t.squareBody = t.kind === 'anomaly';
    }
    return t;
  }

  // ------------------------------------------------------------ body frame
  // Leg anchors, rest directions and reach lengths for every leg, in
  // side-major order (all of side A front->back, then all of side B) — the
  // layout the CPG's neighbour/side coupling expects (r and r+n/2 are the
  // same segment on opposite sides, r±1 are neighbours along a side).

  function legCount(t) {
    return (t.kind === 'myriapod' ? t.segCount : t.fans.length) * 2;
  }

  function bodyFrame(t, st, time) {
    var perSide = t.kind === 'myriapod' ? t.segCount : t.fans.length;
    var n = perSide * 2;
    var anchors = vecs(n), dirs = vecs(n), reach = arr(n);
    var segs = null;
    if (t.kind === 'myriapod') {
      // segments come from the physical chain — the wave is chain lag
      var chain = ensureChain(t, st);
      segs = [];
      for (var i = 0; i < chain.length; i++) {
        var pv = chain[Math.max(i - 1, 0)];
        var nx = chain[Math.min(i + 1, chain.length - 1)];
        segs.push({
          x: chain[i][0], y: chain[i][1],
          theta: Math.atan2(pv[1] - nx[1], pv[0] - nx[0]) // front axis
        });
      }
    }
    for (var si = 0; si < 2; si++) {
      var side = si === 0 ? -1 : 1;
      for (var k = 0; k < perSide; k++) {
        var r = si * perSide + k;
        var ax, ay, ang;
        if (t.kind === 'myriapod') {
          var seg = segs[k];
          var nA = seg.theta + side * Math.PI / 2;
          ax = seg.x + Math.cos(nA) * t.segWidth * 0.7;
          ay = seg.y + Math.sin(nA) * t.segWidth * 0.7;
          ang = nA;
          reach[r] = t.legReach;
        } else {
          var fan = t.fans[k] * side;
          var hipA = st.heading + fan * 0.8;
          ax = st.x + Math.cos(hipA) * t.hipR;
          ay = st.y + Math.sin(hipA) * t.hipR;
          ang = st.heading + fan;
          reach[r] = t.reach;
        }
        anchors[r][0] = ax; anchors[r][1] = ay;
        dirs[r][0] = Math.cos(ang); dirs[r][1] = Math.sin(ang);
      }
    }
    return { anchors: anchors, dirs: dirs, reach: reach, perSide: perSide, segs: segs };
  }

  function gaitFor(t, st) {
    var initStance = (t.kind === 'myriapod' ? t.legReach : t.reach) * 0.5;
    if (!st._gait || st._gait.n !== legCount(t)) {
      st._gait = new LegGait(legCount(t), t.cpg || CPG_DEFAULTS, initStance);
    }
    return st._gait;
  }

  // One gait tick: predict targets, advance the CPG, latch swing-done feet,
  // place feet (animate), and derive the visual lift from the swing phase —
  // the same ordering the author's frame loop uses.
  function stepGait(t, st, dt, time) {
    // a zero-dt frame (the overlay's synchronous first call) would divide
    // by zero in predict and poison every gait array with NaN for good —
    // skip the tick entirely instead
    if (!(dt > 0)) return;
    var g = gaitFor(t, st);
    var frame = bodyFrame(t, st, time);
    var cfg = t.cpg || CPG_DEFAULTS;
    var sum = 0;
    for (var q = 0; q < frame.reach.length; q++) sum += frame.reach[q];
    g.reachScale = Math.max(20, sum / frame.reach.length);
    var style = st._style;
    var nPts = Math.max(2, t.joints || 3);
    if (!style || style.n !== g.n || style.len !== nPts) {
      style = st._style = new StyleAnimation(g.n, nPts);
    }
    g.predict(frame, cfg, dt);
    g.advanceCpg(cfg, dt);
    for (var i = 0; i < g.n; i++) {
      if (!g.isSwing[i] && !g.swingDone[i]) copy2(g.planted[i], g.latched[i]);
    }
    g.animate();
    style.step(dt);
    for (var j = 0; j < g.n; j++) {
      var h = g.swing[j];
      g.lift[j] = t.stepHeight * Math.sin(Math.PI * h * h * (3 - 2 * h));
      if (g.swingDone[j]) {
        copy2(g.latched[j], g.target[j]);
        if (style) style.trigger(j, true); // landed step flashes from the foot
      }
      // leg-length constraint: a foot can never sit beyond the leg's reach —
      // and a foot that had to be pulled back is overextended: step it
      var A = frame.anchors[j], tg = g.target[j];
      var dx = tg[0] - A[0], dy = tg[1] - A[1];
      var d = Math.hypot(dx, dy);
      var lim = frame.reach[j] * 0.95;
      if (d > lim) {
        tg[0] = A[0] + dx * (lim / d);
        tg[1] = A[1] + dy * (lim / d);
        g.extLift[j] = 1;
      }
    }
  }

  // Leg chain solver — port of the author's FABRIK-style solver (his
  // points are 3D; ours 2D): seed the leg's rest pose rotated into the
  // hip→foot frame, then backward + forward passes enforcing per-joint
  // segment lengths. A single pass, like his frame loop — out-of-reach
  // targets simply leave the leg bent.

  function legRestPose(nPts, segLen, bend) {
    var pts = [[0, 0]];
    var a = -bend / 2;
    var step = nPts > 1 ? bend / (nPts - 1) : 0;
    for (var i = 1; i < nPts; i++) {
      a += step;
      pts.push([pts[i - 1][0] + Math.cos(a) * segLen,
                pts[i - 1][1] + Math.sin(a) * segLen]);
    }
    return pts;
  }

  function solveLegChain(hip, foot, nPts, segLen, bend) {
    var ang = Math.atan2(foot.y - hip.y, foot.x - hip.x);
    var c = Math.cos(ang), sn = Math.sin(ang);
    var rest = legRestPose(nPts, segLen, bend);
    var chain = [[hip.x, hip.y]];
    for (var e = 1; e < nPts; e++) {
      var rx = rest[e][0], ry = rest[e][1];
      chain.push([hip.x + rx * c - ry * sn, hip.y + rx * sn + ry * c]);
    }
    // backward pass: pin the foot, pull every joint toward its neighbour
    chain[nPts - 1] = [foot.x, foot.y];
    for (var b = nPts - 1; b >= 1; b--) {
      var dx = chain[b - 1][0] - chain[b][0], dy = chain[b - 1][1] - chain[b][1];
      var d = Math.max(1e-8, Math.hypot(dx, dy));
      chain[b - 1] = [chain[b][0] + (dx / d) * segLen, chain[b][1] + (dy / d) * segLen];
    }
    // forward pass: pin the hip, re-place every joint at segment length
    chain[0] = [hip.x, hip.y];
    for (var f = 0; f < nPts - 1; f++) {
      var ex = chain[f + 1][0] - chain[f][0], ey = chain[f + 1][1] - chain[f][1];
      var ed = Math.max(1e-8, Math.hypot(ex, ey));
      chain[f + 1] = [chain[f][0] + (ex / ed) * segLen, chain[f][1] + (ey / ed) * segLen];
    }
    return chain;
  }

  // Style animation — port of the author's leg flash: each landed step
  // injects a flash at the foot end; every frame the waves shift one joint
  // along the leg and the output decays as max(v, 0.33·v + 0.67·prev) —
  // a glow travelling from foot to hip (and back) with every step.
  function StyleAnimation(nLegs, nPts) {
    this.n = nLegs; this.len = nPts;
    this.in = []; this.out = []; this.res = [];
    for (var i = 0; i < nLegs; i++) {
      this.in.push(arr(nPts)); this.out.push(arr(nPts)); this.res.push(arr(nPts));
    }
    this.pending = arr(nLegs); this.outPending = arr(nLegs);
    this.time = 0; this.frame = 0;
  }

  StyleAnimation.prototype.trigger = function (leg, footEnd) {
    var a = footEnd ? this.outPending : this.pending;
    if (1 > a[leg]) a[leg] = 1;
  };

  StyleAnimation.prototype.step = function (dt) {
    // shift the waves at ~10 Hz, not per frame — per-frame shifting decays
    // the flash to nothing inside a tenth of a second (invisible at 60 fps)
    this.time += dt * 10;
    while (this.time >= 1 - 1e-9) {
      this.time = Math.max(0, this.time - 1);
      var toggle = (++this.frame) % 2 === 0;
      for (var i = 0; i < this.n; i++) {
        var a = this.in[i], o = this.out[i], r = this.res[i];
        if (toggle) { a.copyWithin(1, 0); a[0] = 0; o.copyWithin(1, 0); o[0] = 0; }
        a[0] += this.pending[i];
        o[0] += this.outPending[i];
        this.pending[i] = 0; this.outPending[i] = 0;
        for (var e = 0; e < this.len; e++) {
          var v = Math.max(a[this.len - 1 - e], o[e]);
          // shorter tail than the author's 0.67 persistence — with a step
          // landing every second per leg, the old tail kept every leg lit
          r[e] = Math.max(v, 0.3 * v + 0.55 * r[e]);
        }
      }
    }
  };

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
      glowColor: hexToRgba(p.joint, 0.9),
      strokes: [], fills: [], dots: [], joints: []
    };
    if (t.kind === 'myriapod') myriapodScene(t, st, time, s);
    else arachnidScene(t, st, time, s);
    return s;
  }

  function legAlpha(t) { return t.snapshot ? 0.55 : 0.9; }
  function bodyAlpha(t) { return t.snapshot ? 0.75 : 0.9; }

  function drawLegSet(t, s, hips, feet, st) {
    var nPts = Math.max(2, t.joints || 3);
    var style = st && st._style;
    for (var i = 0; i < hips.length; i++) {
      var hip = hips[i], foot = feet[i];
      var reachLen = foot.reach || t.reach || t.legReach || 30;
      var total = reachLen * 1.02;
      var segLen = total / (nPts - 1);
      // clamp the solve target into the chain's reach band — otherwise a
      // near foot folds the chain back on itself (strokes pointing
      // nowhere). The dot stays on the true foot.
      var dx = foot.x - hip.x, dy = foot.y - hip.y;
      var d = Math.max(1e-6, Math.hypot(dx, dy));
      var cd = clamp(d, total * 0.2, total * 0.98);
      var tgt = { x: hip.x + (dx / d) * cd, y: hip.y + (dy / d) * cd };
      var chain = solveLegChain(hip, tgt, nPts, segLen, t.legBend * (foot.side || 1));
      var res = style ? style.res[i] : null;
      for (var k = 0; k < nPts - 1; k++) {
        s.strokes.push({
          x1: chain[k][0], y1: chain[k][1],
          x2: chain[k + 1][0], y2: chain[k + 1][1],
          w: t.bold, glow: res ? res[k] : 0
        });
      }
      for (var j = 1; j < nPts - 1; j++) {
        var glow = res ? res[j] : 0;
        s.joints.push({
          x: chain[j][0], y: chain[j][1],
          r: Math.max(1.5, t.bold) * (1 + glow), glow: glow
        });
      }
      var r = 1.5 + foot.lift * 0.25;
      s.dots.push({ x: foot.x, y: foot.y, r: r, fill: foot.lift > 0.5 ? s.jointColor : s.footColor });
    }
  }

  function gaitFeet(t, st, frame) {
    var g = st._gait;
    var feet = [];
    for (var r = 0; r < frame.anchors.length; r++) {
      var side = r < frame.perSide ? -1 : 1;
      var hip = { x: frame.anchors[r][0], y: frame.anchors[r][1] };
      if (g && g.ready) {
        feet.push({ x: g.target[r][0], y: g.target[r][1], lift: g.lift[r], side: side, reach: frame.reach[r] });
      } else {
        // idle pose before the first gait tick
        var reach = frame.reach[r];
        feet.push({
          x: hip.x + frame.dirs[r][0] * reach,
          y: hip.y + frame.dirs[r][1] * reach,
          lift: 0, side: side, reach: reach
        });
      }
    }
    return feet;
  }

  function arachnidScene(t, st, time, s) {
    var frame = bodyFrame(t, st, time);
    var feet = gaitFeet(t, st, frame);
    var hips = [];
    for (var r = 0; r < frame.anchors.length; r++) {
      hips.push({ x: frame.anchors[r][0], y: frame.anchors[r][1] });
    }
    drawLegSet(t, s, hips, feet, st);

    var chain = ensureChain(t, st);
    var head = chain[0], tail = chain[chain.length - 1];
    var pulse = 1 + (t.breatheAmp || 0) * Math.sin(time * t.breatheHz * 2 * Math.PI);
    s.fills.push({ kind: 'circle', x: tail[0], y: tail[1], r: t.abdomenR * pulse, fill: s.bodyColor });
    if (t.squareBody) {
      s.fills.push({ kind: 'rect', x: head[0], y: head[1], w: t.bodyR * 1.8, h: t.bodyR * 1.8, rot: st.heading, fill: s.bodyColor });
    } else {
      s.fills.push({ kind: 'circle', x: head[0], y: head[1], r: t.bodyR * pulse, fill: s.bodyColor });
    }
    for (var e = 0; e < t.eyeCount; e++) {
      var spread = (e - (t.eyeCount - 1) / 2) * 0.35;
      var a = st.heading + spread;
      s.dots.push({
        x: head[0] + Math.cos(a) * (t.bodyR * 0.65),
        y: head[1] + Math.sin(a) * (t.bodyR * 0.65),
        r: 1.4 + (e % 2),
        fill: s.eyeColor
      });
    }
  }

  function myriapodScene(t, st, time, s) {
    var frame = bodyFrame(t, st, time);
    var segs = frame.segs;
    var hips = [], feet = gaitFeet(t, st, frame);
    for (var r = 0; r < frame.anchors.length; r++) {
      hips.push({ x: frame.anchors[r][0], y: frame.anchors[r][1] });
    }
    drawLegSet(t, s, hips, feet, st);

    // tail -> head so the head sits on top
    var pulse = 1 + (t.breatheAmp || 0) * Math.sin(time * t.breatheHz * 2 * Math.PI);
    for (var k = segs.length - 1; k >= 0; k--) {
      var q = segs[k];
      var isHead = k === 0;
      var r = t.segWidth * (isHead ? 1.3 : 1) * (isHead ? 1 : pulse);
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

  // ------------------------------------------------------- body physics
  // Port of the author's body driver. His speed law: normalised velocity
  // from (distance − arrival zone) × acceleration, eased near the target,
  // capped so the body never overshoots; steering with an exponential ease
  // limited by rotation_speed_limit; then a two-pass chain follow —
  // backward from the old tail, forward from the new head — enforcing
  // segment lengths. The wave in the body is chain lag behind the steering,
  // not a procedural sine.

  function ensureChain(t, st) {
    if (st._chain) return st._chain;
    var count = t.kind === 'myriapod' ? t.segCount : 2;
    var segLen = t.kind === 'myriapod' ? t.segLen : t.hipR + t.abdomenR * 0.6;
    var chain = [];
    for (var i = 0; i < count; i++) {
      chain.push([st.x - Math.cos(st.heading) * segLen * i,
                  st.y - Math.sin(st.heading) * segLen * i]);
    }
    st._chain = chain;
    st._segLen = segLen;
    return chain;
  }

  function followChain(chain, segLen, head) {
    var n = chain.length;
    if (n < 2) { chain[0][0] = head[0]; chain[0][1] = head[1]; return; }
    var old = [];
    for (var c = 0; c < n; c++) old.push([chain[c][0], chain[c][1]]);
    // backward pass: keep the old tail, pull every joint toward its neighbour
    chain[n - 1] = old[n - 1];
    for (var e = n - 1; e >= 1; e--) {
      var dx = chain[e - 1][0] - chain[e][0], dy = chain[e - 1][1] - chain[e][1];
      var d = Math.max(1e-8, Math.hypot(dx, dy));
      chain[e - 1] = [chain[e][0] + (dx / d) * segLen, chain[e][1] + (dy / d) * segLen];
    }
    // forward pass: pin the new head, re-place every joint at segment length
    chain[0] = [head[0], head[1]];
    for (var f = 0; f < n - 1; f++) {
      var ex = chain[f + 1][0] - chain[f][0], ey = chain[f + 1][1] - chain[f][1];
      var ed = Math.max(1e-8, Math.hypot(ex, ey));
      chain[f + 1] = [chain[f][0] + (ex / ed) * segLen, chain[f][1] + (ey / ed) * segLen];
    }
  }

  // -------------------------------------------------------------- steering

  // Advance a live state {x, y, heading} by dt seconds.
  function advance(t, st, dt, time, target, bounds) {
    var chain = ensureChain(t, st);
    var segLen = st._segLen;

    var wander =
      Math.sin(time * 0.7 + (t.seed % 7)) * 0.6 +
      Math.sin(time * 1.9 + (t.seed % 13)) * 0.9 +
      Math.sin(time * 4.3 + (t.seed % 29)) * t.jitter * 2;
    st.heading += wander * dt * (0.4 + t.jitter);
    if (t.kind === 'myriapod') {
      // gentle serpentine steering so the body ripple reads
      st.heading += Math.sin(time * t.gaitHz * 1.6) * t.undul * 2 * dt;
    }

    var head;
    if (target) {
      var dx = target.x - chain[0][0], dy = target.y - chain[0][1];
      var dist = Math.hypot(dx, dy);
      // his law: (distance − arrival) × acceleration, eased, capped
      var v = clamp((dist - t.arrive) * 0.02, 0, 1);
      var M = Math.min(v * t.speed, dist / Math.max(dt, 1e-6));
      var want = Math.atan2(dy, dx);
      var diff = wrapPi(want - st.heading);
      var turn = diff * (1 - Math.exp(-t.steerRate * dt));
      var cap = 6.5 * dt; // rotation speed limit, rad/s
      st.heading += clamp(turn, -cap, cap);
      head = [chain[0][0] + Math.cos(st.heading) * M * dt,
              chain[0][1] + Math.sin(st.heading) * M * dt];
    } else {
      // cruise: wander heading at a steady pace
      head = [chain[0][0] + Math.cos(st.heading) * t.speed * 0.55 * dt,
              chain[0][1] + Math.sin(st.heading) * t.speed * 0.55 * dt];
    }
    followChain(chain, segLen, head);

    if (bounds) {
      var pad = 70;
      var h0 = chain[0];
      var nearEdge =
        h0[0] < pad || h0[0] > bounds.w - pad ||
        h0[1] < pad || h0[1] > bounds.h - pad;
      if (nearEdge) {
        // steer back toward the middle instead of bouncing off the wall
        var toCenter = Math.atan2(bounds.h / 2 - h0[1], bounds.w / 2 - h0[0]);
        st.heading += wrapPi(toCenter - st.heading) * Math.min(1, 4 * dt);
      }
      h0[0] = clamp(h0[0], 20, bounds.w - 20);
      h0[1] = clamp(h0[1], 20, bounds.h - 20);
    }

    st.x = chain[0][0];
    st.y = chain[0][1];

    // leg gait tick (predict -> CPG -> place feet)
    stepGait(t, st, dt, time);
  }

  function initialState(t, w, h) {
    var rng = mulberry32(t.seed ^ 0x5eed);
    var st = {
      x: range(rng, w * 0.25, w * 0.75),
      y: range(rng, h * 0.25, h * 0.75),
      heading: rng() * Math.PI * 2
    };
    ensureChain(t, st);
    return st;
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
