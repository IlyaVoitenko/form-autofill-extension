// Собирает копию расширения для тестов.
//
// Зачем копия, а не сама папка проекта:
//   1. В боевом манифесте нет постоянного доступа к сайтам — он появляется по клику
//      на значок (activeTab) или после системного запроса. Ни то, ни другое автотест
//      нажать не может, поэтому тестовой копии доступ к сайтам выдаётся сразу.
//   2. В браузер попадают только файлы расширения, без node_modules и самих тестов.
//   3. Язык интерфейса закреплён: тесты ищут кнопки по русским названиям и не должны
//      зависеть от языка браузера на машине, где они запущены. Другие языки проверяются
//      отдельно, через выбор языка в настройках (i18n.spec.js).
//
// Всё остальное — тот же код, байт в байт.
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const BUILD_DIR = path.join(ROOT, 'tests/.build/extension');

const EXTENSION_FILE = /\.(js|html|css)$/;
const NOT_EXTENSION = new Set(['playwright.config.js']);
export const TEST_LANG = 'ru';

export async function buildExtension() {
  await rm(BUILD_DIR, { recursive: true, force: true });
  await mkdir(BUILD_DIR, { recursive: true });

  for (const entry of await readdir(ROOT, { withFileTypes: true })) {
    if (!entry.isFile() || !EXTENSION_FILE.test(entry.name) || NOT_EXTENSION.has(entry.name)) continue;
    await cp(path.join(ROOT, entry.name), path.join(BUILD_DIR, entry.name));
  }
  await cp(path.join(ROOT, 'icons'), path.join(BUILD_DIR, 'icons'), { recursive: true });
  await cp(path.join(ROOT, '_locales'), path.join(BUILD_DIR, '_locales'), { recursive: true });

  const i18n = await readFile(path.join(ROOT, 'i18n.js'), 'utf8');
  const pinned = i18n.replace("const AF_FORCED_LANG = '';", `const AF_FORCED_LANG = '${TEST_LANG}';`);
  if (pinned === i18n) throw new Error('i18n.js: не найдена строка AF_FORCED_LANG');
  await writeFile(path.join(BUILD_DIR, 'i18n.js'), pinned);

  const manifest = JSON.parse(await readFile(path.join(ROOT, 'manifest.json'), 'utf8'));
  manifest.host_permissions = ['http://*/*', 'https://*/*'];
  await writeFile(path.join(BUILD_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return BUILD_DIR;
}
