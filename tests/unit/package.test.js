// Архив для магазина расширений: в нём всё нужное и ничего лишнего.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { before, describe, it } from 'node:test';
import { extensionFiles, ROOT } from '../../scripts/extension-files.js';
import { buildPackage } from '../../scripts/package.js';

describe('архив для Chrome Web Store', () => {
  let zip;
  let inside;

  before(async () => {
    zip = await buildPackage();
    inside = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n').sort();
  });

  it('называется по версии из манифеста', () => {
    const { version } = JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
    assert.equal(path.basename(zip), `form-autofill-${version}.zip`);
  });

  it('manifest.json лежит в корне архива', () => {
    assert.ok(inside.includes('manifest.json'));
  });

  it('содержит ровно файлы расширения', async () => {
    assert.deepEqual(inside, await extensionFiles());
  });

  it('содержит всё, на что ссылаются манифест и страницы', () => {
    const manifest = JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
    const needed = new Set([
      manifest.action.default_popup,
      manifest.options_ui.page,
      manifest.background.service_worker,
      ...Object.values(manifest.icons),
      `_locales/${manifest.default_locale}/messages.json`,
    ]);
    for (const page of ['popup.html', 'options.html']) {
      const html = readFileSync(path.join(ROOT, page), 'utf8');
      for (const [, file] of html.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css))"/g)) needed.add(file);
    }
    const worker = readFileSync(path.join(ROOT, manifest.background.service_worker), 'utf8');
    for (const [, list] of worker.matchAll(/importScripts\(([^)]*)\)/g)) {
      for (const [, file] of list.matchAll(/'([^']+)'/g)) needed.add(file);
    }
    // Скрипты, которые расширение подключает на страницы сайтов.
    for (const [, file] of worker.matchAll(/'((?:content|auto)\.js)'/g)) needed.add(file);

    const missing = [...needed].filter((file) => !inside.includes(file));
    assert.deepEqual(missing, []);
  });

  it('не содержит тестов, зависимостей, документации и скрытых файлов', () => {
    const extra = inside.filter((file) => /^(tests|node_modules|docs|scripts|store|dist)\/|\.md$|package(-lock)?\.json$|playwright|(^|\/)\./.test(file));
    assert.deepEqual(extra, []);
  });
});
