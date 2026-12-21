import { SITE } from './support/data.js';
import { expect, test } from './support/fixtures.js';

test.describe('Обычные выпадающие списки', () => {
  test.beforeEach(async ({ extension, page }) => {
    await extension.setProfile({ Country: 'Ukraine | UA | Україна', Nationality: 'Niger' });
    await page.goto(SITE.dropdowns);
    const popup = await extension.openPopup(page);
    await popup.fill();
    await expect(popup.result).toHaveText(/^Заполнено/);
  });

  test('вариант находится по тексту', async ({ page }) => {
    await expect(page.locator('#by-text')).toHaveValue('2');
  });

  test('вариант находится по коду в value, даже если текст — флаг', async ({ page }) => {
    await expect(page.locator('#by-value')).toHaveValue('UA');
  });

  test('подходит любой из вариантов значения, в том числе на другом языке', async ({ page }) => {
    await expect(page.locator('#localized')).toHaveValue('804');
  });

  test('список без подходящего варианта остаётся невыбранным', async ({ page }) => {
    await expect(page.locator('#no-match')).toHaveValue('');
  });

  test('точное совпадение важнее похожего названия', async ({ page }) => {
    await expect(page.locator('#exact')).toHaveValue('NE');
  });

  test('отключённый вариант не выбирается', async ({ page }) => {
    await expect(page.locator('#disabled-option')).toHaveValue('');
  });
});

test.describe('Самодельный выпадающий список', () => {
  test('печатает значение и выбирает подходящий вариант', async ({ extension, page }) => {
    await extension.setProfile({ City: 'Kyiv' });
    await page.goto(SITE.combobox);
    const popup = await extension.openPopup(page);

    await popup.fill();

    const city = page.getByRole('combobox', { name: 'City' });
    await expect(city).toHaveValue('Kyiv, Ukraine');
    // Значение поставил обработчик клика самой страницы, а не расширение напрямую.
    await expect(city).toHaveAttribute('data-chosen', 'Kyiv, Ukraine');
  });

  test('не кликает по варианту-ссылке, даже если он подходит точнее', async ({ extension, page }) => {
    await extension.setProfile({ City: 'Kyiv' });
    await page.goto(SITE.combobox);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.result).toHaveText('Заполнено — City');
    await expect(page).toHaveURL(SITE.combobox);
  });
});
