'use strict';
import fs from 'node:fs';
const ws = new WebSocket('ws://127.0.0.1:8060/session');
let nextId = 1; const pending = new Map();
function call(method, params) {
  const id = nextId++;
  return new Promise((res, rej) => {
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error('timeout ' + method)); } }, 25000);
  });
}
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id); pending.delete(m.id);
    if (m.error) p.rej(new Error(m.error)); else p.res(m.result);
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
ws.onopen = async () => {
  try {
    const sess = await call('session.new', { capabilities: { alwaysMatch: {} } });
    const tree = await call('browsingContext.getTree');
    const ctx = tree.contexts[0].context;
    await call('browsingContext.navigate', { context: ctx, url: process.argv[2] || 'https://news.ycombinator.com/' });
    await sleep(3000);
    const realms = await call('script.getRealms', { contexts: [ctx] });
    const top = (realms.realms || []).find((r) => r && r.realm && r.origin === new URL(process.argv[2]).origin) || (realms.realms || [])[0];
    const target = { realm: top.realm };
    const r = await call('script.evaluate', {
      expression: `(() => Promise.all([
        new Promise(res => { const s = document.createElement('script'); s.src = 'https://raw.githubusercontent.com/MangoTCF/open-crawlers/main/stock/stock-critters.json'; s.onload = () => res('script-src:ok'); s.onerror = () => res('script-src:BLOCKED'); document.head.appendChild(s); }),
        new Promise(res => { const s = document.createElement('script'); s.textContent = 'window.__inline = 42'; document.head.appendChild(s); res('inline-script:' + (window.__inline === 42 ? 'ok' : 'BLOCKED')); }),
        new Promise(res => { const x = new XMLHttpRequest(); x.open('GET', 'https://raw.githubusercontent.com/MangoTCF/open-crawlers/main/stock/stock-critters.json'); x.onload = () => res('xhr:ok'); x.onerror = () => res('xhr:BLOCKED'); x.send(); }),
        new Promise(res => { fetch('https://raw.githubusercontent.com/MangoTCF/open-crawlers/main/stock/stock-critters.json', {mode:'no-cors'}).then(r => res('fetch-no-cors:' + r.type)).catch(() => res('fetch-no-cors:BLOCKED')); })
      ]).then(a => JSON.stringify(a)))()`,
      target, awaitPromise: true, returnByValue: true
    });
    console.log('transport test:', r.result.value);
    try { await call('session.end'); } catch (e) {}
  } catch (e) { console.log('error:', e.message); }
  ws.close(); process.exit(0);
};
ws.onerror = () => { console.log('ws error'); process.exit(1); };
