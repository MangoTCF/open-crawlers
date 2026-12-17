#!/usr/bin/env node
/*
 * Builds picker-bookmarklet.html — the same crawler release, but clicking
 * the bookmarklet opens a little menu so you choose the critter:
 * spider / centipede / weirdo / random. MIT licensed.
 */
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const engine = fs.readFileSync(path.join(__dirname, 'src/engine.js'), 'utf8');
const canvas = fs.readFileSync(path.join(__dirname, 'src/render-canvas.js'), 'utf8');
const overlay = fs.readFileSync(path.join(__dirname, 'page-crawler.js'), 'utf8');

// runtime self-diagnostics: rAF tick counter + captured window errors,
// surfaced as a tiny corner chip so we can see what a page does to us
const debug = fs.readFileSync(path.join(__dirname, 'make-bookmarklet.mjs'), 'utf8')
  .match(/const debug = `([\s\S]*?)`;/)[1];

const pickUi = `
var MID = '__openCrawlersMenu';
var menu = document.getElementById(MID);
if (menu) { menu.remove(); return; }
menu = document.createElement('div');
menu.id = MID;
menu.style.cssText =
  'position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
  'display:flex;gap:8px;padding:10px 12px;border-radius:12px;' +
  'background:rgba(10,10,14,0.92);border:1px solid #26263a;' +
  'font:14px system-ui,sans-serif;color:#e8e8ec;box-shadow:0 6px 24px rgba(0,0,0,.4);';
var KINDS = [
  ['🕷️ spider', 'spider'],
  ['🐛 centipede', 'centipede'],
  ['👾 weirdo', 'weirdo'],
  ['🎲 random', null]
];
var handle = null;
KINDS.forEach(function (k) {
  var b = document.createElement('button');
  b.textContent = k[0];
  b.style.cssText =
    'cursor:pointer;padding:8px 12px;border-radius:8px;border:1px solid #26263a;' +
    'background:#14141c;color:#10ffaf;font-weight:700;font-size:14px;';
  b.onclick = function () {
    if (handle) { handle.detach(); handle = null; }
    var crawler = OpenCrawlers.generate(Date.now() >>> 0, k[1]);
    handle = OpenCrawlerOverlay.attach(crawler);
    if (window.__ocDebug) window.__ocDebug.attached++;
    menu.remove();
  };
  menu.appendChild(b);
});
var x = document.createElement('button');
x.textContent = '✕';
x.style.cssText =
  'cursor:pointer;padding:8px 10px;border-radius:8px;border:1px solid #26263a;' +
  'background:transparent;color:#8a8a99;font-size:14px;';
x.onclick = function () { menu.remove(); };
menu.appendChild(x);
document.body.appendChild(menu);
`;

const body = `${engine}\n${canvas}\n${overlay}\n${debug}\n${pickUi}`;

const uri = 'javascript:' + encodeURIComponent(
  `(function(){try{${body}\n}catch(err){alert('OpenCrawlers blew up: ' + err.message);}})(); void 0;`
);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>OpenCrawlers critter picker</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
         background: #0a0a0e; color: #e8e8ec; font: 15px/1.6 system-ui, sans-serif; }
  .box { max-width: 52ch; padding: 30px; text-align: center; }
  a.drag { display: inline-block; padding: 14px 26px; background: #14141c; color: #10ffaf;
           border: 1px solid #26263a; border-radius: 10px; text-decoration: none; font-weight: 700; }
  a.drag:hover { border-color: #10ffaf; }
  p { color: #8a8a99; }
  code { color: #e8e8ec; }
</style>
</head>
<body>
<div class="box">
  <h1>Release a critter — pick one</h1>
  <p><a class="drag" href="${uri}">🕷 Drag me to the toolbar</a></p>
  <p>Click it anywhere and a menu pops up: <b>spider</b>, <b>centipede</b>,
  <b>weirdo</b> or <b>random</b>. Pick one and it's released onto the page.
  Click again to re-open the menu (the previous critter is replaced).</p>
  <p>Bookmarklet payload: <code>${(uri.length / 1024).toFixed(1)} KB</code>, zero dependencies.</p>
</div>
</body>
</html>
`;

fs.writeFileSync(path.join(__dirname, 'picker-bookmarklet.html'), html);
console.log('wrote picker-bookmarklet.html (' + (uri.length / 1024).toFixed(1) + ' KB payload)');