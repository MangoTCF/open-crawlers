#!/usr/bin/env node
/*
 * OpenCrawlers static server. No dependencies. MIT licensed.
 *
 *   node serve.js [port]        # default 8787
 *
 * Routes:
 *   /                     -> index.html (gallery)
 *   anything else         -> plain static file from the project root
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.argv[2]) || 8787;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8'
};

function send(res, code, headers, body) {
  res.writeHead(code, headers);
  if (body && typeof body.pipe === 'function') body.pipe(res);
  else res.end(body);
}

const server = http.createServer((req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    return send(res, 400, { 'content-type': 'text/plain' }, 'bad url');
  }
  if (urlPath === '/') urlPath = '/index.html';

  const file = path.normalize(path.join(ROOT, urlPath));
  if (!file.startsWith(ROOT)) return send(res, 403, { 'content-type': 'text/plain' }, 'forbidden');
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return send(res, 404, { 'content-type': 'text/plain' }, 'not found: ' + urlPath);
    const type = MIME[path.extname(file)] || 'application/octet-stream';
    const fresh = /\.(js|html|json)$/.test(file)
      ? 'no-cache'   // local dev: never serve stale crawler code
      : 'public, max-age=3600';
    send(res, 200, {
      'content-type': type,
      'content-length': stat.size,
      'cache-control': fresh
    }, fs.createReadStream(file));
  });
});

server.listen(PORT, () => {
  console.log('OpenCrawlers on http://localhost:' + PORT);
});
