/* Toolbar button: toggle a crawler on the active tab. */
'use strict';

browser.action.onClicked.addListener(tab => {
  browser.tabs
    .sendMessage(tab.id, { type: 'toggle' })
    .then(r => {
      if (r && r.attached) browser.action.setBadgeText({ tabId: tab.id, text: '🕷' });
      else browser.action.setBadgeText({ tabId: tab.id, text: '' });
    })
    .catch(() => {
      // page without a content script (e.g. about: pages)
      browser.action.setBadgeText({ tabId: tab.id, text: '!' });
    });
});
