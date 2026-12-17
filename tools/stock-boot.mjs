import { firefox } from 'playwright';
import fs from 'node:fs';

// Can the author's stock runtime boot on an arbitrary page with a minimal
// skeleton? Spec variants tested via argv.
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 1000, height: 700 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 200)));

const mode = process.argv[2] || 'full';
let spec;
if (mode === 'full') {
  spec = JSON.parse(fs.readFileSync('data/snapshots/0001-rhaphonotus-unctipensis.json', 'utf8'));
} else {
  const stock = JSON.parse(fs.readFileSync('data/stock-critters.json', 'utf8'));
  spec = stock[0];
}
const runtime = fs.readFileSync('reference/0010-runtime.js', 'utf8');

await page.goto('http://localhost:8787/tools/pw-page.html');
await page.evaluate(({ spec, runtime }) => {
  const vp = document.createElement('div');
  vp.id = 'generator-viewport';
  vp.setAttribute('data-initializing', '');
  const cage = document.createElement('div');
  cage.id = 'spider-cage';
  cage.setAttribute('aria-hidden', 'true');
  const data = document.createElement('script');
  data.type = 'application/json';
  data.id = 'crawler-data';
  data.textContent = JSON.stringify(spec);
  document.body.append(vp, cage, data);
  const rt = document.createElement('script');
  rt.id = 'crawler-runtime';
  rt.textContent = runtime;
  document.body.appendChild(rt);
}, { spec, runtime });

await page.waitForTimeout(2500);
const state = await page.evaluate(() => ({
  canvases: document.querySelectorAll('canvas').length,
  canvasSizes: Array.from(document.querySelectorAll('canvas')).map((c) => [c.width, c.height, getComputedStyle(c).cssText.slice(0, 80)]),
  cageKids: (document.getElementById('spider-cage') || {}).childElementCount,
  vpInitializing: document.getElementById('generator-viewport')?.hasAttribute('data-initializing')
}));
console.log(mode, JSON.stringify(state));
await page.screenshot({ path: '/tmp/opencode/stock-boot-' + mode + '.png' });
await b.close();
