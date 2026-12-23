// Язык интерфейса. Тестовая сборка закреплена на русском (см. build-extension.js),
// а остальные языки включаются так же, как это делает человек: выбором в настройках.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './support/build-extension.js';
import { PROFILE, SITE } from './support/data.js';
import { expect, test } from './support/fixtures.js';

const LOCALES = readdirSync(path.join(ROOT, '_locales')).sort();
const messages = (lang) => {
  const raw = JSON.parse(readFileSync(path.join(ROOT, '_locales', lang, 'messages.json'), 'utf8'));
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, value.message]));
};

test.describe('Выбор языка в настройках', () => {
  test('страница сразу переключается на выбранный язык и запоминает его', async ({ extension }) => {
    const options = await extension.openOptions();
    const page = options.page;
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ваши данные для форм');

    await page.getByLabel('Язык интерфейса').selectOption({ label: 'English' });

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your details for forms');
    await expect(page.getByRole('button', { name: 'Add field' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page).toHaveTitle('Form Autofill — settings');
    expect((await extension.readStorage()).settings.lang).toBe('en');
  });

  test('смена языка не теряет введённые значения', async ({ extension }) => {
    const options = await extension.openOptions();
    await options.setValue('First name', 'Ada');

    // Меняем язык сразу, не дожидаясь отложенного сохранения поля.
    await options.page.getByLabel('Язык интерфейса').selectOption({ label: 'Deutsch' });

    await expect(options.page.getByRole('heading', { level: 1 })).toHaveText('Ihre Daten für Formulare');
    // Атрибут lang нужен программам чтения с экрана, чтобы выбрать произношение.
    await expect(options.page.locator('html')).toHaveAttribute('lang', 'de');
    const { fields } = await extension.readStorage();
    expect(fields.find((f) => f.label === 'First name').value).toBe('Ada');
  });

  test('«Автоматически» возвращает язык по умолчанию', async ({ extension }) => {
    await extension.setSettings({ lang: 'fr' });
    const options = await extension.openOptions();
    await expect(options.page.getByRole('heading', { level: 1 })).toHaveText('Vos données pour les formulaires');

    await options.page.getByLabel('Langue').selectOption('');

    await expect(options.page.getByRole('heading', { level: 1 })).toHaveText('Ваши данные для форм');
    expect((await extension.readStorage()).settings.lang).toBe('');
  });

  test('неизвестный язык в настройках не ломает интерфейс', async ({ extension }) => {
    await extension.setSettings({ lang: '../../evil' });

    const options = await extension.openOptions();

    await expect(options.page.getByRole('heading', { level: 1 })).toHaveText('Ваши данные для форм');
  });
});

test.describe('Выбранный язык действует везде', () => {
  test.beforeEach(async ({ extension }) => {
    await extension.setProfile(PROFILE);
  });

  test('окно расширения: кнопки, результат и строка об отклике', async ({ extension, page }) => {
    await extension.setSettings({ lang: 'en' });
    await page.goto(SITE.application);
    const popup = await extension.openPopup(page);

    await popup.page.getByRole('button', { name: 'Fill in form' }).click();

    await expect(popup.result).toHaveText(/^Filled in — First name, /);
    await expect(popup.logNote).toHaveText('Application added to your list');
    await expect(popup.page.getByRole('heading', { name: 'Left empty' })).toBeVisible();
  });

  test('уведомление на странице после горячей клавиши', async ({ extension, page }) => {
    await extension.setSettings({ lang: 'de' });
    await page.goto(SITE.application);

    await extension.pressHotkey(page);

    await expect(page.getByText(/^Form Autofill: ausgefüllt — .*; Bewerbung hinzugefügt$/)).toBeVisible();
  });

  test('уведомление при автозаполнении на разрешённом сайте', async ({ extension, page }) => {
    await extension.setSettings({ lang: 'es', autoSites: ['jobs.test'] });
    await extension.expectAutoFillSites(['jobs.test']);

    await page.goto(SITE.application);

    await expect(page.getByText(/^Form Autofill: rellenado — First name, /)).toBeVisible();
  });

  test('статусы откликов и дата в настройках', async ({ extension }) => {
    await extension.writeStorage({
      apps: [{ id: 'a', ts: Date.UTC(2026, 2, 5, 12), title: 'Job', url: 'https://jobs.test/x', host: 'jobs.test', status: 'interview' }],
    });
    await extension.setSettings({ lang: 'en' });

    const options = await extension.openOptions();

    const row = options.applications.first();
    await expect(row.getByRole('combobox')).toHaveValue('interview');
    await expect(row.locator('option')).toHaveText(['Sent', 'Interview', 'Offer', 'Rejected', 'Not sent']);
    await expect(row.locator('.app-date')).toHaveText('3/5/2026');
  });
});

test.describe('Каждый язык', () => {
  for (const lang of LOCALES) {
    test(`${lang}: настройки и окно расширения показаны полностью, без пропусков`, async ({ extension, page }) => {
      const text = messages(lang);
      await extension.setSettings({ lang });

      const options = await extension.openOptions();
      await expect(options.page.getByRole('heading', { level: 1 })).toHaveText(text.your_data);
      await expect(options.page.getByRole('button', { name: text.add_field, exact: true })).toBeVisible();
      // Ни один элемент не остался пустым и не показывает служебный ключ вместо текста.
      const broken = await options.page
        .locator('[data-i18n]')
        .evaluateAll((els) => els.filter((el) => !el.textContent.trim() || el.textContent === el.dataset.i18n).map((el) => el.dataset.i18n));
      expect(broken).toEqual([]);

      await page.goto(SITE.application);
      const popup = await extension.openPopup(page);
      await expect(popup.page.getByRole('button', { name: text.fill_form, exact: true })).toBeVisible();
      await expect(popup.page.getByRole('button', { name: text.add_application, exact: true })).toBeVisible();
      // Самая длинная подпись не вылезает за окно шириной как у настоящего попапа.
      const overflow = await popup.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

test.describe('Безопасность переводов', () => {
  test('разметка в тексте перевода выводится как текст, кроме примеров кода', async ({ extension }) => {
    const options = await extension.openOptions();

    await options.page.evaluate(() => {
      // eslint-disable-next-line no-undef
      afMessages.lead = '<img src=x onerror="document.title=1"><b>жирный</b> и <code>пример <i>кода</i></code>';
      // eslint-disable-next-line no-undef
      afApplyI18n();
    });

    const lead = options.page.locator('.lead');
    await expect(lead).toHaveText('<img src=x onerror="document.title=1"><b>жирный</b> и пример <i>кода</i>');
    await expect(lead.locator('img, b, i')).toHaveCount(0);
    // Внутри примера кода разметка тоже остаётся текстом.
    await expect(lead.locator('code')).toHaveText('пример <i>кода</i>');
  });

  test('расширению по-прежнему запрещены запросы к чужим адресам', async ({ extension }) => {
    const options = await extension.openOptions();

    const result = await options.page.evaluate(() =>
      fetch('https://example.com/').then(
        () => 'сработал',
        () => 'заблокирован'
      )
    );

    expect(result).toBe('заблокирован');
  });
});
