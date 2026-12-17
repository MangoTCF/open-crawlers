#!/usr/bin/env node
/* Probe the user's live Firefox for the stock-engine bookmarklet:
 * inspect whichever content tabs are open, re-run the payload with
 * alert/console capture, report what actually happens. */
'use strict';
import fs from 'node:fs';

const WS = 'ws://127.0.0.1:8060/session';
const ws = new WebSocket(WS);
let nextId = 1;
const pending = new Map();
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
    const p = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) p.rej(new Error(m.error + ' ' + (m.message ? JSON.stringify(m.message).slice(0, 200) : '')));
    else p.res(m.result);
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

ws.onopen = async () => {
  let sid = null;
  try {
    const sess = await call('session.new', { capabilities: { alwaysMatch: {} } });
    sid = sess.sessionId;
    const tree = await call('browsingContext.getTree');
    console.log('tree:', JSON.stringify(tree).slice(0, 300));
    const contexts = tree.contexts.filter((c) => c.context && !/^chrome:|^about:/.test(c.url || ''));
    const want = process.argv[2];
    let ctx = contexts[0] && contexts[0].context;
    if (want) {
      // navigate the FIRST context (same shape the working picker probe used);
      // a fresh tab's realm setup fails in this FF build
      ctx = tree.contexts[0].context;
      await call('browsingContext.navigate', { context: ctx, url: want });
      await sleep(3000);
    }
    if (!ctx) throw new Error('no content tab open (pass a URL argument to navigate one)');

    const realms = await call('script.getRealms', { contexts: [ctx] });
    const list = realms.realms || realms;
    console.log('realms:', JSON.stringify(list).slice(0, 220));
    const top = (Array.isArray(list) ? list : []).find((r) => r && r.realm) || list[0];
    const target = { realm: top && top.realm ? top.realm : ctx };

    // where are we, and did the earlier click leave anything?
    const before = await call('script.evaluate', {
      expression: `(() => JSON.stringify({
        href: location.href.slice(0, 90),
        chip: (document.getElementById('oc-stock-chip') || {}).textContent || null,
        canvases: document.querySelectorAll('canvas').length,
        runtime: !!document.getElementById('crawler-runtime')
      }))()`,
      target, awaitPromise: true, returnByValue: true
    });
    console.log('state before:', before.result.value);

    // capture alerts + console errors, then re-run the payload
    const src = fs.readFileSync('/tmp/opencode/dbtest/stock-dbg.js', 'utf8');
    const run = await call('script.evaluate', {
      expression: `(() => {
        window.__alerts = []; window.__errs = [];
        window.alert = (m) => window.__alerts.push(String(m).slice(0, 140));
        const ce = console.error.bind(console);
        console.error = (...a) => { window.__errs.push(a.map((x) => (x instanceof Error ? '[' + x.name + ': ' + x.message + ']' : String(x))).join(' | ')); ce(...a); };
        try { ${src} } catch (e) { window.__errs.push('[throw ' + e.message + ']'); }
        return "ran";
      })()`,
      target, awaitPromise: true, returnByValue: true
    });
    console.log('payload:', run.result.value);
    await sleep(7000);

    const after = await call('script.evaluate', {
      expression: `(() => {
        let ink = -1;
        const cs = document.querySelectorAll('canvas');
        for (const c of cs) {
          try {
            const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            let n = 0;
            for (let i = 0; i < d.length; i += 40) if (Math.max(d[i], d[i + 1], d[i + 2]) > 20 && d[i + 3] > 16) n++;
            if (n > ink) ink = n;
          } catch (e) {}
        }
        return JSON.stringify({
          chip: (document.getElementById('oc-stock-chip') || {}).textContent || null,
          canvases: cs.length, ink,
          alerts: window.__alerts, errs: (window.__errs || []).slice(0, 4)
        });
      })()`,
      target, awaitPromise: true, returnByValue: true
    });
    console.log('state after:', after.result.value);

    // straight fetch test from this page's origin
    const fet = await call('script.evaluate', {
      expression: `(() => Promise.all([
        fetch('https://raw.githubusercontent.com/MangoTCF/open-crawlers/main/stock/stock-runtime.js', {cache:'no-store'}).then(r => 'raw:' + r.status).catch(e => 'raw-err:' + e.message.slice(0, 60)),
        fetch('http://localhost:8787/stock/stock-runtime.js').then(r => 'local:' + r.status).catch(e => 'local-err:' + e.message.slice(0, 60))
      ]).then(a => JSON.stringify(a)))()`,
      target, awaitPromise: true, returnByValue: true
    });
    console.log('fetch test:', fet.result.value);
  } catch (e) {
    console.log('error:', e.message);
  }
  try { if (sid) await call('session.end'); } catch (e) {}
  ws.close();
  process.exit(0);
};
ws.onerror = (e) => { console.log('ws error:', e.message || e); process.exit(1); };
