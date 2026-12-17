import { firefox } from 'playwright';
import fs from 'node:fs';

// Find which settings keys the runtime needs beyond the curated 35.
const KEYS = [
  'seed', 'speed', 'step_height', 'line_width', 'joints', 'coa', 'joint_gain',
  'steering', 'arrive_distance', 'segments', 'legs_per_side', 'body_width',
  'leg_scale', 'eye_radius', 'body_color', 'leg_color', 'joint_color',
  'body_grid_breathing_amplitude', 'body_grid_breathing_frequency',
  'target_rest_length', 'target_rest_damping', 'target_lookahead',
  'target_lift_length', 'target_lift_angle', 'target_target_angle',
  'target_live_position_damping', 'target_live_rotation_damping',
  'target_swing_rate', 'target_min_swing_rate', 'target_stance_multiplier',
  'target_stance_recovery', 'target_stance_learning', 'target_coupling',
  'target_couple_neighbors', 'target_couple_sides', 'target_reset'
];

const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 1000, height: 700 } });
page.on('pageerror', () => {});
const full = JSON.parse(fs.readFileSync('data/snapshots/0001-rhaphonotus-unctipensis.json', 'utf8'));
const allKeys = Object.keys(full.settings).filter((k) => !KEYS.includes(k));
console.log('extra keys:', allKeys.length);
const runtime = fs.readFileSync('reference/0010-runtime.js', 'utf8');

async function boots(keys) {
  const spec = { version: 1, mode: full.mode, name: full.name, settings: {}, controls: full.controls, sound: full.sound, page: full.page, audio: full.audio };
  for (const k of KEYS) if (full.settings[k] != null) spec.settings[k] = full.settings[k];
  for (const k of keys) spec.settings[k] = full.settings[k];
  return page.evaluate(({ spec, runtime }) => {
    document.body.innerHTML = '';
    window.__errs = [];
    const ce = console.error.bind(console);
    console.error = (...a) => { window.__errs.push(a.map((x) => (x instanceof Error ? '[' + x.name + ': ' + x.message + ']' : String(x))).join(' | ')); };
    const vp = document.createElement('div'); vp.id = 'generator-viewport'; vp.setAttribute('data-initializing', '');
    const mwt = document.createElement('div'); mwt.id = 'mw-content-text';
    const po = document.createElement('div'); po.className = 'mw-parser-output';
    po.innerHTML = '<h1 id="firstHeading">x</h1>';
    mwt.appendChild(po); vp.appendChild(mwt);
    const cage = document.createElement('div'); cage.id = 'spider-cage';
    const feed = document.createElement('div'); feed.id = 'feed'; feed.setAttribute('data-page-species', spec.mode);
    const fi = document.createElement('div'); fi.setAttribute('data-page-species', spec.mode);
    fi.innerHTML = '<section><h2>Ecology</h2><p>Feed.</p></section>';
    feed.appendChild(fi);
    const data = document.createElement('script'); data.type = 'application/json'; data.id = 'crawler-data';
    data.textContent = JSON.stringify(spec);
    document.body.append(vp, cage, feed, data);
    const rt = document.createElement('script'); rt.id = 'crawler-runtime'; rt.textContent = runtime;
    document.body.appendChild(rt);
    return new Promise((res) => setTimeout(() => { console.error = ce; res(window.__errs.length ? 'FAIL' : 'OK'); }, 2200));
  }, { spec, runtime });
}

// start: nothing extra -> FAIL expected. Add halves until OK.
let need = [];
let ok = await boots(allKeys);
console.log('all extras:', ok);
if (ok === 'OK') {
  // reduce: remove keys that aren't needed
  for (const k of allKeys) {
    const trial = allKeys.filter((x) => x !== k);
    const r = await boots(trial);
    if (r === 'OK') need = trial; else need = allKeys.slice();
  }
  console.log('minimal extra keys:', JSON.stringify(need));
}
await b.close();
