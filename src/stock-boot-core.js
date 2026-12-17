/* Canonical stock-engine boot core, shared by the bookmarklet payload
 * (page world, runtime arrives via fetch) and the XPI content script
 * (isolated world, runtime arrives embedded). Both pass the runtime
 * source as a string; useEval runs it with eval (CSP-proof), otherwise
 * it is appended as an inline <script>. */
'use strict';

function __ocStockBoot(spec, src, useEval) {
  ['generator-viewport', 'spider-cage', 'crawler-data', 'crawler-runtime',
    'feed', 'generator-grid', 'generator-dim', 'generator-spider',
    'crawler-canvas', 'oc-stock-chip'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.remove();
  });
  var vp = document.createElement('div');
  vp.id = 'generator-viewport';
  vp.setAttribute('data-initializing', '');
  var mwt = document.createElement('div'); mwt.id = 'mw-content-text';
  var po = document.createElement('div'); po.className = 'mw-parser-output';
  var h = document.createElement('h1'); h.id = 'firstHeading'; h.textContent = spec.name;
  var p1 = document.createElement('p');
  p1.textContent = 'Stock-engine specimen, released by OpenCrawlers.';
  po.appendChild(h); po.appendChild(p1);
  mwt.appendChild(po); vp.appendChild(mwt); document.body.appendChild(vp);
  var cage = document.createElement('div'); cage.id = 'spider-cage';
  cage.setAttribute('aria-hidden', 'true'); document.body.appendChild(cage);
  var feed = document.createElement('div'); feed.id = 'feed';
  feed.setAttribute('data-page-species', spec.mode);
  var fi = document.createElement('div'); fi.setAttribute('data-page-species', spec.mode);
  var sec = document.createElement('section');
  var h2 = document.createElement('h2'); h2.textContent = 'Ecology';
  var pp = document.createElement('p'); pp.textContent = 'Feed content.';
  sec.appendChild(h2); sec.appendChild(pp); fi.appendChild(sec);
  feed.appendChild(fi); document.body.appendChild(feed);
  var data = document.createElement('script');
  data.type = 'application/json'; data.id = 'crawler-data';
  data.textContent = JSON.stringify(spec);
  document.body.appendChild(data);
  var chip = document.createElement('div');
  chip.id = 'oc-stock-chip';
  chip.style.cssText = 'position:fixed;bottom:10px;right:10px;z-index:2147483646;' +
    'background:rgba(10,10,14,.85);color:#ffd166;font:12px monospace;' +
    'padding:6px 10px;border-radius:8px;pointer-events:none;';
  chip.textContent = 'stock engine \u00b7 ' + spec.name;
  document.body.appendChild(chip);
  if (useEval) {
    (0, eval)(src); // global eval — runs under the caller's world, no page CSP
  } else {
    var rt = document.createElement('script'); rt.id = 'crawler-runtime';
    rt.textContent = src; document.body.appendChild(rt);
  }
  var tries = 0;
  (function enterCanvas() {
    var b = document.getElementById('cage-expand');
    if (!b) {
      var all = document.querySelectorAll('.crawler-canvas-button');
      for (var q = 0; q < all.length; q++) {
        if (all[q].id !== 'canvas-exit') { b = all[q]; break; }
      }
    }
    if (b) { b.click(); return; }
    if (tries++ < 25) setTimeout(enterCanvas, 300);
  })();
}