// Доверенная часть (попап, настройки и фоновый скрипт): читает данные и решает,
// что отдать странице. Сама страница к хранилищу доступа не имеет.

const AF_MAX_FIELDS = 200;
const AF_MAX_LEN = 2000;

// Импорт, синхронизация и старые данные — всё проходит через эту чистку.
function afCleanFields(list) {
  if (!Array.isArray(list)) throw new Error('Ожидался список полей');
  return list
    .filter((f) => f && typeof f === 'object')
    .slice(0, AF_MAX_FIELDS)
    .map((f) => ({
      label: String(f.label || '').slice(0, 200),
      value: String(f.value || '').slice(0, AF_MAX_LEN),
      keywords: String(f.keywords || '').slice(0, AF_MAX_LEN),
    }));
}

function afValues(field, fields) {
  const byLabel = new Map(fields.map((f) => [String(f.label || '').trim().toLowerCase(), f]));
  const text = String(field.value || '')
    .replace(/\{([^}]+)\}/g, (whole, name) => {
      const ref = byLabel.get(name.trim().toLowerCase());
      return ref && ref !== field ? String(ref.value || '').split('|')[0].trim() : whole;
    })
    .replace(/\s+/g, ' ')
    .trim();
  return text
    .split('|')
    .map((v) => v.trim())
    .filter(Boolean);
}

async function afLoad() {
  const data = await chrome.storage.local.get(['fields', 'settings']);
  const fields = Array.isArray(data.fields) ? data.fields : [];
  const settings = data.settings && typeof data.settings === 'object' ? data.settings : {};
  // defs уходят на страницу: в них нет значений, только названия и ключевые слова.
  const defs = fields.map((f) => ({
    label: String(f.label || ''),
    keywords: String(f.keywords || ''),
    hasValue: afValues(f, fields).length > 0,
  }));
  return { fields, settings, defs };
}

async function afPatchSettings(patch) {
  const { settings } = await chrome.storage.local.get('settings');
  const current = settings && typeof settings === 'object' ? settings : {};
  await chrome.storage.local.set({ settings: { ...current, ...patch } });
}

// Значения только для тех полей, которые страница реально показала.
function afPick(fields, need) {
  const values = {};
  const labels = {};
  if (!Array.isArray(need)) return { values, labels };
  for (const i of need.slice(0, 300)) {
    if (!Number.isInteger(i) || i < 0 || i >= fields.length) continue;
    const v = afValues(fields[i], fields);
    if (v.length) {
      values[i] = v;
      labels[i] = String(fields[i].label || '');
    }
  }
  return { values, labels };
}

// Файл резюме уходит на страницу, только если на ней нашлось поле для резюме.
async function afAttachResume(tabId, resumeId) {
  const found = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => (window.__formAutofill ? window.__formAutofill.findResume() : false),
  });
  const hit = found.filter((r) => r.result === true).sort((a, b) => a.frameId - b.frameId)[0];
  if (!hit) return null;
  const record = await afResumes.get(resumeId);
  if (!record) return null;
  const [r] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [hit.frameId] },
    func: (file) => (window.__formAutofill ? window.__formAutofill.attach(file) : false),
    args: [{ name: record.name, type: record.type, b64: afB64(record.data) }],
  });
  return r && r.result === true ? record.title : null;
}

// ---------- поля, оставшиеся пустыми ----------

const AF_MAX_MISSING = 8;
const afKey = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

// Список приходит со страницы, то есть от недоверенного кода: проверяем каждое свойство.
function afCleanMissing(frameId, list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const m of list.slice(0, AF_MAX_MISSING)) {
    if (!m || typeof m !== 'object' || !Number.isInteger(m.id) || m.id < 0) continue;
    const label = String(m.label || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!label) continue;
    out.push({
      frameId,
      id: m.id,
      index: Number.isInteger(m.index) && m.index >= 0 ? m.index : null,
      label,
      keywords: (Array.isArray(m.keywords) ? m.keywords : [])
        .slice(0, 4)
        .map((k) => afKey(k).slice(0, 40))
        .filter((k) => k.length >= 3),
    });
  }
  return out;
}

// Ключевые слова для нового поля. Слова, по которым уже находится другое поле,
// отбрасываем: иначе новое поле перехватывало бы чужие формы.
function afNewKeywords(keywords, label, fields) {
  const taken = new Set();
  for (const f of fields) {
    taken.add(afKey(f.label));
    for (const k of String(f.keywords || '').split(/[,\n]/)) taken.add(afKey(k.replace(/^\s*-/, '')));
  }
  const own = afKey(label);
  return [...new Set((Array.isArray(keywords) ? keywords : []).map(afKey))].filter((k) => k && k !== own && !taken.has(k));
}

// Запоминает значение, вписанное в окне расширения: в существующее поле с таким
// названием либо в новое. Возвращает обновлённый список и номер поля в нём.
async function afRemember(item, value) {
  const text = String(value || '').trim().slice(0, AF_MAX_LEN);
  if (!text) throw new Error('впишите значение');
  const label = String((item && item.label) || '').trim().slice(0, 200);
  if (!label) throw new Error('у поля нет названия');
  const data = await chrome.storage.local.get('fields');
  const fields = afCleanFields(Array.isArray(data.fields) ? data.fields : []);
  const same = (f) => f.label.trim().toLowerCase() === label.toLowerCase();
  let index = Number.isInteger(item.index) && fields[item.index] && same(fields[item.index]) ? item.index : fields.findIndex(same);
  if (index >= 0) {
    fields[index].value = text;
  } else {
    if (fields.length >= AF_MAX_FIELDS) throw new Error('слишком много полей');
    fields.push({ label, value: text, keywords: afNewKeywords(item.keywords, label, fields).join(', ') });
    index = fields.length - 1;
  }
  await chrome.storage.local.set({ fields });
  return { fields, index };
}

// Вписывает только что сохранённое значение в поле на странице.
async function afFillMissing(tabId, item, values) {
  const [r] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [item.frameId] },
    func: (id, v) => (window.__formAutofill ? window.__formAutofill.fillMissing(id, v) : false),
    args: [item.id, values],
  });
  return !!(r && r.result === true);
}

// opts.resumeId: id резюме, '' — не прикреплять; не задан — берётся выбранное в попапе.
// opts.missing: вернуть ещё и список полей, оставшихся пустыми (нужен только окну расширения).
async function triggerFill(tabId, opts) {
  const { fields, settings, defs } = await afLoad();
  const resumeId = opts && typeof opts.resumeId === 'string' ? opts.resumeId : settings.resumeId || '';
  const wantMissing = !!(opts && opts.missing);
  const hasValues = defs.some((d) => d.hasValue);
  const empty = { count: 0, labels: [], resume: null, missing: [] };
  if (!hasValues && !resumeId && !wantMissing) return empty;

  const target = { tabId, allFrames: true };
  await chrome.scripting.executeScript({ target, files: ['content.js'] });

  let count = 0;
  const filled = new Set();
  if (hasValues || wantMissing) {
    const scans = await chrome.scripting.executeScript({
      target,
      func: (d, o) => (window.__formAutofill ? window.__formAutofill.scan(d, o) : []),
      args: [defs, { overwrite: !!settings.overwrite }],
    });
    for (const s of scans) {
      const { values } = afPick(fields, s.result);
      if (!Object.keys(values).length) continue;
      try {
        const [r] = await chrome.scripting.executeScript({
          target: { tabId, frameIds: [s.frameId] },
          func: (v) => (window.__formAutofill ? window.__formAutofill.fill(v) : { count: 0, done: [] }),
          args: [values],
        });
        const res = (r && r.result) || {};
        count += Number(res.count) || 0;
        for (const i of Array.isArray(res.done) ? res.done : []) filled.add(i);
      } catch (e) {
        // Фрейм успел перезагрузиться — пропускаем.
      }
    }
  }

  let missing = [];
  if (wantMissing) {
    try {
      const found = await chrome.scripting.executeScript({
        target,
        func: () => (window.__formAutofill ? window.__formAutofill.unfilled() : []),
      });
      for (const f of found.sort((a, b) => a.frameId - b.frameId)) missing.push(...afCleanMissing(f.frameId, f.result));
      missing = missing.slice(0, AF_MAX_MISSING);
    } catch (e) {
      missing = [];
    }
  }

  let resume = null;
  if (resumeId) {
    try {
      resume = await afAttachResume(tabId, resumeId);
    } catch (e) {
      resume = null;
    }
  }
  const labels = [...filled].map((i) => (fields[i] ? String(fields[i].label || '') : '')).filter(Boolean);
  return { count, labels, resume, missing };
}

function afResultText(result) {
  const parts = [];
  if (result.count) parts.push('заполнено — ' + result.labels.join(', '));
  if (result.resume) parts.push('прикреплено резюме «' + result.resume + '»');
  return parts.join('; ');
}

// ---------- сайты с автозаполнением ----------

const AF_HOST_RE = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i;

function afSiteList(settings) {
  const list = settings && Array.isArray(settings.autoSites) ? settings.autoSites : [];
  return [...new Set(list.filter((h) => typeof h === 'string' && AF_HOST_RE.test(h)))].slice(0, 200);
}

// Хост считается разрешённым, только если он есть в списке И браузер выдал на него право.
async function afAllowedSites() {
  const { settings } = await chrome.storage.local.get('settings');
  const out = [];
  for (const host of afSiteList(settings)) {
    if (await chrome.permissions.contains({ origins: ['https://' + host + '/*'] })) out.push(host);
  }
  return out;
}

async function afSetSite(host, enabled) {
  if (!AF_HOST_RE.test(host)) return;
  const { settings } = await chrome.storage.local.get('settings');
  const sites = afSiteList(settings).filter((h) => h !== host);
  if (enabled) sites.push(host);
  await afPatchSettings({ autoSites: sites });
}

// ---------- отклики ----------

const AF_MAX_APPS = 500;
const AF_STATUSES = { sent: 'Отправлено', interview: 'Интервью', offer: 'Оффер', rejected: 'Отказ' };

function afCleanApps(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((a) => a && typeof a === 'object' && /^https?:\/\//.test(String(a.url || '')))
    .slice(0, AF_MAX_APPS)
    .map((a) => ({
      id: String(a.id || '').slice(0, 64),
      ts: Number(a.ts) || 0,
      title: String(a.title || '').slice(0, 200),
      url: String(a.url).slice(0, 500),
      host: String(a.host || '').slice(0, 200),
      resume: String(a.resume || '').slice(0, 100),
      status: Object.hasOwn(AF_STATUSES, a.status) ? a.status : 'sent',
    }));
}

async function afApps() {
  const { apps } = await chrome.storage.local.get('apps');
  return afCleanApps(apps);
}

// Адрес сохраняется без параметров и якоря: в них бывают личные токены.
async function afLogApp(tab, resumeTitle) {
  const url = new URL(tab.url);
  if (!/^https?:$/.test(url.protocol)) throw new Error('служебная страница');
  const clean = url.origin + url.pathname;
  const apps = (await afApps()).filter((a) => a.url !== clean);
  apps.unshift({
    id: crypto.randomUUID(),
    ts: Date.now(),
    title: String(tab.title || url.hostname).slice(0, 200),
    url: clean,
    host: url.hostname,
    resume: String(resumeTitle || '').slice(0, 100),
    status: 'sent',
  });
  await chrome.storage.local.set({ apps: apps.slice(0, AF_MAX_APPS) });
}
