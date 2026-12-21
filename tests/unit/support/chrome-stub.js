// Минимальная подделка chrome.* — ровно то, чем пользуется проверяемый код.
// Правило: подделка должна вести себя как настоящий API в тех местах, которые важны
// тесту (get возвращает копии, remove удаляет ключи), и не изображать ничего сверх того.

/** Хранилище в памяти с интерфейсом chrome.storage.local / chrome.storage.sync. */
export function fakeStorageArea(initial = {}) {
  const data = new Map(Object.entries(structuredClone(initial)));
  return {
    async get(keys) {
      const names = keys == null ? [...data.keys()] : typeof keys === 'string' ? [keys] : keys;
      const out = {};
      for (const name of names) {
        if (data.has(name)) out[name] = structuredClone(data.get(name));
      }
      return out;
    },
    async set(items) {
      for (const [name, value] of Object.entries(items)) data.set(name, structuredClone(value));
    },
    async remove(keys) {
      for (const name of [].concat(keys)) data.delete(name);
    },
    /** Только для тестов: что сейчас лежит в хранилище. */
    dump() {
      return Object.fromEntries([...data].map(([k, v]) => [k, structuredClone(v)]));
    },
  };
}

/**
 * @param {object} [options]
 * @param {object} [options.local]   начальное содержимое chrome.storage.local
 * @param {object} [options.sync]    начальное содержимое chrome.storage.sync
 * @param {string[]} [options.granted] origins, на которые «выдан» доступ
 */
export function fakeChrome({ local = {}, sync = {}, granted = [] } = {}) {
  return {
    storage: { local: fakeStorageArea(local), sync: fakeStorageArea(sync) },
    permissions: {
      async contains({ origins }) {
        return origins.every((origin) => granted.includes(origin));
      },
    },
  };
}
