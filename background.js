importScripts('i18n.js', 'resumes.js', 'trigger.js', 'sync.js');

// Хранилище недоступно скриптам на страницах — только самому расширению.
chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});
chrome.storage.sync.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});

// Поля изменились на другом устройстве — забираем их сюда (если синхронизация включена).
async function applySync() {
  try {
    const { fields, settings } = await chrome.storage.local.get(['fields', 'settings']);
    if (!settings || !settings.sync) return;
    const remote = await afSyncPull();
    if (!remote || !remote.length) return;
    if (JSON.stringify(remote) !== JSON.stringify(fields)) await chrome.storage.local.set({ fields: remote });
  } catch (e) {
    // Синхронизация недоступна — работаем локально.
  }
}

const AUTO_ID = 'af-auto';
let syncing = Promise.resolve();

// Регистрирует скрипт автозаполнения ровно на разрешённых сайтах.
function syncAuto() {
  syncing = syncing
    .then(async () => {
      const hosts = await afAllowedSites();
      try {
        await chrome.scripting.unregisterContentScripts({ ids: [AUTO_ID] });
      } catch (e) {
        // Ещё не был зарегистрирован.
      }
      if (!hosts.length) return;
      await chrome.scripting.registerContentScripts([
        {
          id: AUTO_ID,
          matches: hosts.map((h) => 'https://' + h + '/*'),
          js: ['content.js', 'auto.js'],
          runAt: 'document_idle',
          allFrames: false,
        },
      ]);
    })
    .catch(() => {});
  return syncing;
}

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') chrome.runtime.openOptionsPage();
  syncAuto();
});
chrome.runtime.onStartup.addListener(() => {
  syncAuto();
  applySync();
});
chrome.permissions.onAdded.addListener(syncAuto);
chrome.permissions.onRemoved.addListener(syncAuto);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) syncAuto();
  if (area === 'sync' && changes.af_meta) applySync();
});

// Запросы от скрипта автозаполнения. Отвечаем только основному окну https-страницы
// с сайта, который пользователь сам разрешил.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !sender.tab || sender.frameId !== 0) return;
  if (!msg || (msg.type !== 'af-defs' && msg.type !== 'af-values')) return;
  (async () => {
    const url = new URL(sender.url);
    if (url.protocol !== 'https:') return null;
    const hosts = await afAllowedSites();
    if (!hosts.includes(url.hostname)) return null;
    const { fields, defs } = await afLoad();
    if (msg.type === 'af-defs') {
      await afI18n();
      // Текст уведомления готовим здесь: у скрипта на странице нет доступа к переводам.
      return { defs, filled: afT('result_filled') };
    }
    return afPick(fields, msg.need);
  })().then(sendResponse, () => sendResponse(null));
  return true;
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'fill-form' || !tab || !tab.id) return;
  try {
    const result = await afFillAndLog(tab);
    await afI18n();
    const text = afResultText(result);
    const note = result.logged === 'added' || result.logged === 'linked' ? '; ' + afT('toast_logged') : '';
    const message = 'Form Autofill: ' + (text ? text + note : afT('toast_nothing'));
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (text) => window.__formAutofill && window.__formAutofill.toast(text),
      args: [message],
    });
  } catch (e) {
    // Служебные страницы (chrome://, магазин расширений) недоступны.
  }
});
