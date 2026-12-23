const $ = (id) => document.getElementById(id);
const rowsEl = $('rows');
const statusEl = $('status');
const overwriteEl = $('overwrite');
const syncEl = $('sync');
const autoLogEl = $('autoLog');
const vacancyEl = $('vacancy');
const langEl = $('lang');
const framesEl = $('frames');
const sitesEl = $('sites');
const fileEl = $('file');
const countEl = $('count');
const resumeListEl = $('resumeList');
const resumeFileEl = $('resumeFile');
const appRowsEl = $('appRows');

const ALL_HTTPS = { origins: ['https://*/*'] };

let statusTimer;
function flashStatus(text) {
  statusEl.textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (statusEl.textContent = ''), 1800);
}

function delButton(title, onClick) {
  const del = document.createElement('button');
  del.className = 'del';
  del.textContent = '✕';
  del.title = title;
  del.addEventListener('click', onClick);
  return del;
}

// ---------- поля ----------

function updateCount() {
  const fields = readFields();
  const filled = fields.filter((f) => f.value).length;
  countEl.textContent = afT('count_filled', filled, fields.length);
}

function addRow(field = { label: '', value: '', keywords: '' }) {
  const row = document.createElement('div');
  row.className = 'row';

  const label = document.createElement('input');
  label.type = 'text';
  label.maxLength = 200;
  label.placeholder = afT('ph_label');
  label.value = field.label || '';
  label.dataset.key = 'label';

  const value = document.createElement('input');
  value.type = 'text';
  value.maxLength = AF_MAX_LEN;
  value.placeholder = afT('ph_value');
  value.value = field.value || '';
  value.dataset.key = 'value';

  const keywords = document.createElement('textarea');
  keywords.maxLength = AF_MAX_LEN;
  keywords.placeholder = afT('ph_keywords');
  keywords.value = field.keywords || '';
  keywords.dataset.key = 'keywords';

  const del = delButton(afT('del_field'), () => {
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

let pushTimer;
function schedulePush() {
  clearTimeout(pushTimer);
  // Редко и пачкой: у синхронизации браузера есть лимит на частоту записи.
  pushTimer = setTimeout(async () => {
    try {
      await afSyncPush(readFields());
      flashStatus(afT('synced'));
    } catch (e) {
      flashStatus(afT('sync_failed', e.message));
    }
  }, 3000);
}

async function save() {
  // Настройки дополняем, а не перезаписываем: часть из них меняется из попапа.
  const { settings } = await chrome.storage.local.get('settings');
  const current = settings && typeof settings === 'object' ? settings : {};
  delete current.autoFill; // устаревшая глобальная настройка
  await chrome.storage.local.set({
    fields: readFields(),
    settings: {
      ...current,
      overwrite: overwriteEl.checked,
      sync: syncEl.checked,
      autoLog: autoLogEl.checked,
      lang: langEl.value,
      defaultsVersion: DEFAULTS_VERSION,
    },
  });
  flashStatus(afT('saved'));
  if (syncEl.checked) schedulePush();
}

let saveTimer;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 300);
}

// ---------- резюме ----------

function formatSize(bytes) {
  return bytes >= 1024 * 1024 ? afT('size_mb', (bytes / 1024 / 1024).toFixed(1)) : afT('size_kb', Math.max(1, Math.round(bytes / 1024)));
}

async function renderResumes() {
  const list = await afResumes.list();
  $('resumeCount').textContent = String(list.length);
  resumeListEl.textContent = '';
  if (!list.length) {
    const li = document.createElement('li');
    li.className = 'empty-row';
    li.textContent = afT('no_resumes');
    resumeListEl.append(li);
    return;
  }
  for (const r of list) {
    const li = document.createElement('li');
    const title = document.createElement('input');
    title.type = 'text';
    title.maxLength = 100;
    title.value = r.title;
    title.title = afT('resume_title_hint');
    title.addEventListener('change', async () => {
      await afResumes.rename(r.id, title.value);
      flashStatus(afT('saved'));
    });
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = r.name + ' · ' + formatSize(r.size);
    const del = delButton(afT('del_resume'), async () => {
      if (!confirm(afT('confirm_delete', r.title))) return;
      await afResumes.remove(r.id);
      renderResumes();
    });
    li.append(title, meta, del);
    resumeListEl.append(li);
  }
}

$('addResume').addEventListener('click', () => resumeFileEl.click());
resumeFileEl.addEventListener('change', async () => {
  const file = resumeFileEl.files[0];
  resumeFileEl.value = '';
  if (!file) return;
  try {
    await afResumes.add(file);
    renderResumes();
  } catch (e) {
    alert(afT('add_file_failed', e.message));
  }
});

// ---------- отклики ----------

async function renderApps() {
  const apps = await afApps();
  $('appCount').textContent = String(apps.length);
  appRowsEl.textContent = '';
  if (!apps.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-row';
    empty.textContent = afT('empty');
    appRowsEl.append(empty);
    return;
  }
  for (const app of apps) {
    const row = document.createElement('div');
    row.className = 'app-row';

    const date = document.createElement('span');
    date.className = 'app-date';
    date.textContent = new Date(app.ts).toLocaleDateString(afLocale());

    const title = document.createElement('span');
    title.className = 'app-title';
    const link = document.createElement('a');
    link.href = app.url; // при сохранении проверено: только http(s)
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = app.title || app.host;
    const host = document.createElement('small');
    host.textContent = app.host;
    title.append(link, host);
    if (app.description) {
      const more = document.createElement('button');
      more.className = 'more';
      more.textContent = afT('description');
      more.title = afT('description_hint');
      more.addEventListener('click', () => showVacancy(app));
      title.append(more);
    }

    const resume = document.createElement('span');
    resume.className = 'app-resume';
    resume.textContent = app.resume || '—';

    const status = document.createElement('select');
    for (const [value, key] of Object.entries(AF_STATUSES)) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = afT(key);
      status.append(option);
    }
    status.value = app.status;
    status.addEventListener('change', async () => {
      const list = await afApps();
      const item = list.find((a) => a.id === app.id);
      if (item) item.status = status.value;
      await chrome.storage.local.set({ apps: list });
    });

    const del = delButton(afT('del_app'), async () => {
      await chrome.storage.local.set({ apps: (await afApps()).filter((a) => a.id !== app.id) });
    });

    row.append(date, title, resume, status, del);
    appRowsEl.append(row);
  }
}

// Сохранённый текст вакансии. Он пришёл с чужой страницы — показываем только как текст.
function showVacancy(app) {
  $('vacancyTitle').textContent = app.title || app.host;
  $('vacancyLink').textContent = app.url;
  $('vacancyLink').href = app.url;
  $('vacancyText').textContent = app.description;
  vacancyEl.showModal();
  vacancyEl.scrollTop = 0;
}
$('vacancyClose').addEventListener('click', () => vacancyEl.close());
// Клик по затемнению вокруг окна закрывает его.
vacancyEl.addEventListener('click', (e) => {
  if (e.target === vacancyEl) vacancyEl.close();
});

// Ячейки, начинающиеся с = + - @, в таблицах исполняются как формулы — обезвреживаем.
function csvCell(value) {
  let text = String(value == null ? '' : value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function download(name, type, content) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('exportApps').addEventListener('click', async () => {
  const rows = [['col_date', 'col_vacancy', 'csv_site', 'csv_link', 'resume', 'col_status'].map((key) => afT(key))];
  for (const a of await afApps()) {
    rows.push([new Date(a.ts).toISOString().slice(0, 10), a.title, a.host, a.url, a.resume, afT(AF_STATUSES[a.status])]);
  }
  download('form-autofill-applications.csv', 'text/csv', '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'));
});

// ---------- сайты с автозаполнением ----------

async function renderSites() {
  const { settings } = await chrome.storage.local.get('settings');
  const sites = afSiteList(settings);
  sitesEl.textContent = '';
  if (!sites.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = afT('no_sites');
    sitesEl.append(li);
    return;
  }
  for (const host of sites) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = host;
    const del = delButton(afT('del_site'), async () => {
      await afSetSite(host, false);
      await chrome.permissions.remove({ origins: ['https://' + host + '/*'] }).catch(() => {});
      renderSites();
    });
    li.append(name, del);
    sitesEl.append(li);
  }
}

// ---------- переключатели ----------

framesEl.addEventListener('change', async () => {
  if (framesEl.checked) {
    const granted = await chrome.permissions.request(ALL_HTTPS).catch(() => false);
    framesEl.checked = !!granted;
  } else {
    await chrome.permissions.remove(ALL_HTTPS).catch(() => {});
  }
});

syncEl.addEventListener('change', async () => {
  if (syncEl.checked) {
    const remote = await afSyncPull().catch(() => null);
    if (remote && remote.length && JSON.stringify(remote) !== JSON.stringify(readFields())) {
      const useRemote = confirm(afT('sync_confirm'));
      if (useRemote) render(remote);
    }
  }
  save();
});

overwriteEl.addEventListener('change', save);
// Язык меняется сразу: сохраняем и перерисовываем страницу уже на нём.
langEl.addEventListener('change', async () => {
  clearTimeout(saveTimer);
  await save();
  location.reload();
});
autoLogEl.addEventListener('change', save);

rowsEl.addEventListener('input', () => {
  updateCount();
  scheduleSave();
});

$('add').addEventListener('click', () => {
  if (rowsEl.children.length >= AF_MAX_FIELDS) return;
  addRow().querySelector('input').focus();
  updateCount();
});

$('reset').addEventListener('click', () => {
  if (!confirm(afT('reset_confirm'))) return;
  render(DEFAULT_FIELDS);
  save();
});

$('export').addEventListener('click', () => {
  download('form-autofill-fields.json', 'application/json', JSON.stringify(readFields(), null, 2));
});

$('import').addEventListener('click', () => fileEl.click());
fileEl.addEventListener('change', async () => {
  const file = fileEl.files[0];
  fileEl.value = '';
  if (!file) return;
  try {
    if (file.size > 1024 * 1024) throw new Error(afT('err_file_1mb'));
    render(afCleanFields(JSON.parse(await file.text())));
    save();
  } catch (e) {
    alert(afT('import_failed', e.message));
  }
});

// Изменения из попапа, с другого устройства или из другой вкладки настроек.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings) renderSites();
  if (changes.apps) renderApps();
  if (changes.fields && Array.isArray(changes.fields.newValue)) {
    const incoming = afCleanFields(changes.fields.newValue);
    if (JSON.stringify(incoming) !== JSON.stringify(readFields())) render(incoming);
  }
});

(async () => {
  await afI18n();
  afApplyI18n();
  const data = await chrome.storage.local.get(['fields', 'settings']);
  const settings = data.settings || {};
  const auto = document.createElement('option');
  auto.value = '';
  auto.textContent = afT('lang_auto');
  langEl.append(auto);
  for (const [code, name] of Object.entries(AF_LANGS)) {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = name; // название языка — на нём самом
    langEl.append(option);
  }
  langEl.value = Object.hasOwn(AF_LANGS, settings.lang) ? settings.lang : '';
  overwriteEl.checked = !!settings.overwrite;
  syncEl.checked = !!settings.sync;
  autoLogEl.checked = settings.autoLog !== false;
  framesEl.checked = await chrome.permissions.contains(ALL_HTTPS);
  if (Array.isArray(data.fields)) {
    const fields = afCleanFields(data.fields);
    // Вышли новые стандартные поля — добавляем те, которых у пользователя ещё нет.
    if ((Number(settings.defaultsVersion) || 1) < DEFAULTS_VERSION) {
      const have = new Set(fields.map((f) => f.label.trim().toLowerCase()));
      for (const d of DEFAULT_FIELDS) {
        if (!have.has(d.label.toLowerCase())) fields.push({ ...d });
      }
      render(fields);
      save();
    } else {
      render(fields);
    }
  } else {
    render(DEFAULT_FIELDS);
    save();
  }
  renderSites();
  renderResumes();
  renderApps();
})();
