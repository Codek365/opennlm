(function () {
  'use strict';

  function updateBadge(queue) {
    const count = Array.isArray(queue) ? queue.length : 0;
    chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
    chrome.action.setBadgeBackgroundColor({ color: '#6366f1' });
  }

  chrome.runtime.onInstalled.addListener(() => {
    chrome.storage.local.get(['opennlmState'], (res) => {
      updateBadge(res.opennlmState && res.opennlmState.queue);
    });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.opennlmState) {
      updateBadge(changes.opennlmState.newValue && changes.opennlmState.newValue.queue);
    }
  });
})();
