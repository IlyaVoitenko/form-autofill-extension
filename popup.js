const $ = (id) => document.getElementById(id);
const fillBtn = $('fill');
const logBtn = $('log');
const resultEl = $('result');
const siteEl = $('site');
const autoRow = $('autoRow');
const autoEl = $('auto');
const resumeRow = $('resumeRow');
const resumeEl = $('resume');

let tab = null;
let host = null;

function say(text, ok) {
  resultEl.className = ok ? 'ok' : '';
  resultEl.textContent = text;
}

function resumeTitle() {
  const option = resumeEl.selectedOptions[0];
  return option && option.value ? option.textContent : '';
}

$('options').addEventListener('click', () => chrome.runtime.openOptionsPage());

fillBtn.addEventListener('click', async () => {
  const { defs } = await afLoad();
  if (!defs.some((d) => d.hasValue) && !resumeEl.value) {
    say('Сначала впишите значения в настройках');
    return;
  }
  fillBtn.disabled = true;
  say('Заполняю…');
  try {
    const text = afResultText(await triggerFill(tab.id, { resumeId: resumeEl.value }));
    say(text ? text[0].toUpperCase() + text.slice(1) : 'Подходящих пустых полей нет', !!text);
  } catch (e) {
    say('На этой странице расширение не работает');
  }
  fillBtn.disabled = false;
});

logBtn.addEventListener('click', async () => {
  try {
    await afLogApp(tab, resumeTitle());
    say('Отклик записан', true);
  } catch (e) {
    say('Не удалось записать отклик');
  }
});

resumeEl.addEventListener('change', () => afPatchSettings({ resumeId: resumeEl.value }));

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

async function initResumes(settings) {
  const list = await afResumes.list().catch(() => []);
  if (!list.length) return;
  const none = document.createElement('option');
  none.value = '';
  none.textContent = 'Не прикреплять';
  resumeEl.append(none);
  for (const r of list) {
    const option = document.createElement('option');
    option.value = r.id;
    option.textContent = r.title;
    resumeEl.append(option);
  }
  resumeEl.value = list.some((r) => r.id === settings.resumeId) ? settings.resumeId : '';
  resumeRow.hidden = false;
}

(async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let url = null;
  try {
    url = new URL(tab.url);
  } catch (e) {
    url = null;
  }
  if (!url || !/^https?:$/.test(url.protocol)) {
    siteEl.textContent = 'На служебных страницах расширение не работает';
    fillBtn.disabled = true;
    logBtn.disabled = true;
    return;
  }
  host = url.hostname;
  const { settings } = await afLoad();
  await initResumes(settings);
  if (url.protocol === 'http:') {
    siteEl.className = 'site warn';
    siteEl.textContent = host + ' — соединение не зашифровано, данные могут перехватить';
    return;
  }
  siteEl.textContent = host;
  const granted = await chrome.permissions.contains({ origins: ['https://' + host + '/*'] });
  autoEl.checked = afSiteList(settings).includes(host) && granted;
  autoRow.hidden = false;
})();
