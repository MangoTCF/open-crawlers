/* Content script: owns one crawler overlay per tab. */
'use strict';

// visible proof that the content script ran (shared DOM, isolated JS scope)
document.documentElement.setAttribute('data-open-crawlers', 'loaded');

importScripts('engine.js', 'overlay.js');



let handle = null;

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
