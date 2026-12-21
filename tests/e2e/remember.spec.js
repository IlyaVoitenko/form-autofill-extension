// Поля, оставшиеся пустыми: окно расширения показывает их и запоминает вписанное значение,
// так что ключевые слова человеку подбирать не нужно.
import { PROFILE, SITE, showForm } from './support/data.js';
import { expect, test } from './support/fixtures.js';

test.describe('Список полей, оставшихся пустыми', () => {
  test.beforeEach(async ({ extension, page }) => {
    await extension.setProfile({ 'First name': 'Ada' });
    await page.goto(SITE.extra);
  });

  test('показывает видимые пустые поля в порядке формы', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.result).toHaveText('Заполнено — First name');
    // Подписи очищены от звёздочки и двоеточия.
    await expect(popup.missingLabels).toHaveText(['Phone', 'Gender', 'Date of birth', 'Preferred pronouns']);
  });

  test('не предлагает пароль, поиск, скрытые и уже заполненные поля, длинные вопросы', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.missingLabels).toHaveCount(4);
    for (const label of ['Password', 'Search jobs', 'Secret question', 'Already answered', /Please describe/]) {
      await expect.soft(popup.missingLabels.filter({ hasText: label })).toHaveCount(0);
    }
  });

  test('новое поле сохраняется с названием из формы и сразу заполняется', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.fill();

    await popup.remember('Gender', 'Female');

    await expect(popup.result).toHaveText('Поле «Gender» сохранено и заполнено');
    await expect(page.getByLabel('Gender')).toHaveValue('Female');
    const { fields } = await extension.readStorage();
    // Ключевое слово взято из name="genderIdentity" — человек его не вписывал.
    expect(fields.at(-1)).toEqual({ label: 'Gender', value: 'Female', keywords: 'gender identity' });
  });

  test('случайные технические имена в ключевые слова не попадают', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.fill();

    await popup.remember('Date of birth', '10.12.1815');

    await expect(popup.result).toHaveText(/сохранено/);
    expect((await extension.readStorage()).fields.at(-1)).toEqual({ label: 'Date of birth', value: '10.12.1815', keywords: '' });
  });

  test('значение для существующего пустого поля не создаёт дубликат', async ({ extension, page }) => {
    const before = (await extension.readStorage()).fields.length;
    const popup = await extension.openPopup(page);
    await popup.fill();

    await popup.remember('Phone', '+380 50 123 45 67');

    await expect(page.getByLabel('Phone')).toHaveValue('+380 50 123 45 67');
    const { fields } = await extension.readStorage();
    expect(fields).toHaveLength(before);
    expect(fields.find((f) => f.label === 'Phone').value).toBe('+380 50 123 45 67');
  });

  test('в выпадающем списке выбирается вариант по вписанному значению', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.fill();

    await popup.remember('Preferred pronouns', 'They/them');

    await expect(page.getByLabel('Preferred pronouns')).toHaveValue('they');
  });

  test('значение можно сохранить клавишей Enter', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.fill();

    const input = popup.page.locator('#missingList').getByLabel('Gender', { exact: true });
    await input.fill('Female');
    await input.press('Enter');

    await expect(page.getByLabel('Gender')).toHaveValue('Female');
  });

  test('пустое значение не сохраняется', async ({ extension, page }) => {
    const before = (await extension.readStorage()).fields;
    const popup = await extension.openPopup(page);
    await popup.fill();

    await popup.remember('Gender', '   ');

    await expect(popup.result).toHaveText('Не удалось сохранить: впишите значение');
    expect((await extension.readStorage()).fields).toEqual(before);
  });

  test('сохранённое поле отмечается, а остальные остаются в списке', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.fill();

    await popup.remember('Gender', 'Female');

    await expect(popup.page.getByText('✓ Gender')).toBeVisible();
    await expect(popup.missingLabels).toHaveText(['Phone', 'Date of birth', 'Preferred pronouns']);
  });

  test('запомненное поле заполняется само на другом сайте', async ({ context, extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.fill();
    await popup.remember('Gender', 'Female');
    await expect(popup.result).toHaveText(/сохранено/);

    // Другой сайт, другая подпись — поле находится по ключевому слову из name.
    const other = await context.newPage();
    await showForm(other, ['Gender', 'Your gender identity'], 'https://other.test/blank.html');
    const otherPopup = await extension.openPopup(other);
    await otherPopup.fill();

    await expect(otherPopup.result).toHaveText('Заполнено — Gender');
    await expect(other.getByLabel('Gender', { exact: true })).toHaveValue('Female');
    await expect(other.getByLabel('Your gender identity')).toHaveValue('Female');
  });
});

test.describe('Список полей: особые случаи', () => {
  test('когда всё заполнено, список не показывается', async ({ extension, page }) => {
    await extension.setProfile({ 'First name': 'Ada' });
    await showForm(page, ['First name']);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.result).toHaveText('Заполнено — First name');
    await expect(popup.missingSection).toBeHidden();
  });

  test('с пустыми настройками значения можно вписать прямо в окне', async ({ extension, page }) => {
    await extension.setProfile({ 'Full name': '' });
    await showForm(page, ['First name', 'Email']);
    const popup = await extension.openPopup(page);

    await popup.fill();
    await expect(popup.result).toHaveText('Значений пока нет — впишите их ниже или в настройках');
    await popup.remember('Email', 'ada@example.com');

    await expect(page.getByLabel('Email')).toHaveValue('ada@example.com');
    expect((await extension.readStorage()).fields.find((f) => f.label === 'Email').value).toBe('ada@example.com');
  });

  test('поля-ловушки в список не попадают', async ({ extension, page }) => {
    // Значение есть только у Email: остальные поля страницы — ловушки без значения в настройках.
    await extension.setProfile({ Email: PROFILE.Email });
    await page.goto(SITE.traps);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.result).toHaveText('Заполнено — Email');
    await expect(popup.missingSection).toBeHidden();
  });

  test('подпись со страницы показывается как текст, а не как разметка', async ({ extension, page }) => {
    await extension.setProfile({ 'First name': 'Ada' });
    await showForm(page, ['First name', '<img src=x onerror=alert(1)><b>Bold</b>']);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.missingLabels).toHaveText(['<img src=x onerror=alert(1)><b>Bold</b>']);
    await expect(popup.page.locator('#missingList img, #missingList b')).toHaveCount(0);
  });

  test('горячая клавиша и автозаполнение список не запрашивают', async ({ extension, page }) => {
    await extension.setProfile({ 'First name': 'Ada' });
    await page.goto(SITE.extra);
    const worker = await extension.worker();

    const result = await worker.evaluate(async (url) => {
      const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
      return triggerFill(tab.id);
    }, page.url());

    expect(result).toEqual({ count: 1, labels: ['First name'], resume: null, missing: [] });
  });
});
