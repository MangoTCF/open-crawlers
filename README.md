# OpenCrawlers

All 1,111 creatures of **[Crawlers by Slava Rybin](https://opensea.io/collection/crawlers-by-slava-rybin)**
(The Daily Program / Fellowship, released on OpenSea, Oct 29 2026) — re-homed as a plain
open-source web project. No chain, no wallet, no floor price. Just seeds, settings and legs.

What ships here: the *recorded parameters* of each creature (names, colors, seeds, segment
and gait settings), re-driven by this repo's own engine. **None of the artist's code ships** —
no runtime, no artwork page, not one minified byte.

```
node serve.js          # then open http://localhost:8787
```

## What's inside

| Path | What it is |
|---|---|
| `data/snapshots/` | the per-creature parameter sets (`#crawler-data`) recorded from the original pages: species name, body/leg/joint colors, segment counts, leg counts, speed, gait rates, coupling knobs, seed. |
| `data/index.json` | compact metadata for the gallery grid. `data/tokens.json`: original token ids (used only for the "original listing ↗" links). |
| `src/engine.js` | OpenCrawlers' engine: seeded procedural generation **plus** `fromSnapshot()`, which re-drives the recorded parameter sets through a 2D re-implementation of the author's leg stepper (phase-coupled CPG with neighbour/side coupling, lookahead foot targets, learned stance lengths — Tegotae-style, cf. [Ijspeert et al. 2007] and [Owaki et al. 2017], both cited in the artist statement). |
| `src/render-canvas.js`, `src/render-svg.js` | canvas + SVG renderers, dependency-free. |
| `index.html` | the gallery: SVG thumbnails from our engine, full live re-drive of any specimen in a modal canvas, procedural-crawler generator, cursor-chasing live mode. |
| `page-crawler.js` | releases a crawler onto any page (walks in from offscreen, click to direct it) — the bookmarklet trick, minus the bookmarklet. |
| `serve.js` | zero-dependency static server. |
| `cli.js` | renders crawlers to standalone SVG files, headless. |
| `firefox/`, `bookmarklet.html` | the Firefox add-on and its zero-install sibling (below). |

## CLI

```sh
node cli.js --procedural 0 20          # 21 invented-from-seed crawlers -> out/
node cli.js --snap data/snapshots/0010-cryptops-rubrinus.json
node cli.js --collection 12            # first 12 of the real collection -> out/
node cli.js --collection 40 --size 800 --out svg/
```

## Overlay on any page

In the gallery press **release onto this page**, or from the console:

```js
OpenCrawlerOverlay.attach(OpenCrawlers.generate(Date.now()));
// or a recorded specimen:
fetch('data/snapshots/0010-cryptops-rubrinus.json').then(r => r.json())
  .then(s => OpenCrawlerOverlay.attach(OpenCrawlers.fromSnapshot(s)));
```

## Into your Firefox

Release Firefox only accepts **Mozilla-signed** add-ons (`xpinstall.signatures.required`
is ignored there — tested on FF 162). So:

1. **Signed XPI (permanent, the good route).** `crawlers-open.xpi`, signed by Mozilla
   via an unlisted AMO upload. Drop it into `<profile>/extensions/` (that's how e.g.
   `awawausb` lives here) or install it via `about:addons` → ⚙ → *Install Add-on From
   File…*. Click the toolbar icon on any tab to release a crawler; click again to send
   it home. The content script stamps `data-open-crawlers="loaded"` on `<html>` — that
   attribute is the proof it's alive.
2. **Unsigned XPI / folder** → only on Nightly, Developer Edition or unbranded builds,
   or temporarily via `about:debugging` → *Load Temporary Add-on…* → `firefox/manifest.json`.
3. **Bookmarklet (zero install).** `bookmarklet.html` (serve it, open
   http://localhost:8787/bookmarklet.html) — drag the link to the toolbar. ~74 KB, one
   file. `picker-bookmarklet.html` is the same trick but opens a menu first: pick
   spider / centipede / weirdo / random before releasing.

## Provenance & licensing

- Creature **names, settings, seeds and colors** © **Slava Rybin** (The Daily Program /
  Fellowship, Oct 2026). Recorded 2026-12-17 from the daily.xyz artwork pages with the
  artist's blessing, granted in conversation. They are *data about* the creatures, not
  the creatures' code: every pixel in this repo is drawn by our own engine and renderers.
- Everything in this repo — engine, renderers, gallery, server, CLI, overlay, tooling —
  is **MIT** (see `LICENSE`).

## Why, exactly

The collection was 1,111 unique interactive artworks whose entire runtime is
~450 KB of JavaScript per creature, hosted on Google Cloud storage, sold through
a marketplace that takes a cut and requires a wallet. The whole thing fits on a
laptop, runs offline, and now answers to `node serve.js` instead of a bid.
Whoever profits from it from here on is up to them — the creatures themselves
cost nothing to keep alive, which is arguably what "generative art" was supposed
to mean all along. Press **🕯️ RIP Crawlers** (or open `/#rip`) to lay a flower.

## Honesty corner

`fromSnapshot()` drives the recorded settings through a 2D re-implementation of
the author's leg stepper: phase-coupled oscillators with neighbour/side coupling,
speed-scaled swing rate, lookahead foot targets, lift eligibility and learned
stance lengths — the same structure and the same parameter names as the original,
in our own code, flattened to 2D with our own units. So everything you see here
is a faithful *interpretation*, not the original simulation — same species,
same colors, same seeds, same gait machinery. The original Tegotae/CPG runtime
is not shipped; the references it was built on are cited in `src/engine.js`.
