import { PROFILE, SITE, showForm } from './support/data.js';
import { expect, test } from './support/fixtures.js';

test.describe('Заполнение анкеты', () => {
  // Одинаковая подготовка для всех тестов группы.
  test.beforeEach(async ({ extension, page }) => {
    await extension.setProfile(PROFILE);
    await page.goto(SITE.application);
  });

  test('находит поля по разным признакам и заполняет их', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);

    await popup.fill();

    const expected = [
      ['подпись через for', page.getByLabel('First name'), 'Ada'],
      ['подпись-обёртка', page.getByLabel('Last name'), 'Lovelace'],
      ['aria-label', page.getByLabel('Email address'), 'ada@example.com'],
      ['aria-labelledby', page.getByLabel('Phone number'), '+380 50 123 45 67'],
      ['placeholder', page.getByPlaceholder('City you live in'), 'Kyiv'],
      ['name в camelCase', page.locator('[name="linkedinProfile"]'), 'https://www.linkedin.com/in/ada-example'],
      ['id в snake_case', page.locator('#portfolio_url'), 'https://ada.example.com'],
      ['autocomplete', page.locator('[autocomplete="postal-code"]'), '01001'],
      ['data-testid', page.getByTestId('github-url'), 'https://github.com/ada-example'],
      ['текст рядом с полем', page.locator('.salary'), '5000 EUR'],
      ['многострочное поле', page.getByLabel('Street address'), '1 Example Street'],
      ['выпадающий список', page.getByLabel('Country'), 'UA'],
    ];
    for (const [how, field, value] of expected) {
      // soft: при ошибке тест продолжается и в отчёте видны сразу все несовпадения.
      await expect.soft(field, how).toHaveValue(value);
    }
  });

  test('показывает, какие поля заполнены', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.result).toHaveText(
      'Заполнено — First name, Last name, Email, Phone, City, LinkedIn, Portfolio / Website, ' +
        'Postal code, GitHub, Salary expectations, Address, Country'
    );
  });

  test('не трогает поля, которые к анкетным данным не относятся', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);

    await popup.fill();

    // Сначала дожидаемся, что заполнение прошло, — иначе проверка «поле пустое»
    // выполнилась бы раньше, чем расширение успело что-то сделать, и ничего бы не доказала.
    await expect(page.getByLabel('First name')).toHaveValue('Ada');
    for (const label of ['Password', 'Username', 'Company website', 'Address line 2', 'How did you hear about us?']) {
      await expect.soft(page.getByLabel(label), label).toHaveValue('');
    }
  });

  test('не перезаписывает уже заполненное поле', async ({ extension, page }) => {
    await extension.setProfile({ 'Notice period': '2 weeks' });
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(page.getByLabel('First name')).toHaveValue('Ada');
    await expect(page.getByLabel('Notice period')).toHaveValue('Already answered');
  });

  test('перезаписывает заполненное поле, если это включено в настройках', async ({ extension, page }) => {
    await extension.setProfile({ 'Notice period': '2 weeks' });
    await extension.setSettings({ overwrite: true });
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(page.getByLabel('Notice period')).toHaveValue('2 weeks');
  });

  test('при повторном запуске сообщает, что заполнять больше нечего', async ({ extension, page }) => {
    const popup = await extension.openPopup(page);
    await popup.fill();
    await expect(popup.result).toHaveText(/^Заполнено/);

    await popup.fill();

    await expect(popup.result).toHaveText('Подходящих пустых полей нет');
  });

  test('заполняет форму по горячей клавише и показывает уведомление на странице', async ({ extension, page }) => {
    await extension.pressHotkey(page);

    await expect(page.getByLabel('First name')).toHaveValue('Ada');
    await expect(page.getByText(/^Form Autofill: заполнено — First name, Last name/)).toBeVisible();
  });
});

test.describe('Распознавание подписей', () => {
  // Таблица «подпись в форме → какое поле из настроек должно подойти».
  // null — поле должно остаться пустым.
  const cases = [
    ['First name', 'First name'],
    ['Given name', 'First name'],
    ['Surname', 'Last name'],
    ['Your name', 'Full name'],
    ['Email address', 'Email'],
    ['Mobile number', 'Phone'],
    ['Country of residence', 'Country'],
    ['Where are you based?', 'City'],
    ['LinkedIn profile URL', 'LinkedIn'],
    ['Personal website', 'Portfolio / Website'],
    ['Street address', 'Address'],
    ['Postcode', 'Postal code'],
    ['ZIP / Postal code', 'Postal code'],
    ['PLZ', 'Postal code'],
    ['State/Province', 'State / Region'],
    ['Citizenship', 'Nationality'],
    ['Company name', 'Current company'],
    ['Current job title', 'Job title'],
    ['Expected salary', 'Salary expectations'],
    ['When can you start?', 'Notice period'],
    ['Are you legally authorized to work in the EU?', 'Work authorization'],
    ['Will you require visa sponsorship?', 'Visa sponsorship'],
    // русский и украинский
    ['Имя', 'First name'],
    ['Фамилия', 'Last name'],
    ['Прізвище', 'Last name'],
    ['Телефон', 'Phone'],
    ['Місто', 'City'],
    ['Почтовый индекс', 'Postal code'],
    // похожие, но чужие поля
    ['Username', null],
    ['Middle name', null],
    ['Company website', null],
    ['Address line 2', null],
    ['Phone country code', null],
    ['Name on card', null],
    ['How did you hear about us? LinkedIn', null],
    ['Favourite colour', null],
    // длинный вопрос: одиночное слово из него — не повод подставлять поле
    ['Please tell us why you would like to join our company and what attracts you here', null],
    ['Are you legally authorized to work in the country where this position is located?', 'Work authorization'],
  ];

  test('каждая подпись приводит к своему полю', async ({ extension, page }) => {
    // Значение каждого поля — его же название: по содержимому видно, что куда попало.
    const { fields } = await extension.readStorage();
    await extension.writeStorage({ fields: fields.map((field) => ({ ...field, value: field.label })) });
    await showForm(page, cases.map(([label]) => label));
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.result).toHaveText(/^Заполнено/);
    for (const [label, field] of cases) {
      await expect.soft(page.getByLabel(label, { exact: true }), `«${label}»`).toHaveValue(field ?? '');
    }
  });
});

test.describe('Значения', () => {
  test('шаблон собирает значение из других полей', async ({ extension, page }) => {
    await extension.setProfile({ 'First name': 'Ada', 'Last name': 'Lovelace' });
    await showForm(page, ['Full name']);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(page.getByLabel('Full name')).toHaveValue('Ada Lovelace');
  });

  test('в текстовое поле идёт первый из вариантов значения', async ({ extension, page }) => {
    await extension.setProfile({ Country: 'Ukraine | UA | Україна' });
    await showForm(page, ['Country']);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(page.getByLabel('Country')).toHaveValue('Ukraine');
  });

  test('своё поле находится по ключевым словам и уважает минус-слова', async ({ extension, page }) => {
    await extension.addField({ label: 'Favourite editor', value: 'Vim', keywords: 'editor, ide, -video' });
    await showForm(page, ['Preferred IDE', 'Video editor you use']);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(page.getByLabel('Preferred IDE')).toHaveValue('Vim');
    await expect(page.getByLabel('Video editor you use')).toHaveValue('');
  });

  test('без значений в настройках на странице без формы просит сначала их вписать', async ({ extension, page }) => {
    await extension.setProfile({ 'Full name': '' });
    await page.goto(SITE.plain);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.result).toHaveText('Сначала впишите значения в настройках');
  });

  test('на странице без подходящих полей сообщает, что заполнять нечего', async ({ extension, page }) => {
    await extension.setProfile(PROFILE);
    await page.goto(SITE.plain);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(popup.result).toHaveText('Подходящих пустых полей нет');
    await expect(page.getByLabel('Search')).toHaveValue('');
  });
});

test.describe('Устройство страницы', () => {
  test('сайт на фреймворке узнаёт о заполнении через события', async ({ extension, page }) => {
    await extension.setProfile({ Email: 'ada@example.com', Country: 'Ukraine' });
    await page.goto(SITE.events);
    const popup = await extension.openPopup(page);

    await popup.fill();

    // Состояние формы на этой странице меняется только по событию input.
    await expect(page.locator('#state')).toHaveText('{"email":"ada@example.com","country":"UA"}');
    // Проверяем только то, что важно сайту (input и change у каждого поля), а не весь
    // журнал целиком: точный порядок focus/blur — деталь реализации, тест на ней ломался бы зря.
    await expect(page.locator('#log')).toContainText('email:input email:change');
    await expect(page.locator('#log')).toContainText('country:input country:change');
  });

  test('заполняет поля внутри веб-компонента', async ({ extension, page }) => {
    await extension.setProfile({ Email: 'ada@example.com' });
    await page.goto(SITE.shadow);
    const popup = await extension.openPopup(page);

    await popup.fill();

    // Локаторы Playwright сами заглядывают в открытый shadow DOM.
    await expect(page.getByLabel('Email')).toHaveValue('ada@example.com');
  });

  test('заполняет формы, встроенные фреймом, в том числе с другого сайта', async ({ extension, page }) => {
    await extension.setProfile({ Email: 'ada@example.com', 'First name': 'Ada' });
    await page.goto(SITE.frames);
    const popup = await extension.openPopup(page);

    await popup.fill();

    await expect(page.getByLabel('Email')).toHaveValue('ada@example.com');
    await expect(page.frameLocator('[title="same-site"]').getByLabel('First name')).toHaveValue('Ada');
    await expect(page.frameLocator('[title="other-site"]').getByLabel('First name')).toHaveValue('Ada');
  });
});
