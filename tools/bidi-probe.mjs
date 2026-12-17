#!/usr/bin/env node
/* Probe the user's live Firefox over WebDriver BiDi (remote agent on 8060). */
'use strict';

const BASE = process.env.BIDI_BASE || 'http://127.0.0.1:8060';

const res = await fetch(BASE + '/session', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ capabilities: { alwaysMatch: {} } })
});
const j = await res.json();
console.log('session response:', JSON.stringify(j).slice(0, 400));

const wsUrl =
  j?.value?.capabilities?.webSocketUrl ||
  j?.capabilities?.webSocketUrl ||
  j?.webSocketUrl;
if (!wsUrl) { console.log('no webSocketUrl'); process.exit(1); }
console.log('ws:', wsUrl);

const ws = new WebSocket(wsUrl);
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

await new Promise((r, j2) => { ws.onopen = r; ws.onerror = j2; });
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) p.reject(new Error(m.error + ' ' + JSON.stringify(m.message || '')));
    else p.resolve(m.result);
  } else if (m.method) {
    events.push(m);
    if (events.length > 40) events.shift();
  }
};

// subscribe to logs so page errors surface
try { await call('session.subscribe', { events: ['log.entryAdded'] }); }
catch (e) { console.log('subscribe failed (ok?):', e.message); }

const tree = await call('browsingContext.getTree');
function walk(node, depth) {
  console.log('  '.repeat(depth) + (node.context || node.url) + ' :: ' + (node.url || ''));
  for (const c of node.children || []) walk(c, depth + 1);
}
for (const t of tree.contexts || []) walk(t, 0);
if (tree.contexts) {
  // also print context ids
  const flat = [];
  (function collect(nodes) {
    for (const n of nodes || []) {
      flat.push([n.context, n.url]);
      collect(n.children);
    }
  })(tree.contexts);
  console.log(JSON.stringify(flat, null, 1));
}

console.log('--- log events:', events.length);
ws.close();
process.exit(0);