const $ = (id) => document.getElementById(id);
const fillBtn = $('fill');
const logBtn = $('log');
const resultEl = $('result');
const siteEl = $('site');
const autoRow = $('autoRow');
const autoEl = $('auto');
const resumeRow = $('resumeRow');
const resumeEl = $('resume');
const missingEl = $('missing');
const missingList = $('missingList');
const learnBtn = $('learn');
const learnedEl = $('learned');
const learnedList = $('learnedList');
const logNote = $('logNote');

const LOG_NOTES = { added: 'Отклик добавлен в список', linked: 'Отклик привязан к сохранённой вакансии' };
function note(outcome) {
  logNote.textContent = LOG_NOTES[outcome] || '';
  logNote.hidden = !LOG_NOTES[outcome];
}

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

// ---------- поля, оставшиеся пустыми ----------

async function remember(item, input, row) {
  const button = row.querySelector('button');
  button.disabled = true;
  try {
    const { fields, index } = await afRemember(item, input.value);
    const filled = await afFillMissing(tab.id, item, afValues(fields[index], fields)).catch(() => false);
    const { settings } = await afLoad();
    if (settings.sync) await afSyncPush(fields).catch(() => {});
    row.textContent = '';
    row.className = 'done';
    row.append('✓ ' + item.label);
    say('Поле «' + item.label + '» сохранено' + (filled ? ' и заполнено' : ''), true);
    if (!missingList.querySelector('li:not(.done)')) missingEl.querySelector('.hint').hidden = true;
  } catch (e) {
    say('Не удалось сохранить: ' + e.message);
    button.disabled = false;
  }
}

function renderMissing(list) {
  missingList.textContent = '';
  missingEl.querySelector('.hint').hidden = false;
  for (const item of list) {
    const row = document.createElement('li');
    const label = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = item.label; // подпись пришла со страницы — только как текст
    name.title = item.label;
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = AF_MAX_LEN;
    input.placeholder = 'Значение';
    label.append(name, input);
    const button = document.createElement('button');
    button.className = 'btn';
    button.textContent = 'Сохранить';
    button.setAttribute('aria-label', 'Сохранить «' + item.label + '»');
    button.addEventListener('click', () => remember(item, input, row));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') remember(item, input, row);
    });
    row.append(label, button);
    missingList.append(row);
  }
  missingEl.hidden = !list.length;
}

fillBtn.addEventListener('click', async () => {
  const { defs } = await afLoad();
  const hasValues = defs.some((d) => d.hasValue);
  fillBtn.disabled = true;
  say('Заполняю…');
  try {
    learnedEl.hidden = true;
    const result = await afFillAndLog(tab, { resumeId: resumeEl.value, missing: true });
    const text = afResultText(result);
    renderMissing(result.missing);
    note(result.logged);
    if (text) say(text[0].toUpperCase() + text.slice(1), true);
    else if (hasValues) say('Подходящих пустых полей нет');
    else say(result.missing.length ? 'Значений пока нет — впишите их ниже или в настройках' : 'Сначала впишите значения в настройках');
  } catch (e) {
    renderMissing([]);
    note(null);
    say('На этой странице расширение не работает');
  }
  fillBtn.disabled = false;
});

// ---------- запомнить то, что человек заполнил сам ----------

learnBtn.addEventListener('click', async () => {
  learnBtn.disabled = true;
  note(null);
  try {
    const items = await afTyped(tab.id);
    renderMissing([]);
    learnedList.textContent = '';
    for (const item of items) {
      const row = document.createElement('li');
      const label = document.createElement('label');
      const name = document.createElement('span');
      name.textContent = item.label; // подпись и значение пришли со страницы — только как текст
      name.title = item.label;
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = AF_MAX_LEN;
      input.value = item.value;
      label.append(name, input);
      const pick = document.createElement('input');
      pick.type = 'checkbox';
      pick.checked = true;
      pick.setAttribute('aria-label', 'Запомнить «' + item.label + '»');
      row.append(label, pick);
      row.item = item;
      learnedList.append(row);
    }
    learnedEl.hidden = !items.length;
    say(items.length ? '' : 'Новых заполненных полей на странице нет');
  } catch (e) {
    learnedEl.hidden = true;
    say('На этой странице расширение не работает');
  }
  learnBtn.disabled = false;
});

$('learnSave').addEventListener('click', async () => {
  let saved = 0;
  let fields = null;
  try {
    for (const row of learnedList.children) {
      if (!row.querySelector('input[type="checkbox"]').checked) continue;
      const value = row.querySelector('input[type="text"]').value;
      if (!value.trim()) continue;
      ({ fields } = await afRemember(row.item, value));
      saved++;
    }
    const { settings } = await afLoad();
    if (fields && settings.sync) await afSyncPush(fields).catch(() => {});
    learnedEl.hidden = true;
    say(saved ? 'Запомнено полей: ' + saved : 'Ничего не выбрано', !!saved);
  } catch (e) {
    say('Не удалось сохранить: ' + e.message);
  }
});

logBtn.addEventListener('click', async () => {
  try {
    note(null);
    // Текст вакансии берётся с открытой страницы; не получилось — отклик запишется без него.
    const description = await afPageText(tab.id).catch(() => '');
    const outcome = await afLogApp(tab, resumeTitle(), { description });
    say(outcome === 'added' ? 'Отклик добавлен' : 'Отклик обновлён', true);
  } catch (e) {
    say('Не удалось добавить отклик');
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
    learnBtn.disabled = true;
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
