// Page Object страницы настроек.
import { expect } from '@playwright/test';

export class OptionsPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
    this.status = page.locator('#status');

    this.rows = page.locator('#rows .row');
    this.fieldCounter = page.locator('#count');
    this.addFieldButton = page.getByRole('button', { name: 'Добавить поле' });
    this.exportButton = page.getByRole('button', { name: 'Экспорт', exact: true });
    this.importButton = page.getByRole('button', { name: 'Импорт' });
    this.resetButton = page.getByRole('button', { name: 'Сбросить' });

    this.resumes = page.locator('#resumeList li');
    this.addResumeButton = page.getByRole('button', { name: 'Добавить файл' });

    this.applications = page.locator('#appRows .app-row');
    this.exportApplicationsButton = page.getByRole('button', { name: 'Экспорт в CSV' });

    this.overwriteToggle = page.getByLabel('Перезаписывать заполненные поля');
    this.syncToggle = page.getByLabel('Синхронизировать поля между устройствами');
    this.autoFillSites = page.locator('#sites li');
  }

  /** Страница загрузила данные и готова к работе. */
  async ready() {
    // Счётчик появляется вместе со строками полей; его текст зависит от языка, поэтому ждём цифру.
    await expect(this.fieldCounter).toContainText(/\d/);
  }

  async labels() {
    return this.rows.getByPlaceholder('Напр. Salary expectations').evaluateAll((inputs) => inputs.map((i) => i.value));
  }

  /** Строка поля с таким названием. */
  async row(label) {
    const index = (await this.labels()).indexOf(label);
    if (index < 0) throw new Error(`На странице настроек нет поля «${label}»`);
    const row = this.rows.nth(index);
    return {
      row,
      label: row.getByPlaceholder('Напр. Salary expectations'),
      value: row.getByPlaceholder('Ваше значение'),
      keywords: row.getByPlaceholder('Необязательно: синонимы через запятую, -минус-слова'),
      remove: row.getByTitle('Удалить поле'),
    };
  }

  async setValue(label, value) {
    const { value: input } = await this.row(label);
    await input.fill(value);
  }

  /** Выбирает файл в системном окне, которое открывает кнопка. */
  async chooseFile(button, file) {
    const chooser = this.page.waitForEvent('filechooser');
    await button.click();
    await (await chooser).setFiles(file);
  }

  /** Нажимает кнопку и возвращает текст скачанного файла. */
  async download(button) {
    const pending = this.page.waitForEvent('download');
    await button.click();
    const download = await pending;
    const chunks = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk);
    return { name: download.suggestedFilename(), text: Buffer.concat(chunks).toString('utf8') };
  }

  /** Отвечает на следующий confirm/alert и возвращает его текст. */
  nextDialog(action = 'accept') {
    return new Promise((resolve) => {
      this.page.once('dialog', async (dialog) => {
        const message = dialog.message();
        await dialog[action]();
        resolve(message);
      });
    });
  }
}
