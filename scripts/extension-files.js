// Какие файлы проекта — само расширение. Один список на всё: по нему собирается
// и архив для магазина, и копия для тестов, так что проверяется ровно то, что публикуется.
import { cp, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CODE = /\.(js|html|css)$/;
const NOT_EXTENSION = new Set(['playwright.config.js']);
const FOLDERS = ['icons', '_locales'];

/** Пути файлов расширения относительно корня проекта, по алфавиту. */
export async function extensionFiles() {
  const files = ['manifest.json'];
  for (const entry of await readdir(ROOT, { withFileTypes: true })) {
    if (entry.isFile() && CODE.test(entry.name) && !NOT_EXTENSION.has(entry.name)) files.push(entry.name);
  }
  for (const folder of FOLDERS) {
    for (const entry of await readdir(path.join(ROOT, folder), { withFileTypes: true, recursive: true })) {
      // Служебные файлы вроде .DS_Store в расширение не попадают.
      if (entry.isFile() && !entry.name.startsWith('.')) {
        files.push(path.relative(ROOT, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
      }
    }
  }
  return files.sort();
}

/** Копирует расширение в папку dest (она должна быть пустой или не существовать). */
export async function copyExtension(dest) {
  for (const file of await extensionFiles()) {
    await mkdir(path.dirname(path.join(dest, file)), { recursive: true });
    await cp(path.join(ROOT, file), path.join(dest, file));
  }
}
