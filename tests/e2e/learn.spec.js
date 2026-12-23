// «Запомнить заполненное»: человек заполняет поля на сайте сам, а расширение
// предлагает сохранить их — с названием и ключевыми словами, взятыми из формы.
import { SITE, showForm } from './support/data.js';
import { expect, test } from './support/fixtures.js';

test.describe('Запомнить заполненное на странице', () => {
  test.beforeEach(async ({ extension, page }) => {
    await extension.setProfile({ 'First name': 'Ada' });
    await page.goto(SITE.extra);
    // Человек заполняет анкету руками.
    await page.getByLabel('First name').fill('Ada');
    await page.getByLabel('Phone').fill('+380 50 123 45 67');
    await page.getByLabel('Gender').fill('Female');
    await page.getByLabel('Preferred pronouns').selectOption('they');
    await page.getByLabel('Password').fill('correct horse battery');
  });

  test('показывает заполненные поля, которых расширение ещё не знает', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);

    await popup.learnButton.click();

    // «First name» в списке нет: значение для него уже сохранено.
    await expect(popup.learnedLabels).toHaveText(['Phone', 'Gender', 'Preferred pronouns', 'Already answered']);
    await expect(popup.learnedValue('Phone')).toHaveValue('+380 50 123 45 67');
    await expect(popup.learnedValue('Gender')).toHaveValue('Female');
    // У выпадающего списка запоминается видимый текст варианта, а не его внутренний код.
    await expect(popup.learnedValue('Preferred pronouns')).toHaveValue('They/them');
  });

  test('пароль не предлагается и никуда не попадает', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);

    await popup.learnButton.click();
    await popup.saveLearnedButton.click();

    await expect(popup.result).toHaveText('Запомнено полей: 4');
    expect(JSON.stringify(await extension.readStorage())).not.toContain('correct horse battery');
  });

  test('сохраняются только отмеченные поля, значение можно поправить', async ({ extension, page }) => {
    const before = (await extension.readStorage()).fields.length;
    const popup = await extension.openPopup(page);
    await popup.learnButton.click();

    await popup.learnedToggle('Already answered').uncheck();
    await popup.learnedToggle('Preferred pronouns').uncheck();
    await popup.learnedValue('Gender').fill('Woman');
    await popup.saveLearnedButton.click();

    await expect(popup.result).toHaveText('Запомнено полей: 2');
    const { fields } = await extension.readStorage();
    // Phone — существующее поле, Gender — новое, с ключевым словом из name="genderIdentity".
    expect(fields).toHaveLength(before + 1);
    expect(fields.find((f) => f.label === 'Phone').value).toBe('+380 50 123 45 67');
    expect(fields.at(-1)).toEqual({ label: 'Gender', value: 'Woman', keywords: 'gender identity' });
  });

  test('запомненные поля заполняются сами в следующей анкете', async ({ context, extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.learnButton.click();
    await popup.saveLearnedButton.click();
    await expect(popup.result).toHaveText('Запомнено полей: 4');

    const next = await context.newPage();
    await showForm(next, ['Gender', 'Phone number'], 'https://other.test/blank.html');
    const nextPopup = await extension.openPopup(next);
    await nextPopup.fill();

    await expect(next.getByLabel('Gender')).toHaveValue('Female');
    await expect(next.getByLabel('Phone number')).toHaveValue('+380 50 123 45 67');
  });

  test('если ничего не выбрано, сообщает об этом и ничего не сохраняет', async ({ extension, page }) => {
    const before = (await extension.readStorage()).fields;
    const popup = await extension.openPopup(page);
    await popup.learnButton.click();
    for (const label of ['Phone', 'Gender', 'Preferred pronouns', 'Already answered']) {
      await popup.learnedToggle(label).uncheck();
    }

    await popup.saveLearnedButton.click();

    await expect(popup.result).toHaveText('Ничего не выбрано');
    expect((await extension.readStorage()).fields).toEqual(before);
  });
});

test.describe('Запомнить заполненное: особые случаи', () => {
  test('на странице без новых заполненных полей так и сообщает', async ({ extension, page }) => {
    await extension.setProfile({ 'First name': 'Ada' });
    await showForm(page, ['First name', 'Gender']);
    await page.getByLabel('First name').fill('Ada');
    const popup = await extension.openPopup(page);

    await popup.learnButton.click();

    await expect(popup.result).toHaveText('Новых заполненных полей на странице нет');
    await expect(popup.saveLearnedButton).toBeHidden();
  });

  test('длинные ответы на открытые вопросы не предлагаются', async ({ extension, page }) => {
    await showForm(page, ['Gender', 'About you']);
    await page.getByLabel('Gender').fill('Female');
    await page.getByLabel('About you').fill('Очень длинный рассказ о себе. '.repeat(20));
    const popup = await extension.openPopup(page);

    await popup.learnButton.click();

    await expect(popup.learnedLabels).toHaveText(['Gender']);
  });

  test('значения из скрытых полей не читаются', async ({ extension, page }) => {
    await extension.setProfile({ Email: 'ada@example.com' });
    await page.goto(SITE.traps);
    // Сайт сам подставил значения в невидимые поля.
    await page.locator('[data-trap]:not([type="password"])').evaluateAll((inputs) => inputs.forEach((i) => (i.value = 'planted')));
    const popup = await extension.openPopup(page);

    await popup.learnButton.click();

    await expect(popup.result).toHaveText('Новых заполненных полей на странице нет');
  });

  test('на служебной странице кнопка отключена', async ({ extension }) => {
    const popup = await extension.openPopup();

    await expect(popup.learnButton).toBeDisabled();
  });
});
