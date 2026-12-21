import { PROFILE, SITE } from './support/data.js';
import { expect, test } from './support/fixtures.js';

test.describe('Окно расширения', () => {
  test('на обычном сайте показывает его адрес и все действия', async ({ extension, page }) => {
    await page.goto(SITE.application);

    const popup = await extension.openPopup(page);

    await expect(popup.site).toHaveText('jobs.test');
    await expect(popup.fillButton).toBeEnabled();
    await expect(popup.logButton).toBeEnabled();
    await expect(popup.autoFillToggle).toBeVisible();
    await expect(popup.autoFillToggle).not.toBeChecked();
  });

  test('на сайте без шифрования предупреждает и не предлагает автозаполнение', async ({ extension, page }) => {
    await page.goto('http://jobs.test/application.html');

    const popup = await extension.openPopup(page);

    await expect(popup.site).toHaveText('jobs.test — соединение не зашифровано, данные могут перехватить');
    await expect(popup.autoFillToggle).toBeHidden();
    await expect(popup.fillButton).toBeEnabled();
  });

  test('на служебной странице браузера действия отключены', async ({ extension }) => {
    // Без вкладки-цели окно открывается «над самим собой» — над страницей расширения.
    const popup = await extension.openPopup();

    await expect(popup.site).toHaveText('На служебных страницах расширение не работает');
    await expect(popup.fillButton).toBeDisabled();
    await expect(popup.logButton).toBeDisabled();
  });

  test('кнопка «Настройки» открывает страницу настроек', async ({ context, extension, page }) => {
    await page.goto(SITE.application);
    const popup = await extension.openPopup(page);

    // Сначала подписываемся на событие, потом кликаем — иначе вкладку можно пропустить.
    const opened = context.waitForEvent('page');
    await popup.settingsButton.click();

    await expect(await opened).toHaveURL(extension.url('options.html'));
  });
});

test.describe('Отметка отклика', () => {
  test('записывает страницу вакансии без параметров адреса', async ({ extension, page }) => {
    await page.goto(SITE.upload + '?token=SECRET&utm_source=mail#apply');
    const popup = await extension.openPopup(page);

    await popup.logButton.click();

    await expect(popup.result).toHaveText('Отклик записан');
    const { apps } = await extension.readStorage();
    expect(apps).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        ts: expect.any(Number),
        title: 'Backend Engineer — Globex',
        url: SITE.upload,
        host: 'jobs.test',
        resume: '',
        status: 'sent',
      },
    ]);
  });

  test('запоминает, с каким резюме отправлен отклик', async ({ extension, page }) => {
    await extension.addResume({ name: 'CV Backend.pdf', text: 'pdf' });
    await page.goto(SITE.upload);
    const popup = await extension.openPopup(page);
    await popup.resumeSelect.selectOption({ label: 'CV Backend' });

    await popup.logButton.click();

    await expect(popup.result).toHaveText('Отклик записан');
    expect((await extension.readStorage()).apps[0].resume).toBe('CV Backend');
  });

  test('повторная отметка той же вакансии не создаёт вторую запись', async ({ extension, page }) => {
    await extension.setProfile(PROFILE);
    await page.goto(SITE.upload);
    const popup = await extension.openPopup(page);

    await popup.logButton.click();
    await expect(popup.result).toHaveText('Отклик записан');
    await popup.fill();
    await expect(popup.result).toHaveText(/^Заполнено/);
    await popup.logButton.click();
    await expect(popup.result).toHaveText('Отклик записан');

    expect((await extension.readStorage()).apps).toHaveLength(1);
  });
});
