import { firefox } from 'playwright';
import fs from 'node:fs';

// Which part of the full snapshot does the runtime actually need?
const b = await firefox.launch();
const page = await b.newPage({ viewport: { width: 1000, height: 700 } });
page.on('pageerror', () => {});

const full = JSON.parse(fs.readFileSync('data/snapshots/0001-rhaphonotus-unctipensis.json', 'utf8'));
const stock = JSON.parse(fs.readFileSync('data/stock-critters.json', 'utf8'));
const slim = stock.find((s) => s.name === full.name) || stock[0];
const KEYS = JSON.parse(fs.readFileSync('data/stock-critters.json', 'utf8'))[0] ? null : null;

const KEYS_LIST = [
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
const trimSettings = (spec) => {
  const s = { ...spec };
  s.settings = {};
  for (const k of KEYS_LIST) if (spec.settings[k] != null) s.settings[k] = spec.settings[k];
  return s;
};

const variants = {
  'full': full,
  'full+trimSettings': trimSettings(full),
  'slim+fullSettings': { ...slim, settings: full.settings },
  'slim': slim,
  'full-noControls': { ...full, controls: undefined },
  'full-noAudio': { ...full, audio: undefined },
  'full-noPage': { ...full, page: undefined },
  'full-noSound': { ...full, sound: undefined },
  'slim+fullControls': { ...slim, controls: full.controls }
};

const runtime = fs.readFileSync('reference/0010-runtime.js', 'utf8');
const names = Object.keys(variants);
for (const name of names) {
  const spec = variants[name];
  const err = await page.evaluate(({ spec, runtime }) => {
    document.body.innerHTML = '';
    window.__errs = [];
    const ce = console.error.bind(console);
    console.error = (...a) => {
      window.__errs.push(a.map((x) => (x instanceof Error ? '[' + x.name + ': ' + x.message + ']' : String(x))).join(' | '));
    };
    const vp = document.createElement('div');
    vp.id = 'generator-viewport'; vp.setAttribute('data-initializing', '');
    const mwt = document.createElement('div'); mwt.id = 'mw-content-text';
    const po = document.createElement('div'); po.className = 'mw-parser-output';
    const h = document.createElement('h1'); h.id = 'firstHeading'; h.textContent = spec.name || 'x';
    po.appendChild(h); mwt.appendChild(po); vp.appendChild(mwt);
    const cage = document.createElement('div'); cage.id = 'spider-cage'; cage.setAttribute('aria-hidden', 'true');
    const feed = document.createElement('div'); feed.id = 'feed'; feed.setAttribute('data-page-species', spec.mode || 'spider');
    const fi = document.createElement('div'); fi.setAttribute('data-page-species', spec.mode || 'spider');
    fi.innerHTML = '<section><h2>Ecology</h2><p>Feed content.</p></section>';
    feed.appendChild(fi);
    const data = document.createElement('script'); data.type = 'application/json'; data.id = 'crawler-data';
    data.textContent = JSON.stringify(spec);
    document.body.append(vp, cage, feed, data);
    const rt = document.createElement('script'); rt.id = 'crawler-runtime'; rt.textContent = runtime;
    document.body.appendChild(rt);
    return new Promise((res) => setTimeout(() => {
      console.error = ce;
      res(window.__errs.length ? window.__errs.join(' ;; ').slice(0, 160) : 'OK');
    }, 2500));
  }, { spec, runtime });
  console.log(name.padEnd(22), err);
}
await b.close();
