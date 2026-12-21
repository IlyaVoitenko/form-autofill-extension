import { PROFILE, SITE } from './support/data.js';
import { expect, test } from './support/fixtures.js';

test.describe('Скрытые поля', () => {
  test.beforeEach(async ({ extension, page }) => {
    await extension.setProfile(PROFILE);
    await page.goto(SITE.traps);
  });

  test('заполняется только поле, которое человек видит', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);

    await popup.fill();

    // В результате названо одно поле — значит, остальные расширение не тронуло.
    await expect(popup.result).toHaveText('Заполнено — Email');
    await expect(page.getByLabel('Email')).toHaveValue('ada@example.com');
  });

  test('ни одна ловушка не получает данных', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.fill();
    await expect(page.getByLabel('Email')).toHaveValue('ada@example.com');

    const traps = page.locator('[data-trap]');
    // Защита от теста, который ничего не проверяет: ловушки на странице действительно есть.
    await expect(traps).toHaveCount(13);
    for (const trap of await traps.all()) {
      await expect.soft(trap, await trap.getAttribute('data-trap')).toHaveValue('');
    }
  });

  test('форма в крошечном встроенном фрейме не заполняется', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.fill();
    await expect(page.getByLabel('Email')).toHaveValue('ada@example.com');

    await expect(page.frameLocator('[title="tiny"]').getByLabel('First name')).toHaveValue('');
  });
});

test.describe('Что получает страница', () => {
  test('значения уходят только для полей, которые есть в форме', async ({ extension, page }) => {
    await extension.setProfile(PROFILE);
    await page.goto(SITE.traps);
    const worker = await extension.worker();

    // Шпион: подменяем вызов, которым расширение передаёт данные на страницу,
    // записываем всё переданное и вызываем настоящий. Поведение не меняется.
    const sent = await worker.evaluate(async (url) => {
      const log = [];
      const original = chrome.scripting.executeScript;
      chrome.scripting.executeScript = (injection) => {
        if (injection.args) log.push(JSON.stringify(injection.args));
        return original.call(chrome.scripting, injection);
      };
      try {
        const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
        await triggerFill(tab.id);
      } finally {
        chrome.scripting.executeScript = original;
      }
      return log;
    }, page.url());

    const [scan, fill] = sent;
    // Шаг 1: на страницу уходят названия и ключевые слова — и ни одного значения.
    expect(scan).toContain('"label":"Email"');
    for (const value of Object.values(PROFILE)) expect.soft(scan).not.toContain(value.split(' | ')[0]);
    // Шаг 2: значение только того поля, которое нашлось и видно.
    expect(fill).toContain('ada@example.com');
    for (const hidden of ['+380 50 123 45 67', 'Lovelace', '1 Example Street', '01001', '@ada_example']) {
      expect.soft(fill).not.toContain(hidden);
    }
    expect(sent).toHaveLength(2);
  });

  test('скрипт на странице не может прочитать хранилище расширения', async ({ extension, page }) => {
    await extension.setProfile(PROFILE);
    await page.goto(SITE.application);

    const attempt = await extension.readStorageFromPage(page);

    expect(attempt).toEqual({ ok: false, error: 'Access to storage is not allowed from this context.' });
  });
});

test.describe('Запросы данных со страницы', () => {
  test.beforeEach(async ({ extension }) => {
    await extension.setProfile(PROFILE);
    await extension.setSettings({ autoSites: ['jobs.test'] });
    await extension.expectAutoFillSites(['jobs.test']);
  });

  test('сайт из списка автозаполнения получает описания полей без значений', async ({ extension, page }) => {
    await page.goto(SITE.plain);

    const reply = await extension.sendMessageFromPage(page, { type: 'af-defs' });

    expect(reply.defs.find((d) => d.label === 'Email')).toEqual({
      label: 'Email',
      keywords: expect.stringContaining('e-mail'),
      hasValue: true,
    });
    expect(JSON.stringify(reply)).not.toContain('ada@example.com');
  });

  test('значения отдаются только по номерам существующих полей', async ({ extension, page }) => {
    await page.goto(SITE.plain);

    const reply = await extension.sendMessageFromPage(page, { type: 'af-values', need: [3, -1, 9999, 'x', null] });

    // 3 — номер поля Email в стандартном наборе.
    expect(reply).toEqual({ values: { 3: ['ada@example.com'] }, labels: { 3: 'Email' } });
  });

  test('сайту не из списка не отвечают', async ({ extension, page }) => {
    await page.goto('https://other.test/plain.html');

    expect(await extension.sendMessageFromPage(page, { type: 'af-defs' })).toBeNull();
    expect(await extension.sendMessageFromPage(page, { type: 'af-values', need: [3] })).toBeNull();
  });

  test('незашифрованной версии разрешённого сайта не отвечают', async ({ extension, page }) => {
    await page.goto('http://jobs.test/plain.html');

    expect(await extension.sendMessageFromPage(page, { type: 'af-values', need: [3] })).toBeNull();
  });

  test('неизвестные сообщения остаются без ответа', async ({ extension, page }) => {
    await page.goto(SITE.plain);

    expect(await extension.sendMessageFromPage(page, { type: 'give-me-everything' })).toBeNull();
  });
});
