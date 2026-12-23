// Page Object окна расширения: знает, где что находится на странице.
// Поменялась вёрстка — правится этот файл, а не каждый тест.
export class PopupPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
    // Элементы ищем так, как их видит человек: по роли и подписи, а не по id и классам.
    this.fillButton = page.getByRole('button', { name: 'Заполнить форму' });
    this.logButton = page.getByRole('button', { name: 'Добавить отклик' });
    this.learnButton = page.getByRole('button', { name: 'Запомнить заполненное на странице' });
    this.saveLearnedButton = page.getByRole('button', { name: 'Сохранить выбранные' });
    this.settingsButton = page.getByRole('button', { name: 'Настройки' });
    this.resumeSelect = page.getByLabel('Резюме');
    this.autoFillToggle = page.getByLabel('Заполнять на этом сайте автоматически');
    // У строк состояния нет ни роли, ни подписи — здесь id оправдан.
    this.site = page.locator('#site');
    this.result = page.locator('#result');
    // Вторая строка под результатом: что произошло с откликом.
    this.logNote = page.locator('#logNote');
  }

  async fill() {
    await this.fillButton.click();
  }

  // ---------- поля, оставшиеся пустыми ----------

  get missingSection() {
    return this.page.getByRole('heading', { name: 'Остались пустыми' });
  }

  /** Подписи полей, которые окно предлагает запомнить. */
  get missingLabels() {
    return this.page.locator('#missingList li label span');
  }

  // ---------- поля, заполненные человеком вручную ----------

  get learnedLabels() {
    return this.page.locator('#learnedList li label span');
  }

  /** Значение, которое окно предлагает запомнить для поля. */
  learnedValue(label) {
    return this.page.locator('#learnedList').getByLabel(label, { exact: true });
  }

  /** Переключатель «запомнить это поле». */
  learnedToggle(label) {
    return this.page.getByLabel(`Запомнить «${label}»`);
  }

  /** Вписывает значение для поля из списка и сохраняет его. */
  async remember(label, value) {
    await this.page.locator('#missingList').getByLabel(label, { exact: true }).fill(value);
    await this.page.getByRole('button', { name: `Сохранить «${label}»` }).click();
  }
}
