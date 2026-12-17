#!/usr/bin/env node
/*
 * Builds both stock-engine transports:
 *   stock-bookmarklet.html — tiny payload that signals the extension
 *     (CustomEvent) and falls back to fetching runtime + specimens from
 *     GitHub raw when no content script answers (works on CSP-lenient pages).
 *   firefox/stock.js       — the XPI side: boot core + embedded runtime +
 *     specimens; the content script evals the runtime, which survives any
 *     page CSP (strict `connect-src 'self'` sites like HN block fetch).
 * MIT licensed.
 */
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const core = fs.readFileSync(path.join(__dirname, 'src/stock-boot-core.js'), 'utf8');
const runtime = fs.readFileSync(path.join(__dirname, 'stock/stock-runtime.js'), 'utf8');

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
const stockJson = JSON.stringify(stock);
fs.writeFileSync(path.join(__dirname, 'stock/stock-critters.json'), stockJson);

// ------------------------------------------------------- XPI: firefox/stock.js
fs.writeFileSync(
  path.join(__dirname, 'firefox/stock.js'),
  core +
  '\nvar STOCK = ' + stockJson + ';\n' +
  'var RT_SRC = ' + JSON.stringify(runtime) + ';\n' +
  'window.__ocStockLaunch = function () {\n' +
  '  var spec = STOCK[Math.floor(Math.random() * STOCK.length)];\n' +
  '  __ocStockBoot(spec, RT_SRC, true);\n' +
  '};\n'
);

// --------------------------------------------- bookmarklet: stock-bookmarklet.html
const body =
  core + '\n' +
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
  `function fetchBoot() {\n` +
  `  getStock(STOCK_URLS, 0, function (stockText) {\n` +
  `    if (!stockText) { alert('OpenCrawlers stock engine: could not fetch the specimen list (' + STOCK_URLS[0] + ')'); return; }\n` +
  `    var STOCK = JSON.parse(stockText);\n` +
  `    var spec = STOCK[Math.floor(Math.random() * STOCK.length)];\n` +
  `    getStock(RT_URLS, 0, function (src) {\n` +
  `      if (!src) { alert('OpenCrawlers stock engine: could not fetch the runtime (' + RT_URLS[0] + ')'); return; }\n` +
  `      __ocStockBoot(spec, src, false);\n` +
  `    });\n` +
  `  });\n` +
  `}\n` +
  // prefer the extension (works under strict CSP); fall back to fetch
  // when no content script answers within a moment
  `window.dispatchEvent(new CustomEvent('oc-stock'));\n` +
  `setTimeout(function () {\n` +
  `  if (!document.getElementById('oc-stock-chip')) fetchBoot();\n` +
  `}, 600);`;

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
  <p>With the OpenCrawlers extension installed the runtime ships inside it
  (works under strict page CSP); without it, the bookmarklet fetches runtime
  and specimens from GitHub raw (localhost:8787 fallback), which needs a
  CSP-lenient page. Payload: <code>${(uri.length / 1024).toFixed(1)} KB</code>.</p>
</div>
</body>
</html>
`;

fs.writeFileSync(path.join(__dirname, 'stock-bookmarklet.html'), html);
console.log('wrote stock-bookmarklet.html (' + (uri.length / 1024).toFixed(1) + ' KB payload) + firefox/stock.js (' +
  (fs.statSync(path.join(__dirname, 'firefox/stock.js')).size / 1024).toFixed(0) + ' KB)');