const fillBtn = document.getElementById('fill');
const resultEl = document.getElementById('result');
const siteEl = document.getElementById('site');
const autoRow = document.getElementById('autoRow');
const autoEl = document.getElementById('auto');

let tabId = null;
let host = null;

document.getElementById('options').addEventListener('click', () => chrome.runtime.openOptionsPage());

fillBtn.addEventListener('click', async () => {
  const { defs } = await afLoad();
  if (!defs.some((d) => d.hasValue)) {
    resultEl.textContent = 'Сначала впишите значения в настройках';
    return;
  }
  fillBtn.disabled = true;
  resultEl.className = '';
  resultEl.textContent = 'Заполняю…';
  try {
    const { count, labels } = await triggerFill(tabId);
    resultEl.className = count ? 'ok' : '';
    resultEl.textContent = count ? 'Заполнено: ' + labels.join(', ') : 'Подходящих пустых полей нет';
  } catch (e) {
    resultEl.textContent = 'На этой странице расширение не работает';
  }
  fillBtn.disabled = false;
});

autoEl.addEventListener('change', async () => {
  const origins = ['https://' + host + '/*'];
  if (autoEl.checked) {
    // Запрос права должен идти первым действием в обработчике клика.
    const request = chrome.permissions.request({ origins });
    const saved = afSetSite(host, true);
    const granted = await request.catch(() => false);
    await saved;
    if (!granted) {
      await afSetSite(host, false);
      autoEl.checked = false;
    }
  } else {
    await afSetSite(host, false);
    await chrome.permissions.remove({ origins }).catch(() => {});
  }
});

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab ? tab.id : null;
  let url = null;
  try {
    url = new URL(tab.url);
  } catch (e) {
    url = null;
  }
  if (!url || !/^https?:$/.test(url.protocol)) {
    siteEl.textContent = 'На служебных страницах расширение не работает';
    fillBtn.disabled = true;
    return;
  }
  host = url.hostname;
  if (url.protocol === 'http:') {
    siteEl.className = 'site warn';
    siteEl.textContent = host + ' — соединение не зашифровано, данные могут перехватить';
    return;
  }
  siteEl.textContent = host;
  const { settings } = await chrome.storage.local.get('settings');
  const listed = afSiteList(settings).includes(host);
  const granted = await chrome.permissions.contains({ origins: ['https://' + host + '/*'] });
  autoEl.checked = listed && granted;
  autoRow.hidden = false;
})();
