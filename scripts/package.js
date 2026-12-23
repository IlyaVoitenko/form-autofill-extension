// Собирает архив для Chrome Web Store: dist/form-autofill-<версия>.zip.
// Запуск: npm run package
//
// В архив попадают только файлы расширения — без тестов, node_modules, README и видео.
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyExtension, extensionFiles, ROOT } from './extension-files.js';

export async function buildPackage() {
  const manifest = JSON.parse(await readFile(path.join(ROOT, 'manifest.json'), 'utf8'));
  const dist = path.join(ROOT, 'dist');
  const zip = path.join(dist, `form-autofill-${manifest.version}.zip`);
  const stage = await mkdtemp(path.join(os.tmpdir(), 'form-autofill-'));
  try {
    await copyExtension(stage);
    await mkdir(dist, { recursive: true });
    await rm(zip, { force: true });
    // -X: без лишних атрибутов файловой системы; manifest.json лежит в корне архива.
    execFileSync('zip', ['-X', '-q', '-r', zip, ...(await extensionFiles())], { cwd: stage });
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
  return zip;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const zip = await buildPackage();
  const files = await extensionFiles();
  const { size } = await stat(zip);
  console.log(`${path.relative(ROOT, zip)} — файлов: ${files.length}, ${(size / 1024).toFixed(0)} КБ`);
}
