// Синхронизация списка полей через аккаунт браузера (chrome.storage.sync).
// Синхронизируются только поля. Резюме, отклики и список сайтов остаются на устройстве.
const AF_SYNC_CHUNK = 1800; // с запасом под лимит 8 КБ на запись
const AF_SYNC_MAX_CHUNKS = 40;

async function afSyncPush(fields) {
  const json = JSON.stringify(afCleanFields(fields));
  const parts = [];
  for (let i = 0; i < json.length; i += AF_SYNC_CHUNK) parts.push(json.slice(i, i + AF_SYNC_CHUNK));
  if (parts.length > AF_SYNC_MAX_CHUNKS) throw new Error('слишком много данных для синхронизации');
  const { af_meta } = await chrome.storage.sync.get('af_meta');
  const oldCount = af_meta && Number.isInteger(af_meta.n) ? af_meta.n : 0;
  const data = { af_meta: { n: parts.length, ts: Date.now() } };
  parts.forEach((part, i) => {
    data['af_' + i] = part;
  });
  await chrome.storage.sync.set(data);
  const extra = [];
  for (let i = parts.length; i < oldCount && i < 200; i++) extra.push('af_' + i);
  if (extra.length) await chrome.storage.sync.remove(extra);
}

// Данные из аккаунта считаем недоверенными: проверяем и чистим.
async function afSyncPull() {
  const { af_meta } = await chrome.storage.sync.get('af_meta');
  if (!af_meta || !Number.isInteger(af_meta.n) || af_meta.n < 1 || af_meta.n > AF_SYNC_MAX_CHUNKS) return null;
  const keys = Array.from({ length: af_meta.n }, (_, i) => 'af_' + i);
  const data = await chrome.storage.sync.get(keys);
  let json = '';
  for (const key of keys) {
    if (typeof data[key] !== 'string') return null;
    json += data[key];
  }
  try {
    return afCleanFields(JSON.parse(json));
  } catch (e) {
    return null;
  }
}
