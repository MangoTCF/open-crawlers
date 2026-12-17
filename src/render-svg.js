/*
 * OpenCrawlers SVG renderer — a scene as a standalone SVG document.
 * No DOM needed: works in Node too (used by cli.js). MIT licensed.
 */
(function (root) {
  'use strict';

  var E = root.OpenCrawlers || (typeof require !== 'undefined' ? require('./engine.js') : null);

  function n(v) { return Math.round(v * 10) / 10; }

  // Render a static frame. Returns a complete SVG document string.
  function svgFrame(crawler, size, time) {
    size = size || 480;
    time = time == null ? 0.37 : time;
    var state = { x: size / 2, y: size / 2, heading: ((crawler.seed % 628) / 100) };
    var s = E.scene(crawler, state, time);

    var parts = [];
    parts.push(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size +
      '" width="' + size + '" height="' + size + '">'
    );
    parts.push('<rect width="' + size + '" height="' + size + '" fill="' + s.bg + '"/>');

    // dot grid
    var dots = [];
    for (var gx = 28; gx < size; gx += 28)
      for (var gy = 28; gy < size; gy += 28) dots.push(gx + ',' + gy);
    parts.push(
      '<path fill="' + s.gridColor + '" d="' +
      dots.map(function (d) { return 'M' + d + 'h1v1h-1z'; }).join('') + '"/>'
    );

    for (var i = 0; i < s.strokes.length; i++) {
      var st = s.strokes[i];
      parts.push(
        '<path d="M' + n(st.x1) + ' ' + n(st.y1) + 'L' + n(st.x2) + ' ' + n(st.y2) +
        '" stroke="' + s.legColor + '" stroke-width="' + st.w +
        '" stroke-linecap="round" fill="none"/>'
      );
    }
    for (var j = 0; j < s.joints.length; j++) {
      var jt = s.joints[j];
      parts.push('<circle cx="' + n(jt.x) + '" cy="' + n(jt.y) + '" r="' + n(jt.r) + '" fill="' + s.jointColor + '"/>');
    }
    for (var f = 0; f < s.fills.length; f++) {
      var sh = s.fills[f];
      if (sh.kind === 'circle') {
        parts.push('<circle cx="' + n(sh.x) + '" cy="' + n(sh.y) + '" r="' + n(sh.r) + '" fill="' + sh.fill + '"/>');
      } else {
        parts.push(
          '<rect x="' + n(-sh.w / 2) + '" y="' + n(-sh.h / 2) + '" width="' + n(sh.w) +
          '" height="' + n(sh.h) + '" fill="' + sh.fill + '" transform="translate(' +
          n(sh.x) + ' ' + n(sh.y) + ') rotate(' + n(((sh.rot || 0) * 180) / Math.PI) + ')"/>'
        );
      }
    }
    for (var d = 0; d < s.dots.length; d++) {
      var dot = s.dots[d];
      parts.push('<circle cx="' + n(dot.x) + '" cy="' + n(dot.y) + '" r="' + n(dot.r) + '" fill="' + dot.fill + '"/>');
    }

    parts.push('<text x="10" y="' + (size - 10) + '" font-family="monospace" font-size="11" fill="' + s.bodyColor +
      '" opacity="0.7">' + crawler.name + ' \u00b7 seed ' + crawler.seed + '</text>');
    parts.push('</svg>');
    return parts.join('\n');
  }

  var api = { svgFrame: svgFrame };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OpenCrawlersSvg = api;
})(typeof window !== 'undefined' ? window : globalThis);
