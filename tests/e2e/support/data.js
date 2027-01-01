// Тестовые данные в одном месте: один вымышленный человек на все тесты.
// Реальных имён, почт и телефонов в тестах быть не должно.
export const PROFILE = {
  'First name': 'Ada',
  'Last name': 'Lovelace',
  Email: 'ada@example.com',
  Phone: '+380 50 123 45 67',
  Country: 'Ukraine | UA | Україна',
  City: 'Kyiv',
  LinkedIn: 'https://www.linkedin.com/in/ada-example',
  'Portfolio / Website': 'https://ada.example.com',
  GitHub: 'https://github.com/ada-example',
  Address: '1 Example Street',
  'Postal code': '01001',
  Nationality: 'Niger',
  'Job title': 'Engineer',
  'Salary expectations': '5000 EUR',
  Telegram: '@ada_example',
};

export const SITE = {
  application: 'https://jobs.test/application.html',
  blank: 'https://jobs.test/blank.html',
  combobox: 'https://jobs.test/combobox.html',
  dropdowns: 'https://jobs.test/dropdowns.html',
  events: 'https://jobs.test/events.html',
  extra: 'https://jobs.test/extra.html',
  frames: 'https://jobs.test/frames.html',
  phone: 'https://jobs.test/phone.html',
  plain: 'https://jobs.test/plain.html',
  shadow: 'https://jobs.test/shadow.html',
  steps: 'https://jobs.test/steps.html',
  traps: 'https://jobs.test/traps.html',
  upload: 'https://jobs.test/upload.html',
  vacancy: 'https://jobs.test/vacancy.html',
};

/**
 * Показывает на странице форму из одних подписанных полей — когда тесту нужна
 * своя маленькая форма и заводить ради неё отдельный файл незачем.
 * Поля создаются через DOM, а не строкой HTML: подписи не нужно экранировать.
 */
export async function showForm(page, labels, url = SITE.blank) {
  await page.goto(url);
  await page.evaluate((list) => {
    const form = document.createElement('form');
    for (const text of list) {
      const label = document.createElement('label');
      label.style.display = 'block';
      label.append(text + ' ', document.createElement('input'));
      form.append(label);
    }
    document.body.append(form);
  }, labels);
}
