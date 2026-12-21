const rowsEl = document.getElementById('rows');
const statusEl = document.getElementById('status');
const overwriteEl = document.getElementById('overwrite');
const framesEl = document.getElementById('frames');
const sitesEl = document.getElementById('sites');
const fileEl = document.getElementById('file');
const countEl = document.getElementById('count');

const MAX_FIELDS = 200;
const MAX_LEN = 2000;
const ALL_HTTPS = { origins: ['https://*/*'] };

function updateCount() {
  const fields = readFields();
  const filled = fields.filter((f) => f.value).length;
  countEl.textContent = filled + ' из ' + fields.length + ' заполнено';
}

function addRow(field = { label: '', value: '', keywords: '' }) {
  const row = document.createElement('div');
  row.className = 'row';

  const label = document.createElement('input');
  label.type = 'text';
  label.maxLength = 200;
  label.placeholder = 'Напр. Salary expectations';
  label.value = field.label || '';
  label.dataset.key = 'label';

  const value = document.createElement('input');
  value.type = 'text';
  value.maxLength = MAX_LEN;
  value.placeholder = 'Ваше значение';
  value.value = field.value || '';
  value.dataset.key = 'value';

  const keywords = document.createElement('textarea');
  keywords.maxLength = MAX_LEN;
  keywords.placeholder = 'Необязательно: синонимы через запятую, -минус-слова';
  keywords.value = field.keywords || '';
  keywords.dataset.key = 'keywords';

  const del = document.createElement('button');
  del.className = 'del';
  del.textContent = '✕';
  del.title = 'Удалить поле';
  del.addEventListener('click', () => {
    row.remove();
    updateCount();
    save();
  });

  row.append(label, value, keywords, del);
  rowsEl.append(row);
  return row;
}

function readFields() {
  return [...rowsEl.children]
    .map((row) => {
      const field = {};
      for (const el of row.querySelectorAll('[data-key]')) field[el.dataset.key] = el.value.trim();
      return field;
    })
    .filter((f) => f.label || f.value || f.keywords);
}

function render(fields) {
  rowsEl.textContent = '';
  for (const f of fields) addRow(f);
  updateCount();
}

let statusTimer;
async function save() {
  // Настройки дополняем, а не перезаписываем: список сайтов меняется и из попапа.
  const { settings } = await chrome.storage.local.get('settings');
  const current = settings && typeof settings === 'object' ? settings : {};
  delete current.autoFill; // устаревшая глобальная настройка
  await chrome.storage.local.set({
    fields: readFields(),
    settings: { ...current, overwrite: overwriteEl.checked },
  });
  statusEl.textContent = 'Сохранено';
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (statusEl.textContent = ''), 1500);
}

let saveTimer;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 300);
}

// Импортируемый файл — недоверенные данные: только строки, с ограничением размера.
function sanitize(list) {
  if (!Array.isArray(list)) throw new Error('Ожидался список полей');
  return list
    .filter((f) => f && typeof f === 'object')
    .slice(0, MAX_FIELDS)
    .map((f) => ({
      label: String(f.label || '').slice(0, 200),
      value: String(f.value || '').slice(0, MAX_LEN),
      keywords: String(f.keywords || '').slice(0, MAX_LEN),
    }));
}

// ---------- сайты с автозаполнением ----------

async function renderSites() {
  const { settings } = await chrome.storage.local.get('settings');
  const sites = afSiteList(settings);
  sitesEl.textContent = '';
  if (!sites.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Пока ни одного. Включается в окне расширения на нужном сайте.';
    sitesEl.append(li);
    return;
  }
  for (const host of sites) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = host;
    const del = document.createElement('button');
    del.className = 'del';
    del.textContent = '✕';
    del.title = 'Убрать сайт';
    del.addEventListener('click', async () => {
      await afSetSite(host, false);
      await chrome.permissions.remove({ origins: ['https://' + host + '/*'] }).catch(() => {});
      renderSites();
    });
    li.append(name, del);
    sitesEl.append(li);
  }
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) renderSites();
});

framesEl.addEventListener('change', async () => {
  if (framesEl.checked) {
    const granted = await chrome.permissions.request(ALL_HTTPS).catch(() => false);
    framesEl.checked = !!granted;
  } else {
    await chrome.permissions.remove(ALL_HTTPS).catch(() => {});
  }
});

// ---------- события ----------

rowsEl.addEventListener('input', () => {
  updateCount();
  scheduleSave();
});
overwriteEl.addEventListener('change', save);

document.getElementById('add').addEventListener('click', () => {
  if (rowsEl.children.length >= MAX_FIELDS) return;
  addRow().querySelector('input').focus();
  updateCount();
});

document.getElementById('reset').addEventListener('click', () => {
  if (!confirm('Заменить все поля стандартным набором? Ваши значения будут удалены.')) return;
  render(DEFAULT_FIELDS);
  save();
});

document.getElementById('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(readFields(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'form-autofill-fields.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

document.getElementById('import').addEventListener('click', () => fileEl.click());
fileEl.addEventListener('change', async () => {
  const file = fileEl.files[0];
  fileEl.value = '';
  if (!file) return;
  try {
    if (file.size > 1024 * 1024) throw new Error('файл больше 1 МБ');
    render(sanitize(JSON.parse(await file.text())));
    save();
  } catch (e) {
    alert('Не удалось импортировать файл: ' + e.message);
  }
});

(async () => {
  const data = await chrome.storage.local.get(['fields', 'settings']);
  const settings = data.settings || {};
  overwriteEl.checked = !!settings.overwrite;
  framesEl.checked = await chrome.permissions.contains(ALL_HTTPS);
  if (Array.isArray(data.fields)) {
    render(sanitize(data.fields));
  } else {
    render(DEFAULT_FIELDS);
    save();
  }
  renderSites();
})();
