(function () {
  'use strict';

  if (globalThis.__quickCiteContentInstalled) return;
  globalThis.__quickCiteContentInstalled = true;

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.type !== 'QUICKCITE_EXTRACT') return false;
    try {
      const record = QuickCite.extractFromDocument(document);
      sendResponse(record);
    } catch (error) {
      sendResponse({ error: error.message || '无法解析当前页面' });
    }
    return false;
  });
})();
