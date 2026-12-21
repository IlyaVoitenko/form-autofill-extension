import { PROFILE, SITE } from './support/data.js';
import { expect, test } from './support/fixtures.js';

test.describe('Автозаполнение на выбранных сайтах', () => {
  test.beforeEach(async ({ extension }) => {
    await extension.setProfile(PROFILE);
  });

  test('включается и выключается переключателем в окне расширения', async ({ extension, page }) => {
    await page.goto(SITE.application);
    const popup = await extension.openPopup(page);

    await test.step('включить для этого сайта', async () => {
      await popup.autoFillToggle.check();

      await extension.expectAutoFillSites(['jobs.test']);
      expect((await extension.readStorage()).settings.autoSites).toEqual(['jobs.test']);
    });

    await test.step('после перезагрузки форма заполняется сама', async () => {
      await page.reload();

      await expect(page.getByLabel('First name')).toHaveValue('Ada');
      await expect(page.getByText(/^Form Autofill: заполнено — First name/)).toBeVisible();
    });

    await test.step('выключить', async () => {
      await popup.autoFillToggle.uncheck();

      await extension.expectAutoFillSites([]);
      expect((await extension.readStorage()).settings.autoSites).toEqual([]);
    });
  });

  test('переключатель помнит состояние при следующем открытии окна', async ({ extension, page }) => {
    await extension.setSettings({ autoSites: ['jobs.test'] });
    await page.goto(SITE.application);

    const popup = await extension.openPopup(page);

    await expect(popup.autoFillToggle).toBeChecked();
  });

  test('работает только на сайтах из списка', async ({ context, extension, page }) => {
    await extension.setSettings({ autoSites: ['jobs.test'] });
    await extension.expectAutoFillSites(['jobs.test']);

    // Как проверить, что что-то НЕ произошло, без ожидания «на всякий случай»:
    // открываем чужой сайт первым, разрешённый — вторым. Когда второй заполнился,
    // у первого времени было не меньше, и раз он пуст — он пуст не случайно.
    const other = await context.newPage();
    await other.goto('https://other.test/application.html');
    await page.goto(SITE.application);

    await expect(page.getByLabel('First name')).toHaveValue('Ada');
    await expect(other.getByLabel('First name')).toHaveValue('');
  });

  test('не заполняет встроенные фреймы', async ({ extension, page }) => {
    await extension.setSettings({ autoSites: ['jobs.test', 'forms.test'] });
    await extension.expectAutoFillSites(['forms.test', 'jobs.test']);

    await page.goto(SITE.frames);

    await expect(page.getByLabel('Email')).toHaveValue('ada@example.com');
    await expect(page.frameLocator('[title="same-site"]').getByLabel('First name')).toHaveValue('');
    await expect(page.frameLocator('[title="other-site"]').getByLabel('First name')).toHaveValue('');
  });

  test('никогда не прикрепляет резюме само', async ({ extension, page }) => {
    const resumeId = await extension.addResume({ name: 'CV.pdf', text: 'pdf' });
    await extension.setSettings({ autoSites: ['jobs.test'], resumeId });
    await extension.expectAutoFillSites(['jobs.test']);

    await page.goto(SITE.upload);

    await expect(page.getByLabel('First name')).toHaveValue('Ada');
    await expect(page.locator('input[name="resume"]')).toHaveJSProperty('files.length', 0);
  });

  test('не перезаписывает заполненное, даже если перезапись включена в настройках', async ({ extension, page }) => {
    await extension.setProfile({ 'Notice period': '2 weeks' });
    await extension.setSettings({ autoSites: ['jobs.test'], overwrite: true });
    await extension.expectAutoFillSites(['jobs.test']);

    await page.goto(SITE.application);

    await expect(page.getByLabel('First name')).toHaveValue('Ada');
    await expect(page.getByLabel('Notice period')).toHaveValue('Already answered');
  });
});
