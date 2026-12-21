// Доверенная часть (попап и фоновый скрипт): читает настройки и решает,
// какие значения отдать странице. Сама страница к хранилищу доступа не имеет.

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

async function triggerFill(tabId) {
  const { fields, settings, defs } = await afLoad();
  if (!defs.some((d) => d.hasValue)) return { count: 0, labels: [] };

  const target = { tabId, allFrames: true };
  await chrome.scripting.executeScript({ target, files: ['content.js'] });
  const scans = await chrome.scripting.executeScript({
    target,
    func: (d, o) => (window.__formAutofill ? window.__formAutofill.scan(d, o) : []),
    args: [defs, { overwrite: !!settings.overwrite }],
  });

  let count = 0;
  const filled = new Set();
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
  const labels = [...filled].map((i) => (fields[i] ? String(fields[i].label || '') : '')).filter(Boolean);
  return { count, labels };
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
  const current = settings && typeof settings === 'object' ? settings : {};
  const sites = afSiteList(current).filter((h) => h !== host);
  if (enabled) sites.push(host);
  await chrome.storage.local.set({ settings: { ...current, autoSites: sites } });
}
