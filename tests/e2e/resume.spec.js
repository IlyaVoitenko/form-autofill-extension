import { SITE } from './support/data.js';
import { expect, test } from './support/fixtures.js';

const CV = { name: 'Ada Lovelace CV.pdf', text: '%PDF-1.7 тестовое резюме' };

/** Что лежит в поле загрузки: читаем файл так, как его увидит сайт. */
const uploaded = (page, name) =>
  page.locator(`input[type="file"][name="${name}"]`).evaluate(async (input) => {
    const [file] = input.files;
    return file ? { name: file.name, type: file.type, text: await file.text() } : null;
  });

test.describe('Прикрепление резюме', () => {
  test.beforeEach(async ({ extension, page }) => {
    await extension.setProfile({ 'First name': 'Ada' });
    await extension.addResume(CV);
    await page.goto(SITE.upload);
  });

  test('выбранное резюме прикрепляется к полю для резюме', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.resumeSelect.selectOption({ label: 'Ada Lovelace CV' });

    await popup.fill();

    await expect(popup.result).toHaveText('Заполнено — First name; прикреплено резюме «Ada Lovelace CV»');
    // Файл дошёл без искажений: то же имя, тип и содержимое.
    expect(await uploaded(page, 'resume')).toEqual({ name: CV.name, type: 'application/pdf', text: CV.text });
  });

  test('поля для сопроводительного письма и фото остаются пустыми', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.resumeSelect.selectOption({ label: 'Ada Lovelace CV' });

    await popup.fill();

    await expect(popup.result).toContainText('прикреплено резюме');
    expect(await uploaded(page, 'coverLetter')).toBeNull();
    expect(await uploaded(page, 'photo')).toBeNull();
  });

  test('по умолчанию резюме не прикрепляется', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await expect(popup.resumeSelect).toHaveValue('');

    await popup.fill();

    await expect(popup.result).toHaveText('Заполнено — First name');
    expect(await uploaded(page, 'resume')).toBeNull();
  });

  test('выбор резюме запоминается и действует для горячей клавиши', async ({ extension, page }) => {
    const first = await extension.openPopup(page);
    await first.resumeSelect.selectOption({ label: 'Ada Lovelace CV' });
    await first.page.close();

    const reopened = await extension.openPopup(page);
    await expect(reopened.resumeSelect.locator('option:checked')).toHaveText('Ada Lovelace CV');
    await reopened.page.close();

    await extension.pressHotkey(page);
    await expect(page.getByText(/прикреплено резюме «Ada Lovelace CV»/)).toBeVisible();
    expect(await uploaded(page, 'resume')).toMatchObject({ name: CV.name });
  });

  test('файл, который пользователь уже выбрал сам, не заменяется', async ({ extension, page }) => {
    await page
      .locator('input[name="resume"]')
      .setInputFiles({ name: 'chosen-by-hand.pdf', mimeType: 'application/pdf', buffer: Buffer.from('mine') });
    const popup = await extension.openPopup(page);
    await popup.resumeSelect.selectOption({ label: 'Ada Lovelace CV' });

    await popup.fill();

    await expect(popup.result).toHaveText('Заполнено — First name');
    expect(await uploaded(page, 'resume')).toMatchObject({ name: 'chosen-by-hand.pdf', text: 'mine' });
  });

  test('на странице без поля для резюме файл никуда не прикрепляется', async ({ extension, page }) => {
    await page.goto(SITE.application);
    const popup = await extension.openPopup(page);
    await popup.resumeSelect.selectOption({ label: 'Ada Lovelace CV' });

    await popup.fill();

    await expect(popup.result).toHaveText('Заполнено — First name');
  });
});

test('без сохранённых резюме выбор резюме в окне не показывается', async ({ extension, page }) => {
  await page.goto(SITE.upload);

  const popup = await extension.openPopup(page);

  await expect(popup.site).toHaveText('jobs.test');
  await expect(popup.resumeSelect).toBeHidden();
});
