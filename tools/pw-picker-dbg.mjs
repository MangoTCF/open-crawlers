import { firefox } from 'playwright';
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('http://localhost:8787/tools/pw-page.html');
const fs = await import('node:fs');
await page.addScriptTag({ content: fs.readFileSync('/tmp/opencode/dbtest/picker-dbg.js', 'utf8') });
await page.waitForTimeout(500);
await page.evaluate(() => {
  const btn = Array.from(document.querySelectorAll('button'))
    .find(x => x.textContent.includes('spider'));
  btn.click();
});
await page.waitForTimeout(3000);
console.log(await page.evaluate(() => JSON.stringify(window.__ocDebug)));
await b.close();
