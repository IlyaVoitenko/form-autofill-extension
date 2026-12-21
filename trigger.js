// Общий запуск заполнения: используется и попапом, и горячей клавишей.
async function triggerFill(tabId) {
  const target = { tabId, allFrames: true };
  try {
    // Для вкладок, открытых до установки расширения. Повторная вставка безопасна.
    await chrome.scripting.executeScript({ target, files: ['content.js'] });
  } catch (e) {
    // Часть фреймов может быть недоступна — пробуем дальше.
  }
  const results = await chrome.scripting.executeScript({
    target,
    func: () => (window.__formAutofill ? window.__formAutofill.run() : 0),
  });
  return results.reduce((sum, r) => sum + (Number(r.result) || 0), 0);
}
