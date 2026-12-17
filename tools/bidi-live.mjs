#!/usr/bin/env node
/* Drive the user's LIVE Firefox (remote agent 8060, WebDriver BiDi):
 * session.new on the sessionless /session ws, then everything on that
 * connection. Navigate to the clean page, inject the picker payload,
 * click spider, measure foot travel in-page over one second. */
'use strict';
import fs from 'node:fs';

const WS = 'ws://127.0.0.1:8060/session';
const PAGE = 'http://localhost:8787/tools/pw-page.html';

const ws = new WebSocket(WS);
let nextId = 1;
const pending = new Map();
function call(method, params) {
  const id = nextId++;
  return new Promise((res, rej) => {
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error('timeout ' + method)); } }, 20000);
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
    console.log('session:', sid);

    const tree = await call('browsingContext.getTree');
    let ctx = tree.contexts[0] && tree.contexts[0].context;
    if (!ctx) ctx = (await call('browsingContext.create', { type: 'tab' })).context;

    await call('browsingContext.navigate', { context: ctx, url: PAGE });
    await sleep(1500);

    // evaluate needs a realm in this build
    let target = { context: ctx };
    try {
      const realms = await call('script.getRealms', { contexts: [ctx] });
      console.log('realms:', JSON.stringify(realms).slice(0, 300));
      const list = realms.realms || realms;
      const top = (Array.isArray(list) ? list : []).find((r) => r && r.parent === null) || (Array.isArray(list) ? list[0] : null);
      if (top && top.realm) target = { realm: top.realm };
    } catch (e) { console.log('getRealms fallback:', e.message.slice(0, 80)); }

    const src = fs.readFileSync('/tmp/opencode/dbtest/picker-dbg.js', 'utf8');
    const inj = await call('script.evaluate', {
      expression: '(() => {\n' + src + '\nreturn "injected"; })()',
      target: target, awaitPromise: true, returnByValue: true
    });
    console.log('inject:', inj.result);

    const clicked = await call('script.evaluate', {
      expression: '(() => { const b = Array.from(document.querySelectorAll("button")).find(x => x.textContent.includes("spider")); if (b) { b.click(); return true; } return false; })()',
      target: target, awaitPromise: true, returnByValue: true
    });
    console.log('clicked spider:', clicked.result);
    await sleep(4000);

    const tele = await call('script.evaluate', {
      expression: '(() => { const d = window.__ocDebug, s = window.OpenCrawlerOverlay && window.OpenCrawlerOverlay.stats; return JSON.stringify({ vw: window.innerWidth, vh: window.innerHeight, dpr: window.devicePixelRatio, dbg: d, frames: s && s.frames, dt: s && s.lastDt, x: s && s.x, y: s && s.y }); })()',
      target: target, awaitPromise: true, returnByValue: true
    });
    console.log('telemetry:', tele.result);

    const sample = `(() => { const s = window.OpenCrawlerOverlay.stats; const st = s.st, t = s.crawler; const sc = s.E.scene(t, st, s.time); return JSON.stringify({ heading: +st.heading.toFixed(2), x: Math.round(st.x), y: Math.round(st.y), reach: t.reach, hipR: t.hipR, speed: Math.round(t.speed), fans: t.fans && t.fans.map(f => +f.toFixed(2)), feet: sc.dots.map(d => [Math.round(d.x), Math.round(d.y)]), strokeDirs: sc.strokes.map(k => Math.round(Math.atan2(k.y2 - k.y1, k.x2 - k.x1) * 57.3)) }); })()`;
    const a = await call('script.evaluate', { expression: sample, target: target, awaitPromise: true, returnByValue: true });
    await sleep(1000);
    const b = await call('script.evaluate', { expression: sample, target: target, awaitPromise: true, returnByValue: true });
    const A = JSON.parse(a.result.value !== undefined ? a.result.value : a.result);
    const B = JSON.parse(b.result.value !== undefined ? b.result.value : b.result);
    console.log('probe A:', JSON.stringify(A));
    let disp = 0;
    for (const f of A.feet) { let best = 1e9; for (const g of B.feet) best = Math.min(best, Math.hypot(f[0] - g[0], f[1] - g[1])); disp += best; }
    console.log('mean foot travel over ~1 s:', (disp / A.feet.length).toFixed(1), 'px');

    try {
      const shot = await call('browsingContext.captureScreenshot', { context: ctx });
      if (shot && shot.data) { fs.writeFileSync('/tmp/opencode/bidi-live.png', Buffer.from(shot.data, 'base64')); console.log('screenshot: /tmp/opencode/bidi-live.png'); }
    } catch (e) { console.log('shot:', e.message.slice(0, 100)); }
  } catch (e) {
    console.log('error:', e.message);
  }
  if (sid) { try { await call('session.end'); console.log('session ended'); } catch (e) { console.log('end failed:', e.message.slice(0, 80)); } }
  ws.close();
  process.exit(0);
};
ws.onerror = (e) => { console.log('ws error:', e.message || e); process.exit(1); };