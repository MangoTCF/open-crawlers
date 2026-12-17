#!/usr/bin/env node
/*
 * Builds stock-bookmarklet.html — a drag-to-toolbar bookmarklet that boots
 * the AUTHOR'S STOCK RUNTIME on any page with a minimal skeleton, for A/B
 * testing the re-implementation against the original. Each click releases
 * a different recorded specimen from a curated stock list. MIT licensed.
 *
 * Firefox truncates bookmarklet URLs at 65,536 chars, and the runtime +
 * full snapshots are far too big to embed — both ride on GitHub raw in
 * stock/ (fetched at click time, localhost:8787 fallback). The payload is
 * only the skeleton builder + fetch loop, a few KB.
 */
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------- stock curation
// The stock runtime reads the whole snapshot (settings + controls + audio),
// so keep every top-level part. Floats get rounded hard — the engine's own
// clamps and lerps are far coarser than the second decimal.
function round(v) {
  if (typeof v === 'number') return Math.round(v * 100) / 100;
  if (Array.isArray(v)) return v.map(round);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) o[k] = round(v[k]);
    return o;
  }
  return v;
}

const dir = path.join(__dirname, 'data/snapshots');
const byMode = { spider: [], centipede: [], bug: [] };
for (const f of fs.readdirSync(dir).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const mode = byMode[d.mode] ? d.mode : 'spider';
  byMode[mode].push({
    version: d.version,
    mode,
    name: d.name,
    settings: round(d.settings || {}),
    controls: round(d.controls || {}),
    sound: d.sound,
    page: round(d.page || {}),
    audio: round(d.audio || {})
  });
}

const PER = 4; // per mode — an even spread across each collection
const stock = [];
for (const mode of Object.keys(byMode)) {
  const all = byMode[mode];
  for (let i = 0; i < PER; i++) {
    stock.push(all[Math.round((i * (all.length - 1)) / (PER - 1))]);
  }
}

fs.mkdirSync(path.join(__dirname, 'stock'), { recursive: true });
fs.writeFileSync(
  path.join(__dirname, 'stock/stock-critters.json'),
  JSON.stringify(stock)
);

// ---------------------------------------------------------------- payload
const body =
  `var STOCK_URLS = ['https://raw.githubusercontent.com/MangoTCF/open-crawlers/main/stock/stock-critters.json',` +
  ` 'http://localhost:8787/stock/stock-critters.json'];\n` +
  `var RT_URLS = ['https://raw.githubusercontent.com/MangoTCF/open-crawlers/main/stock/stock-runtime.js',` +
  ` 'http://localhost:8787/stock/stock-runtime.js'];\n` +
  `function getStock(base, i, cb) {\n` +
  `  if (i >= base.length) { cb(null); return; }\n` +
  `  fetch(base[i]).then(function (r) {\n` +
  `    if (!r.ok) throw new Error(r.status);\n` +
  `    return r.text();\n` +
  `  }).then(function (t) { cb(t); }).catch(function () { getStock(base, i + 1, cb); });\n` +
  `}\n` +
  `function __ocStockBoot(spec, src) {\n` +
  `  ['generator-viewport', 'spider-cage', 'crawler-data', 'crawler-runtime',` +
  `   'feed', 'generator-grid', 'generator-dim', 'generator-spider',` +
  `   'crawler-canvas', 'oc-stock-chip'].forEach(function (id) {\n` +
  `    var el = document.getElementById(id); if (el) el.remove();\n` +
  `  });\n` +
  `  var vp = document.createElement('div');\n` +
  `  vp.id = 'generator-viewport';\n` +
  `  vp.setAttribute('data-initializing', '');\n` +
  `  var mwt = document.createElement('div'); mwt.id = 'mw-content-text';\n` +
  `  var po = document.createElement('div'); po.className = 'mw-parser-output';\n` +
  `  var h = document.createElement('h1'); h.id = 'firstHeading'; h.textContent = spec.name;\n` +
  `  var p1 = document.createElement('p'); p1.textContent = 'Stock-engine specimen, released by OpenCrawlers.';\n` +
  `  po.appendChild(h); po.appendChild(p1);\n` +
  `  mwt.appendChild(po); vp.appendChild(mwt); document.body.appendChild(vp);\n` +
  `  var cage = document.createElement('div'); cage.id = 'spider-cage';\n` +
  `  cage.setAttribute('aria-hidden', 'true'); document.body.appendChild(cage);\n` +
  `  var feed = document.createElement('div'); feed.id = 'feed';\n` +
  `  feed.setAttribute('data-page-species', spec.mode);\n` +
  `  var fi = document.createElement('div'); fi.setAttribute('data-page-species', spec.mode);\n` +
  `  var sec = document.createElement('section');\n` +
  `  var h2 = document.createElement('h2'); h2.textContent = 'Ecology';\n` +
  `  var pp = document.createElement('p'); pp.textContent = 'Feed content.';\n` +
  `  sec.appendChild(h2); sec.appendChild(pp); fi.appendChild(sec); feed.appendChild(fi);\n` +
  `  document.body.appendChild(feed);\n` +
  `  var data = document.createElement('script');\n` +
  `  data.type = 'application/json'; data.id = 'crawler-data';\n` +
  `  data.textContent = JSON.stringify(spec);\n` +
  `  document.body.appendChild(data);\n` +
  `  var chip = document.createElement('div');\n` +
  `  chip.id = 'oc-stock-chip';\n` +
  `  chip.style.cssText = 'position:fixed;bottom:10px;right:10px;z-index:2147483646;' +\n` +
  `    'background:rgba(10,10,14,.85);color:#ffd166;font:12px monospace;' +\n` +
  `    'padding:6px 10px;border-radius:8px;pointer-events:none;';\n` +
  `  chip.textContent = 'stock engine \\u00b7 ' + spec.name;\n` +
  `  document.body.appendChild(chip);\n` +
  `  var rt = document.createElement('script'); rt.id = 'crawler-runtime';\n` +
  `  rt.textContent = src; document.body.appendChild(rt);\n` +
  `  var tries = 0;\n` +
  `  (function enterCanvas() {\n` +
  `    var b = document.getElementById('cage-expand');\n` +
  `    if (!b) {\n` +
  `      var all = document.querySelectorAll('.crawler-canvas-button');\n` +
  `      for (var q = 0; q < all.length; q++) if (all[q].id !== 'canvas-exit') { b = all[q]; break; }\n` +
  `    }\n` +
  `    if (b) { b.click(); return; }\n` +
  `    if (tries++ < 25) setTimeout(enterCanvas, 300);\n` +
  `  })();\n` +
  `}\n` +
  `getStock(STOCK_URLS, 0, function (stockText) {\n` +
  `  if (!stockText) { alert('OpenCrawlers stock engine: could not fetch the specimen list (' + STOCK_URLS[0] + ')'); return; }\n` +
  `  var STOCK = JSON.parse(stockText);\n` +
  `  var spec = STOCK[Math.floor(Math.random() * STOCK.length)];\n` +
  `  getStock(RT_URLS, 0, function (src) {\n` +
  `    if (!src) { alert('OpenCrawlers stock engine: could not fetch the runtime (' + RT_URLS[0] + ')'); return; }\n` +
  `    __ocStockBoot(spec, src);\n` +
  `  });\n` +
  `});`;

const uri = 'javascript:' + encodeURIComponent(
  `(function(){try{${body}\n}catch(err){alert('OpenCrawlers stock engine blew up: ' + err.message);}})(); void 0;`
);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>OpenCrawlers stock-engine bookmarklet</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
         background: #0a0a0e; color: #e8e8ec; font: 15px/1.6 system-ui, sans-serif; }
  .box { max-width: 52ch; padding: 30px; text-align: center; }
  a.drag { display: inline-block; padding: 14px 26px; background: #14141c; color: #ffd166;
           border: 1px solid #26263a; border-radius: 10px; text-decoration: none; font-weight: 700; }
  a.drag:hover { border-color: #ffd166; }
  p { color: #8a8a99; }
  code { color: #e8e8ec; }
</style>
</head>
<body>
<div class="box">
  <h1>Release a stock critter</h1>
  <p><a class="drag" href="${uri}">🏛 Drag me to the toolbar</a></p>
  <p>Boots the author's <em>original</em> runtime on the page and releases a
  recorded specimen (${stock.length} curated: spiders, centipeds, bugs). For
  A/B testing against the re-implementation — each click releases a different
  one, named on the corner chip.</p>
  <p>Runtime and specimens are fetched from GitHub raw at click time
  (localhost:8787 fallback), keeping the bookmarklet well under Firefox's
  64 KB URL cap. Payload: <code>${(uri.length / 1024).toFixed(1)} KB</code>.</p>
</div>
</body>
</html>
`;

fs.writeFileSync(path.join(__dirname, 'stock-bookmarklet.html'), html);
console.log('wrote stock-bookmarklet.html (' + (uri.length / 1024).toFixed(1) + ' KB payload, ' + stock.length + ' specimens, ' + (fs.statSync(path.join(__dirname, 'stock/stock-critters.json')).size / 1024).toFixed(0) + ' KB data file)');