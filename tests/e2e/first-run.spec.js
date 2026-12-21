import { DEFAULT_LABELS } from './support/defaults.js';
import { expect, firstRunPage, test } from './support/fixtures.js';
import { OptionsPage } from './pages/options-page.js';

// Здесь фикстура extension не используется: она как раз закрывает вкладку,
// которую этот тест проверяет.
test('после установки открываются настройки со стандартным набором полей', async ({ context }) => {
  const page = await firstRunPage(context);
  const options = new OptionsPage(page);
  await options.ready();

  await expect(page).toHaveTitle('Form Autofill — настройки');
  expect(await options.labels()).toEqual(DEFAULT_LABELS);
  // Заполнено одно поле: «Full name» собирается из имени и фамилии.
  await expect(options.fieldCounter).toHaveText(`1 из ${DEFAULT_LABELS.length} заполнено`);
});
