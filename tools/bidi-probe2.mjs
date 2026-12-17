#!/usr/bin/env node
/* BiDi sessionless probe: connect ws to the remote agent, list tabs. */
'use strict';

const WS = process.env.BIDI_WS || 'ws://127.0.0.1:8060/session';

const ws = new WebSocket(WS);
let nextId = 1;
const pending = new Map();
const events = [];

function call(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
    setTimeout(() => {
      if (pending.has(id)) { pending.delete(id); reject(new Error('timeout ' + method)); }
    }, 15000);
  });
}

ws.onopen = async () => {
  console.log('ws open');
  try {
    let sid = null;
    try {
      const sess = await call('session.new', {
        capabilities: { alwaysMatch: { webSocketUrl: true } }
      });
      sid = sess.sessionId || sess.capabilities?.sessionId;
      console.log('session:', JSON.stringify(sess).slice(0, 300));
    } catch (e) {
      console.log('session.new:', e.message);
    }
    try { await call('session.subscribe', { events: ['log.entryAdded'] }); }
    catch (e) { console.log('subscribe:', e.message); }
    const tree = await call('browsingContext.getTree');
    const flat = [];
    (function collect(nodes) {
      for (const n of nodes || []) {
        flat.push([n.context, n.url, n.title]);
        collect(n.children);
      }
    })(tree.contexts);
    console.log(JSON.stringify(flat, null, 1));
  } catch (e) {
    console.log('error:', e.message);
  }
  ws.close();
  process.exit(0);
};
ws.onerror = (e) => { console.log('ws error:', e.message || e); process.exit(1); };
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) p.reject(new Error(m.error + ' ' + JSON.stringify(m.message || '')));
    else p.resolve(m.result);
  } else if (m.method) {
    events.push(m);
    if (events.length > 60) events.shift();
    console.log('[event]', m.method, JSON.stringify(m.params).slice(0, 120));
  }
};