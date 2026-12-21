importScripts('trigger.js');

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'fill-form' || !tab || !tab.id) return;
  try {
    const count = await triggerFill(tab.id);
    const message = count
      ? 'Form Autofill: заполнено полей — ' + count
      : 'Form Autofill: подходящих пустых полей не найдено';
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (text) => window.__formAutofill && window.__formAutofill.toast(text),
      args: [message],
    });
  } catch (e) {
    // Служебные страницы (chrome://, магазин расширений) недоступны.
  }
});
