import { firefox } from 'playwright';
import fs from 'node:fs';
const URL = process.argv[2] || 'https://daily.xyz/artwork/';
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
try {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
} catch (e) {
  console.log('nav fail:', e.message);
  await b.close();
  process.exit(1);
}
await page.waitForTimeout(2000);
await page.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/picker-dbg.js', 'utf8') });
await page.waitForTimeout(500);
const clicked = await page.evaluate(() => {
  const btn = Array.from(document.querySelectorAll('button'))
    .find(x => x.textContent.includes('spider'));
  if (btn) { btn.click(); return true; }
  return false;
});
console.log('menu clicked:', clicked);
await page.waitForTimeout(3000);
console.log(await page.evaluate(() => JSON.stringify(window.__ocDebug)));
await page.screenshot({ path: '/tmp/opencode/pw-site.png' });
await b.close();
