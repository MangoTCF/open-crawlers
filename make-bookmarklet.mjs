#!/usr/bin/env node
/*
 * Builds bookmarklet.html — a page with a drag-to-toolbar bookmarklet that
 * releases a procedural crawler onto any site. MIT licensed.
 */
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const engine = fs.readFileSync(path.join(__dirname, 'src/engine.js'), 'utf8');
const canvas = fs.readFileSync(path.join(__dirname, 'src/render-canvas.js'), 'utf8');
const overlay = fs.readFileSync(path.join(__dirname, 'page-crawler.js'), 'utf8');

const body =
  `${engine}\n${canvas}\n${overlay}\n` +
  `OpenCrawlerOverlay.attach(OpenCrawlers.generate(Date.now() >>> 0));`;

const uri = 'javascript:' + encodeURIComponent(
  `(function(){${body}\n})(); void 0;`
);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>OpenCrawlers bookmarklet</title>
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
  <h1>Release a crawler</h1>
  <p><a class="drag" href="${uri}">🕷 Drag me to the toolbar</a></p>
  <p>Drag the link onto Firefox's bookmarks/toolbar bar. Then browse anywhere
  and click it: a procedural crawler walks in from offscreen and wanders.
  Click the page to steer it. Refresh to dismiss.</p>
  <p>Bookmarklet payload: <code>${(uri.length / 1024).toFixed(1)} KB</code>, zero dependencies.</p>
</div>
</body>
</html>
`;

fs.writeFileSync(path.join(__dirname, 'bookmarklet.html'), html);
console.log('wrote bookmarklet.html (' + (uri.length / 1024).toFixed(1) + ' KB payload)');
