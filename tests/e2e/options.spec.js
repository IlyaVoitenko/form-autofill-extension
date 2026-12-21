import { DEFAULT_FIELDS, DEFAULT_LABELS } from './support/defaults.js';
import { expect, test } from './support/fixtures.js';

const field = (label, value = '', keywords = '') => ({ label, value, keywords });
const jsonFile = (name, data) => ({
  name,
  mimeType: 'application/json',
  buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)),
});

test.describe('Настройки: поля', () => {
  test('значение сохраняется само, без кнопки', async ({ extension }) => {
    const options = await extension.openOptions();

    await options.setValue('Email', 'ada@example.com');

    await expect(options.status).toHaveText('Сохранено');
    await expect(options.fieldCounter).toHaveText(`2 из ${DEFAULT_LABELS.length} заполнено`);
    const { fields } = await extension.readStorage();
    expect(fields.find((f) => f.label === 'Email').value).toBe('ada@example.com');
  });

  test('сохранённое значение на месте после перезагрузки страницы', async ({ extension }) => {
    const options = await extension.openOptions();
    await options.setValue('City', 'Kyiv');
    await expect(options.status).toHaveText('Сохранено');

    await options.page.reload();
    await options.ready();

    await expect((await options.row('City')).value).toHaveValue('Kyiv');
  });

  test('можно добавить своё поле', async ({ extension }) => {
    const options = await extension.openOptions();

    await options.addFieldButton.click();
    const added = options.rows.last();
    // Новая строка сразу в фокусе — можно печатать, не целясь мышью.
    await expect(added.getByPlaceholder('Напр. Salary expectations')).toBeFocused();
    await added.getByPlaceholder('Напр. Salary expectations').fill('Favourite editor');
    await added.getByPlaceholder('Ваше значение').fill('Vim');
    await added.getByPlaceholder('Необязательно').fill('editor, ide');

    await expect(options.status).toHaveText('Сохранено');
    const { fields } = await extension.readStorage();
    expect(fields.at(-1)).toEqual(field('Favourite editor', 'Vim', 'editor, ide'));
    expect(fields).toHaveLength(DEFAULT_LABELS.length + 1);
  });

  test('можно удалить поле', async ({ extension }) => {
    const options = await extension.openOptions();

    await (await options.row('Telegram')).remove.click();

    await expect(options.rows).toHaveCount(DEFAULT_LABELS.length - 1);
    await expect
      .poll(async () => (await extension.readStorage()).fields.map((f) => f.label))
      .toEqual(DEFAULT_LABELS.filter((label) => label !== 'Telegram'));
  });

  test('поля, изменённые в другом месте, появляются на открытой странице', async ({ extension }) => {
    const options = await extension.openOptions();

    await extension.setProfile({ Phone: '+380 50 123 45 67' });

    await expect((await options.row('Phone')).value).toHaveValue('+380 50 123 45 67');
  });

  test('при обновлении расширения новые стандартные поля добавляются к своим', async ({ extension }) => {
    // Состояние «как у пользователя старой версии»: два поля и старый номер набора.
    await extension.writeStorage({
      fields: [field('Email', 'mine@example.com', 'email'), field('Pet name', 'Rex')],
      settings: { defaultsVersion: 1 },
    });

    const options = await extension.openOptions();

    expect(await options.labels()).toEqual(['Email', 'Pet name', ...DEFAULT_LABELS.filter((l) => l !== 'Email')]);
    await expect((await options.row('Email')).value).toHaveValue('mine@example.com');
    await expect.poll(async () => (await extension.readStorage()).settings.defaultsVersion).toBe(2);
  });
});

test.describe('Настройки: экспорт, импорт и сброс', () => {
  test('экспорт скачивает поля в JSON', async ({ extension }) => {
    await extension.setProfile({ Email: 'ada@example.com' });
    const options = await extension.openOptions();

    const file = await options.download(options.exportButton);

    expect(file.name).toBe('form-autofill-fields.json');
    expect(JSON.parse(file.text)).toEqual(
      DEFAULT_FIELDS.map((f) => (f.label === 'Email' ? { ...f, value: 'ada@example.com' } : f))
    );
  });

  test('импорт заменяет поля и отбрасывает всё лишнее из файла', async ({ extension }) => {
    const options = await extension.openOptions();

    await options.chooseFile(
      options.importButton,
      jsonFile('fields.json', [{ label: 'Email', value: 'ada@example.com', keywords: 'mail', extra: '<script>' }, null, 'мусор'])
    );

    await expect(options.rows).toHaveCount(1);
    await expect.poll(async () => (await extension.readStorage()).fields).toEqual([field('Email', 'ada@example.com', 'mail')]);
  });

  test('экспортированный файл импортируется обратно без изменений', async ({ extension }) => {
    await extension.setProfile({ Email: 'ada@example.com', Country: 'Ukraine | UA' });
    const before = (await extension.readStorage()).fields;
    const options = await extension.openOptions();
    const exported = await options.download(options.exportButton);
    await options.setValue('Email', 'changed@example.com');
    await expect(options.status).toHaveText('Сохранено');

    await options.chooseFile(options.importButton, jsonFile(exported.name, exported.text));

    await expect.poll(async () => (await extension.readStorage()).fields).toEqual(before);
  });

  for (const [why, content, message] of [
    ['не JSON', 'просто текст', /^Не удалось импортировать файл: /],
    ['JSON, но не список', '{"label":"Email"}', 'Не удалось импортировать файл: Ожидался список полей'],
  ]) {
    test(`импорт испорченного файла (${why}) ничего не меняет`, async ({ extension }) => {
      const options = await extension.openOptions();
      const alert = options.nextDialog();

      await options.chooseFile(options.importButton, jsonFile('broken.json', content));

      expect(await alert).toMatch(message);
      await expect(options.rows).toHaveCount(DEFAULT_LABELS.length);
    });
  }

  test('сброс возвращает стандартный набор после подтверждения', async ({ extension }) => {
    await extension.writeStorage({ fields: [field('Only', 'mine')] });
    const options = await extension.openOptions();
    const confirm = options.nextDialog('accept');

    await options.resetButton.click();

    expect(await confirm).toBe('Заменить все поля стандартным набором? Ваши значения будут удалены.');
    await expect.poll(async () => (await extension.readStorage()).fields).toEqual(DEFAULT_FIELDS);
  });

  test('отказ от сброса оставляет поля как были', async ({ extension }) => {
    await extension.writeStorage({ fields: [field('Only', 'mine')] });
    const options = await extension.openOptions();
    const confirm = options.nextDialog('dismiss');

    await options.resetButton.click();
    await confirm;

    await expect(options.rows).toHaveCount(1);
    expect((await extension.readStorage()).fields).toEqual([field('Only', 'mine')]);
  });
});

test.describe('Настройки: резюме', () => {
  const pdf = (name, bytes = 2048) => ({ name, mimeType: 'application/pdf', buffer: Buffer.alloc(bytes, 'a') });

  test('пока файлов нет, показывает подсказку', async ({ extension }) => {
    const options = await extension.openOptions();

    await expect(options.resumes).toHaveText(['Пока нет файлов. Добавьте резюме — по одному под каждый тип вакансий.']);
  });

  test('добавленный файл появляется в списке', async ({ extension }) => {
    const options = await extension.openOptions();

    await options.chooseFile(options.addResumeButton, pdf('CV Frontend.pdf'));

    await expect(options.resumes).toHaveCount(1);
    await expect(options.resumes.getByRole('textbox')).toHaveValue('CV Frontend');
    await expect(options.resumes).toContainText('CV Frontend.pdf · 2 КБ');
    await expect(options.page.locator('#resumeCount')).toHaveText('1');
  });

  for (const [why, file, message] of [
    ['неподходящий тип', { name: 'virus.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') }, 'подходят файлы PDF, DOC, DOCX, ODT, RTF и TXT'],
    ['пустой файл', pdf('empty.pdf', 0), 'файл пустой'],
    ['больше 5 МБ', pdf('huge.pdf', 5 * 1024 * 1024 + 1), 'файл больше 5 МБ'],
  ]) {
    test(`файл не принимается: ${why}`, async ({ extension }) => {
      const options = await extension.openOptions();
      const alert = options.nextDialog();

      await options.chooseFile(options.addResumeButton, file);

      expect(await alert).toBe('Не удалось добавить файл: ' + message);
      expect(await extension.listResumes()).toEqual([]);
    });
  }

  test('название резюме можно изменить', async ({ extension }) => {
    await extension.addResume({ name: 'cv_final_v3.pdf', text: 'pdf' });
    const options = await extension.openOptions();
    const title = options.resumes.getByRole('textbox');

    await title.fill('Frontend EN');
    await title.blur();

    await expect(options.status).toHaveText('Сохранено');
    expect(await extension.listResumes()).toMatchObject([{ title: 'Frontend EN', name: 'cv_final_v3.pdf' }]);
  });

  test('удаление требует подтверждения', async ({ extension }) => {
    await extension.addResume({ name: 'CV.pdf', text: 'pdf' });
    const options = await extension.openOptions();
    const remove = options.resumes.getByTitle('Удалить резюме');

    await test.step('отказ оставляет файл', async () => {
      const confirm = options.nextDialog('dismiss');
      await remove.click();
      expect(await confirm).toBe('Удалить «CV»?');
      expect(await extension.listResumes()).toHaveLength(1);
    });

    await test.step('согласие удаляет', async () => {
      const confirm = options.nextDialog('accept');
      await remove.click();
      await confirm;
      await expect(options.page.locator('#resumeCount')).toHaveText('0');
      expect(await extension.listResumes()).toEqual([]);
    });
  });
});

test.describe('Настройки: отклики', () => {
  const application = (extra = {}) => ({
    id: 'app-1',
    ts: Date.UTC(2026, 2, 5, 12),
    title: 'Frontend Developer — Acme',
    url: 'https://jobs.test/frontend',
    host: 'jobs.test',
    resume: 'CV EN',
    status: 'sent',
    ...extra,
  });

  test('пока откликов нет, показывает подсказку', async ({ extension }) => {
    const options = await extension.openOptions();

    await expect(options.page.locator('#appRows')).toHaveText('Пока пусто.');
  });

  test('показывает дату, вакансию, резюме и статус', async ({ extension }) => {
    await extension.writeStorage({ apps: [application()] });

    const options = await extension.openOptions();

    const row = options.applications;
    await expect(row).toHaveCount(1);
    await expect(row.locator('.app-date')).toHaveText('05.03.2026');
    await expect(row.getByRole('link')).toHaveText('Frontend Developer — Acme');
    await expect(row.getByRole('link')).toHaveAttribute('href', 'https://jobs.test/frontend');
    await expect(row.locator('.app-resume')).toHaveText('CV EN');
    await expect(row.getByRole('combobox')).toHaveValue('sent');
  });

  test('отклик, отмеченный в окне расширения, появляется без перезагрузки', async ({ extension, page }) => {
    const options = await extension.openOptions();
    await page.goto('https://jobs.test/upload.html');
    const popup = await extension.openPopup(page);

    await popup.logButton.click();

    await expect(options.applications.getByRole('link')).toHaveText('Backend Engineer — Globex');
  });

  test('статус можно изменить', async ({ extension }) => {
    await extension.writeStorage({ apps: [application()] });
    const options = await extension.openOptions();

    await options.applications.getByRole('combobox').selectOption({ label: 'Интервью' });

    await expect.poll(async () => (await extension.readStorage()).apps[0].status).toBe('interview');
  });

  test('отклик можно удалить', async ({ extension }) => {
    await extension.writeStorage({ apps: [application(), application({ id: 'app-2', url: 'https://jobs.test/backend', title: 'Backend' })] });
    const options = await extension.openOptions();

    await options.applications.filter({ hasText: 'Backend' }).getByTitle('Удалить отклик').click();

    await expect(options.applications).toHaveCount(1);
    expect((await extension.readStorage()).apps.map((a) => a.id)).toEqual(['app-1']);
  });

  test('запись с опасным адресом не превращается в ссылку', async ({ extension }) => {
    await extension.writeStorage({ apps: [application({ url: 'javascript:alert(document.domain)' })] });

    const options = await extension.openOptions();

    await expect(options.page.locator('#appRows')).toHaveText('Пока пусто.');
  });

  test('экспорт в CSV обезвреживает формулы и экранирует кавычки', async ({ extension }) => {
    await extension.writeStorage({
      apps: [
        application({ title: '=HYPERLINK("https://evil.test";"Click")', status: 'offer' }),
        application({ id: 'app-2', url: 'https://jobs.test/b', title: 'Team "Core", remote', resume: '' }),
      ],
    });
    const options = await extension.openOptions();

    const file = await options.download(options.exportApplicationsButton);

    expect(file.name).toBe('form-autofill-applications.csv');
    // \ufeff в начале — метка кодировки, без неё Excel портит кириллицу.
    expect(file.text).toBe(
      [
        '\ufeff"Дата","Вакансия","Сайт","Ссылка","Резюме","Статус"',
        '"2026-03-05","\'=HYPERLINK(""https://evil.test"";""Click"")","jobs.test","https://jobs.test/frontend","CV EN","Оффер"',
        '"2026-03-05","Team ""Core"", remote","jobs.test","https://jobs.test/b","","Отправлено"',
      ].join('\r\n')
    );
  });
});

test.describe('Настройки: поведение', () => {
  test('переключатель перезаписи сохраняется и не затирает другие настройки', async ({ extension }) => {
    await extension.setSettings({ resumeId: 'keep-me', autoSites: ['jobs.test'] });
    const options = await extension.openOptions();

    await options.overwriteToggle.check();

    await expect
      .poll(async () => (await extension.readStorage()).settings)
      .toMatchObject({ overwrite: true, resumeId: 'keep-me', autoSites: ['jobs.test'] });
  });

  test('сайт с автозаполнением можно убрать из списка', async ({ extension }) => {
    await extension.setSettings({ autoSites: ['jobs.test', 'forms.test'] });
    await extension.expectAutoFillSites(['forms.test', 'jobs.test']);
    const options = await extension.openOptions();
    await expect(options.autoFillSites).toHaveText(['jobs.test✕', 'forms.test✕']);

    await options.autoFillSites.filter({ hasText: 'jobs.test' }).getByTitle('Убрать сайт').click();

    await expect(options.autoFillSites).toHaveText(['forms.test✕']);
    await extension.expectAutoFillSites(['forms.test']);
  });
});

test.describe('Настройки: синхронизация', () => {
  test('после включения поля отправляются в аккаунт браузера', async ({ extension }) => {
    await extension.setProfile({ Email: 'ada@example.com' });
    const options = await extension.openOptions();
    // Отправка отложена на 3 секунды. Чтобы тест их не ждал, берём время страницы
    // под управление и перематываем его.
    await options.page.clock.install();

    await options.syncToggle.check();
    await expect(options.status).toHaveText('Сохранено');
    await options.page.clock.fastForward(3000);

    await expect(options.status).toHaveText('Синхронизировано');
    const account = await extension.readSyncStorage();
    const sent = JSON.parse(Array.from({ length: account.af_meta.n }, (_, i) => account['af_' + i]).join(''));
    expect(sent).toEqual((await extension.readStorage()).fields);
  });

  test('пока синхронизация выключена, в аккаунт ничего не уходит', async ({ extension }) => {
    const options = await extension.openOptions();
    await options.page.clock.install();

    await options.setValue('Email', 'ada@example.com');
    await expect(options.status).toHaveText('Сохранено');
    await options.page.clock.fastForward(10_000);

    expect(await extension.readSyncStorage()).toEqual({});
  });

  test('поля с другого устройства появляются здесь', async ({ extension }) => {
    await extension.setSettings({ sync: true });
    const options = await extension.openOptions();

    await extension.pushFromAnotherDevice([field('Email', 'from-laptop@example.com', 'email')]);

    await expect(options.rows).toHaveCount(1);
    await expect((await options.row('Email')).value).toHaveValue('from-laptop@example.com');
  });

  test('без включённой синхронизации поля с другого устройства игнорируются', async ({ extension }) => {
    await extension.setSettings({ sync: true });
    const before = (await extension.readStorage()).fields;
    await extension.setSettings({ sync: false });

    await extension.pushFromAnotherDevice([field('Email', 'from-laptop@example.com')]);
    // Не ждём «вдруг применится», а явно просим расширение обработать данные из аккаунта.
    await extension.applySync();

    expect((await extension.readStorage()).fields).toEqual(before);
  });

  test('при включении спрашивает, чьи поля оставить, если в аккаунте уже есть другие', async ({ extension }) => {
    await extension.pushFromAnotherDevice([field('Email', 'from-laptop@example.com', 'email')]);
    const options = await extension.openOptions();
    const confirm = options.nextDialog('accept');

    await options.syncToggle.check();

    expect(await confirm).toContain('В аккаунте браузера уже есть сохранённые поля.');
    await expect(options.rows).toHaveCount(1);
    await expect.poll(async () => (await extension.readStorage()).fields).toEqual([field('Email', 'from-laptop@example.com', 'email')]);
  });
});
