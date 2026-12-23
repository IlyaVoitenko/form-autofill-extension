// Отклики: автоматическая запись при заполнении, текст вакансии, привязка формы к вакансии.
import { PROFILE, SITE } from './support/data.js';
import { expect, test } from './support/fixtures.js';

const apps = async (extension) => (await extension.readStorage()).apps ?? [];

test.describe('Отклик при заполнении формы', () => {
  test.beforeEach(async ({ extension }) => {
    await extension.setProfile(PROFILE);
  });

  test('заполнение формы само добавляет отклик со статусом «Отправлено»', async ({ extension, page }) => {
    await page.goto(SITE.application);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.logNote).toHaveText('Отклик добавлен в список');
    expect(await apps(extension)).toMatchObject([
      { title: 'Frontend Developer — Acme', url: SITE.application, form: SITE.application, host: 'jobs.test', status: 'sent' },
    ]);
  });

  test('повторное заполнение той же формы не создаёт второй отклик', async ({ extension, page }) => {
    await page.goto(SITE.application);
    const popup = await extension.openPopup(page);
    await popup.fill();
    await expect(popup.logNote).toHaveText('Отклик добавлен в список');
    await page.reload();

    await popup.fill();

    await expect(popup.result).toHaveText(/^Заполнено/);
    await expect(popup.logNote).toBeHidden();
    expect(await apps(extension)).toHaveLength(1);
  });

  test('если заполнять было нечего, отклик не добавляется', async ({ extension, page }) => {
    await page.goto(SITE.plain);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.result).toHaveText('Подходящих пустых полей нет');
    await expect(popup.logNote).toBeHidden();
    expect(await apps(extension)).toEqual([]);
  });

  test('в отклик попадает выбранное резюме', async ({ extension, page }) => {
    await extension.addResume({ name: 'CV Frontend.pdf', text: 'pdf' });
    await page.goto(SITE.upload);
    const popup = await extension.openPopup(page);
    await popup.resumeSelect.selectOption({ label: 'CV Frontend' });

    await popup.fill();

    await expect(popup.logNote).toHaveText('Отклик добавлен в список');
    expect((await apps(extension))[0].resume).toBe('CV Frontend');
  });

  test('горячая клавиша тоже добавляет отклик и сообщает об этом', async ({ extension, page }) => {
    await page.goto(SITE.application);

    await extension.pressHotkey(page);

    await expect(page.getByText(/^Form Autofill: заполнено — .*; отклик добавлен$/)).toBeVisible();
    await expect.poll(() => apps(extension)).toHaveLength(1);
  });

  test('автозаполнение при загрузке страницы отклик не добавляет', async ({ extension, page }) => {
    await extension.setSettings({ autoSites: ['jobs.test'] });
    await extension.expectAutoFillSites(['jobs.test']);

    await page.goto(SITE.application);

    // Открыть страницу — ещё не значит податься.
    await expect(page.getByLabel('First name')).toHaveValue('Ada');
    expect(await apps(extension)).toEqual([]);
  });

  test('автоматическую запись можно отключить в настройках', async ({ extension, page }) => {
    await extension.setSettings({ autoLog: false });
    await page.goto(SITE.application);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.result).toHaveText(/^Заполнено/);
    await expect(popup.logNote).toBeHidden();
    expect(await apps(extension)).toEqual([]);
  });
});

test.describe('Текст вакансии', () => {
  test('«Добавить отклик» сохраняет описание без меню, подвала, форм и скрытого текста', async ({ extension, page }) => {
    await page.goto(SITE.vacancy);
    const popup = await extension.openPopup(page);

    await popup.logButton.click();

    await expect(popup.result).toHaveText('Отклик добавлен');
    const [{ description, title }] = await apps(extension);
    expect(title).toBe('Senior Frontend Developer — Initech');
    // Абзацы и пункты списка — отдельными строками; выделение внутри абзаца строку не рвёт.
    expect(description.split('\n')).toEqual([
      'Senior Frontend Developer',
      'Initech is looking for a senior frontend developer to join the platform team in Kyiv or remotely.',
      'What you will do',
      'Build and maintain the customer dashboard in React and TypeScript.',
      'Work with designers on a shared component library.',
      'Requirements',
      'Five years of experience with modern JavaScript, strong CSS skills and good spoken English.',
      'Apply now',
    ]);
    for (const noise of ['MENU-TEXT', 'FOOTER-TEXT', 'FORM-TEXT', 'SIDEBAR-TEXT', 'HIDDEN-TEXT']) {
      expect.soft(description).not.toContain(noise);
    }
  });

  test('страница почти без текста сохраняется без описания', async ({ extension, page }) => {
    await page.goto(SITE.plain);
    const popup = await extension.openPopup(page);

    await popup.logButton.click();

    await expect(popup.result).toHaveText('Отклик добавлен');
    expect((await apps(extension))[0].description).toBe('');
  });

  test('форма на отдельной странице привязывается к сохранённой вакансии', async ({ extension, page }) => {
    await extension.setProfile(PROFILE);

    await test.step('сохранить вакансию на странице с описанием', async () => {
      await page.goto(SITE.vacancy);
      const popup = await extension.openPopup(page);
      await popup.logButton.click();
      await expect(popup.result).toHaveText('Отклик добавлен');
      await popup.page.close();
    });

    await test.step('перейти к форме и заполнить её', async () => {
      await page.getByRole('link', { name: 'Apply now' }).click();
      await expect(page).toHaveURL(SITE.application);
      const popup = await extension.openPopup(page);
      await popup.fill();
      await expect(popup.logNote).toHaveText('Отклик привязан к сохранённой вакансии');
    });

    const saved = await apps(extension);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      title: 'Senior Frontend Developer — Initech',
      url: SITE.vacancy,
      form: SITE.application,
      description: expect.stringContaining('Initech is looking for'),
    });
  });
});

test.describe('Отклики в настройках', () => {
  const application = (extra = {}) => ({
    id: 'app-1',
    ts: Date.UTC(2026, 2, 5, 12),
    title: 'Frontend Developer — Acme',
    url: 'https://jobs.test/frontend',
    host: 'jobs.test',
    resume: 'CV EN',
    status: 'sent',
    description: 'Первая строка описания.\nВторая строка.',
    ...extra,
  });

  test('кнопка «Описание» открывает окно с текстом вакансии', async ({ extension }) => {
    await extension.writeStorage({ apps: [application()] });
    const options = await extension.openOptions();

    await options.applications.getByRole('button', { name: 'Описание' }).click();

    const dialog = options.page.getByRole('dialog', { name: 'Frontend Developer — Acme' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('link')).toHaveAttribute('href', 'https://jobs.test/frontend');
    await expect(dialog.locator('#vacancyText')).toHaveText('Первая строка описания.\nВторая строка.', { useInnerText: true });
  });

  test('окно закрывается кнопкой и клавишей Escape', async ({ extension }) => {
    await extension.writeStorage({ apps: [application()] });
    const options = await extension.openOptions();
    const open = options.applications.getByRole('button', { name: 'Описание' });
    const dialog = options.page.getByRole('dialog');

    await open.click();
    await dialog.getByRole('button', { name: 'Закрыть' }).click();
    await expect(dialog).toBeHidden();

    await open.click();
    await options.page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('у отклика без описания кнопки нет', async ({ extension }) => {
    await extension.writeStorage({ apps: [application({ description: '' })] });

    const options = await extension.openOptions();

    await expect(options.applications).toHaveCount(1);
    await expect(options.applications.getByRole('button', { name: 'Описание' })).toHaveCount(0);
  });

  test('текст вакансии показывается как текст, а не как разметка', async ({ extension }) => {
    await extension.writeStorage({ apps: [application({ description: '<img src=x onerror=alert(1)><b>жирный</b>' })] });
    const options = await extension.openOptions();

    await options.applications.getByRole('button', { name: 'Описание' }).click();

    await expect(options.page.locator('#vacancyText')).toHaveText('<img src=x onerror=alert(1)><b>жирный</b>');
    await expect(options.page.locator('#vacancyText *')).toHaveCount(0);
  });

  test('отклик можно пометить как «Не отправлено»', async ({ extension }) => {
    await extension.writeStorage({ apps: [application()] });
    const options = await extension.openOptions();

    await options.applications.getByRole('combobox').selectOption({ label: 'Не отправлено' });

    await expect.poll(async () => (await apps(extension))[0].status).toBe('not_sent');
    // Смена статуса не должна терять сохранённое описание.
    expect((await apps(extension))[0].description).toBe('Первая строка описания.\nВторая строка.');
  });

  test('автоматическая запись включена по умолчанию и отключается переключателем', async ({ extension }) => {
    const options = await extension.openOptions();
    const toggle = options.page.getByLabel('Добавлять отклик при заполнении формы');
    await expect(toggle).toBeChecked();

    await toggle.uncheck();

    await expect.poll(async () => (await extension.readStorage()).settings.autoLog).toBe(false);
  });
});
