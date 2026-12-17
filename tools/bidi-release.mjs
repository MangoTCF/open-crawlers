import fs from 'node:fs';
const ws = new WebSocket('ws://127.0.0.1:8060/session');
let nextId = 1; const pending = new Map();
function call(m, p) { const id = nextId++; return new Promise((res, rej) => { pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method: m, params: p || {} })); setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error('timeout ' + m)); } }, 8000); }); }
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej(new Error(m.error + ' ' + JSON.stringify(m.message || ''))); else p.res(m.result); } };
ws.onopen = async () => {
  for (const m of ['session.delete', 'session.quit']) {
    try { const r = await call(m, { sessionId: 'a441eae3-e4e0-4fcf-8ef8-99cced1ad9a3' }); console.log(m, '->', JSON.stringify(r).slice(0, 80)); }
    catch (e) { console.log(m, 'failed:', e.message.slice(0, 120)); }
  }
  try { const s = await call('session.new', { capabilities: { alwaysMatch: { webSocketUrl: true } } }); console.log('session.new ok:', s.sessionId || JSON.stringify(s).slice(0, 100)); await call('session.delete', { sessionId: s.sessionId }); }
  catch (e) { console.log('session.new still blocked:', e.message.slice(0, 120)); }
  ws.close(); process.exit(0);
};
ws.onerror = () => { console.log('ws error'); process.exit(1); };
