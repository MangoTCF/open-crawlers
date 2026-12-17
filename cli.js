#!/usr/bin/env node
/*
 * OpenCrawlers CLI — render crawlers to standalone SVG files. No dependencies.
 *
 *   node cli.js --procedural 0 20                 # 21 procedural crawlers
 *   node cli.js --snap data/snapshots/0010-cryptops-rubrinus.json
 *   node cli.js --collection --limit 12           # first N from the real collection
 *
 * Options:  --out dir (default: out)   --size px (default: 480)   --time t
 * MIT licensed.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const E = require('./src/engine.js');
const S = require('./src/render-svg.js');

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : dflt;
}

const out = path.resolve(arg('out', 'out'));
const size = Number(arg('size', 480));
const time = Number(arg('time', 0.37));
fs.mkdirSync(out, { recursive: true });

function writeSvg(crawler, file) {
  const svg = S.svgFrame(crawler, size, time);
  fs.writeFileSync(path.join(out, file), svg);
  console.log('wrote', path.join(out, file));
}

const jobs = [];

if (process.argv.includes('--procedural')) {
  const a = Number(process.argv[process.argv.indexOf('--procedural') + 1] || 0);
  const b = Number(process.argv[process.argv.indexOf('--procedural') + 2] || a);
  for (let s = a; s <= b; s++) jobs.push([E.generate(s), `crawler-${s}.svg`]);
} else if (process.argv.includes('--snap')) {
  const files = process.argv.slice(process.argv.indexOf('--snap') + 1)
    .filter(a => !a.startsWith('--'));
  for (const f of files) {
    const snap = JSON.parse(fs.readFileSync(f, 'utf8'));
    writeSvg(E.fromSnapshot(snap), snap.name.replace(/\s+/g, '-') + '.svg');
  }
} else if (process.argv.includes('--collection')) {
  const limit = Number(process.argv[process.argv.indexOf('--collection') + 1] || arg('limit', 12));
  const index = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'index.json'), 'utf8'));
  for (const entry of index.slice(0, limit)) {
    const file = path.join(__dirname, 'data', 'snapshots', entry.slug + '.json');
    const snap = JSON.parse(fs.readFileSync(file, 'utf8'));
    writeSvg(E.fromSnapshot(snap), entry.slug + '.svg');
  }
} else {
  console.log(process.argv.slice(2).join(' ') || '(no args)');
  console.log('usage: node cli.js --procedural A B | --snap FILE... | --collection [N]');
  process.exit(1);
}

if (jobs.length) for (const [crawler, file] of jobs) writeSvg(crawler, file);
