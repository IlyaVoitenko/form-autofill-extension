// Фикстуры — общая подготовка, которую Playwright выполняет перед тестом и убирает после.
// Тест просто называет в параметрах то, что ему нужно:
//
//   test('…', async ({ page, extension }) => { … });
//
// Импортируйте test и expect отсюда, а не из '@playwright/test'.
import { test as base, chromium, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { BUILD_DIR, ROOT } from './build-extension.js';
import { Extension } from './extension.js';

const SITES_DIR = path.join(ROOT, 'tests/e2e/sites');

/**
 * Тестовые сайты. Любой адрес вида https://что-угодно.test/файл.html отдаёт файл
 * из tests/e2e/sites. Запросы перехватываются внутри браузера: не нужен ни сервер,
 * ни сертификаты, ни интернет, а у страниц при этом настоящие https-адреса и разные домены.
 */
async function serveTestSites(context) {
  await context.route(/^https?:\/\/[a-z0-9.-]+\.test\//, async (route) => {
    const file = path.basename(new URL(route.request().url()).pathname);
    try {
      await route.fulfill({ contentType: 'text/html; charset=utf-8', body: await readFile(path.join(SITES_DIR, file)) });
    } catch {
      await route.fulfill({ status: 404, contentType: 'text/plain', body: 'Нет такой тестовой страницы: ' + file });
    }
  });
}

/**
 * Вкладка настроек, которую расширение открывает само сразу после установки.
 * Браузер может открыть её новой вкладкой, а может занять уже открытую пустую,
 * поэтому ждём не событие «новая вкладка», а появление нужного адреса.
 */
export async function firstRunPage(context) {
  const find = () => context.pages().find((page) => page.url().endsWith('/options.html'));
  await expect.poll(find, 'расширение открыло настройки после установки').toBeTruthy();
  return find();
}

export const test = base.extend({
  // Заменяем стандартный context: расширения работают только в «постоянном» профиле.
  // Пустая строка вместо пути — временный профиль, свой у каждого теста.
  context: async ({ headless }, use) => {
    const context = await chromium.launchPersistentContext('', {
      // Сборка Chromium, в которой расширения работают и без окна.
      channel: 'chromium',
      headless,
      // Даты на страницах не должны зависеть от часового пояса машины.
      timezoneId: 'UTC',
      args: [`--disable-extensions-except=${BUILD_DIR}`, `--load-extension=${BUILD_DIR}`],
    });
    await serveTestSites(context);
    await use(context);
    await context.close();
  },

  /**
   * Установленное расширение в исходном состоянии: стандартные поля, значения пустые.
   *
   * При установке расширение само открывает настройки и записывает стандартные поля.
   * Дожидаемся этого и закрываем вкладку — иначе запись могла бы затереть данные,
   * которые тест положит в хранилище.
   */
  extension: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const extension = new Extension(context, new URL(worker.url()).host);

    const firstRun = await firstRunPage(context);
    await expect.poll(async () => (await extension.readStorage()).settings?.defaultsVersion).toBeTruthy();
    await firstRun.close();

    await use(extension);
  },
});

export { expect };
