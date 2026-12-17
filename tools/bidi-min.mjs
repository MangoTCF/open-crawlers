const ws = new WebSocket('ws://127.0.0.1:8060/session');
let nextId = 1; const pending = new Map();
function call(m, p) { const id = nextId++; return new Promise((res, rej) => { pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method: m, params: p || {} })); setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error('timeout ' + m)); } }, 10000); }); }
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej(new Error(m.error + ' ' + JSON.stringify(m.message || '').slice(0, 120))); else p.res(m.result); } };
ws.onopen = async () => {
  try {
    const s = await call('session.new', { capabilities: { alwaysMatch: { webSocketUrl: true } } });
    console.log('session ok:', s.sessionId);
    try { const st = await call('session.status'); console.log('status:', JSON.stringify(st).slice(0, 200)); } catch (e) { console.log('status fail:', e.message); }
    try { const t = await call('browsingContext.getTree'); console.log('tree:', JSON.stringify(t.contexts || []).slice(0, 200)); } catch (e) { console.log('tree fail:', e.message); }
    try { const r = await call('session.subscribe', { events: ['log.entryAdded'] }); console.log('subscribe ok'); } catch (e) { console.log('subscribe fail:', e.message); }
  } catch (e) { console.log('fatal:', e.message); }
  ws.close(); process.exit(0);
};
ws.onerror = () => { console.log('ws error'); process.exit(1); };
