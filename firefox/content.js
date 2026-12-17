/* Content script: owns one crawler overlay per tab.
 * engine.js / render-canvas.js / overlay.js load before this via the
 * manifest's content_scripts list (shared DOM, isolated JS scope). */
'use strict';

// visible proof that the content script ran
document.documentElement.setAttribute('data-open-crawlers', 'loaded');

let handle = null;

// 🏛 Stock engine bookmarklet: dispatches an 'oc-stock' CustomEvent on the
// window; stock.js (same isolated world) evals the embedded runtime, which
// survives strict page CSPs that block fetch/XHR entirely.
window.addEventListener('oc-stock', () => {
  if (window.__ocStockLaunch) window.__ocStockLaunch();
});

browser.runtime.onMessage.addListener(msg => {
  if (!msg || msg.type !== 'toggle') return undefined;
  if (handle) {
    handle.detach();
    handle = null;
    return { attached: false };
  }
  const crawler = OpenCrawlers.generate(Date.now() >>> 0);
  handle = OpenCrawlerOverlay.attach(crawler);
  return { attached: true, name: crawler.name };
});
