// Телефон в поле, куда сайт сам подставил код страны («+49 »).
// Для человека такое поле пустое, значит, пустым его считает и расширение.
import { PROFILE, SITE } from './support/data.js';
import { expect, test } from './support/fixtures.js';

test.describe('Поле телефона с подставленным кодом страны', () => {
  test.beforeEach(async ({ extension, page }) => {
    await extension.setProfile(PROFILE);
    await page.goto(SITE.phone);
  });

  for (const prefix of ['+49 ', '+49', '+380 ', '+1 (', '+7-']) {
    test(`поле с «${prefix}» заполняется сохранённым номером`, async ({ extension, page }) => {
      const phone = page.getByLabel('Phone Number');
      await phone.fill(prefix);
      const popup = await extension.openPopup(page);

      await popup.fill();

      await expect(popup.result).toHaveText(/Phone/);
      // Номер вставляется целиком, а не приписывается к коду страны.
      await expect(phone).toHaveValue(PROFILE.Phone);
    });
  }

  test('уже введённый номер не перезаписывается', async ({ extension, page }) => {
    const phone = page.getByLabel('Phone Number');
    await phone.fill('+49 170 0000000');
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(page.getByLabel('First name')).toHaveValue('Ada');
    await expect(phone).toHaveValue('+49 170 0000000');
  });

  test('без сохранённого номера код страны остаётся на месте, а поле предлагается заполнить', async ({ extension, page }) => {
    await extension.setProfile({ Phone: '' });
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(page.getByLabel('Phone Number')).toHaveValue('+49 ');
    await expect(popup.missingLabels).toHaveText(['Phone']);
  });

  test('код страны не считается значением, которое ввёл человек', async ({ extension, page }) => {
    await extension.setProfile({ Phone: '', 'First name': '' });
    const popup = await extension.openPopup(page);

    await popup.learnButton.click();

    await expect(popup.result).toHaveText('Новых заполненных полей на странице нет');
  });

  test('автозаполнение при загрузке тоже заполняет такое поле', async ({ extension, page }) => {
    await extension.setSettings({ autoSites: ['jobs.test'] });
    await extension.expectAutoFillSites(['jobs.test']);

    await page.reload();

    await expect(page.getByLabel('Phone Number')).toHaveValue(PROFILE.Phone);
  });
});
