// Файлы расширения — обычные браузерные скрипты: без import/export, функции лежат
// в глобальной области. Чтобы проверить их в Node и не переписывать ради тестов,
// запускаем их в отдельном контексте (node:vm) с поддельным chrome.* вместо браузера.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * Загружает скрипты расширения в чистый контекст и возвращает их функции.
 * Каждый вызов — новый контекст: тесты не делят между собой никакого состояния.
 *
 * @param {object} options
 * @param {string[]} options.files   какие файлы загрузить, по порядку
 * @param {string[]} options.expose  какие имена из них вернуть
 * @param {object}   [options.chrome] поддельный chrome.*
 * @param {string}   [options.lang]   язык текстов; по умолчанию русский
 */
export function loadExtension({ files, expose, chrome = {}, lang = 'ru' }) {
  const context = vm.createContext({
    chrome,
    // Встроенные объекты (Date, JSON, Map…) у контекста свои. Web-API — нет, их передаём.
    URL,
    crypto: globalThis.crypto,
    btoa,
    atob,
  });
  // Тексты ошибок и статусов берутся из переводов. В браузере их загружает afI18n(),
  // здесь кладём готовый словарь сразу — без сети и без ожидания.
  if (!files.includes('i18n.js')) {
    vm.runInContext(readFileSync(path.join(ROOT, 'i18n.js'), 'utf8'), context, { filename: 'i18n.js' });
    vm.runInContext(`afMessages = ${JSON.stringify(messages(lang))}; afLang = ${JSON.stringify(lang)};`, context);
  }
  for (const file of files) {
    vm.runInContext(readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
  }
  // const и function верхнего уровня не становятся свойствами контекста — достаём выражением.
  return vm.runInContext(`({ ${expose.join(', ')} })`, context);
}

/** Словарь «ключ → текст» для языка, как его собирает afReadMessages(). */
export function messages(lang) {
  const raw = JSON.parse(readFileSync(path.join(ROOT, '_locales', lang, 'messages.json'), 'utf8'));
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, value.message]));
}

/**
 * Объекты из vm-контекста имеют «чужие» прототипы, и assert.deepStrictEqual считает
 * их не равными обычным. Перегоняем через JSON, чтобы сравнивать только данные.
 */
export const plain = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
