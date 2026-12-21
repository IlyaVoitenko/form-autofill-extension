// Помощник для работы с расширением из тестов: подготовить данные, открыть его
// страницы, заглянуть в хранилище. В самих тестах остаётся только сценарий.
import { expect } from '@playwright/test';
import { OptionsPage } from '../pages/options-page.js';
import { PopupPage } from '../pages/popup-page.js';

export class Extension {
  /** @param {import('@playwright/test').BrowserContext} context */
  constructor(context, id) {
    this.context = context;
    this.id = id;
  }

  url(file) {
    return `chrome-extension://${this.id}/${file}`;
  }

  /**
   * Фоновый скрипт расширения. Браузер усыпляет его после простоя и будит заново,
   * поэтому ссылку на него нельзя хранить — каждый раз берём актуальную.
   */
  async worker() {
    return this.context.serviceWorkers()[0] ?? (await this.context.waitForEvent('serviceworker'));
  }

  // ---------- хранилище ----------

  async readStorage() {
    const worker = await this.worker();
    return worker.evaluate(() => chrome.storage.local.get(null));
  }

  async writeStorage(items) {
    const worker = await this.worker();
    await worker.evaluate((data) => chrome.storage.local.set(data), items);
  }

  /** Что лежит в аккаунте браузера (chrome.storage.sync). В тестах это локальная копия. */
  async readSyncStorage() {
    const worker = await this.worker();
    return worker.evaluate(() => chrome.storage.sync.get(null));
  }

  /** Имитация другого устройства: кладёт поля в аккаунт браузера. */
  async pushFromAnotherDevice(fields) {
    const worker = await this.worker();
    await worker.evaluate((list) => afSyncPush(list), fields);
  }

  /** Дожидается, пока расширение обработает то, что лежит в аккаунте. */
  async applySync() {
    const worker = await this.worker();
    await worker.evaluate(() => applySync());
  }

  async listResumes() {
    const worker = await this.worker();
    return worker.evaluate(() => afResumes.list());
  }

  async setSettings(patch) {
    const { settings = {} } = await this.readStorage();
    await this.writeStorage({ settings: { ...settings, ...patch } });
  }

  /**
   * Вписывает значения в стандартные поля, как это сделал бы пользователь в настройках.
   *   await extension.setProfile({ 'First name': 'Ada', Email: 'ada@example.com' });
   * Опечатка в названии поля — ошибка, а не тихо пропущенное значение.
   */
  async setProfile(values) {
    const { fields } = await this.readStorage();
    for (const [label, value] of Object.entries(values)) {
      const field = fields.find((f) => f.label === label);
      if (!field) throw new Error(`В настройках нет поля «${label}». Есть: ${fields.map((f) => f.label).join(', ')}`);
      field.value = value;
    }
    await this.writeStorage({ fields });
  }

  /** Добавляет своё поле в конец списка. */
  async addField(field) {
    const { fields } = await this.readStorage();
    await this.writeStorage({ fields: [...fields, { label: '', value: '', keywords: '', ...field }] });
  }

  /** Кладёт резюме в хранилище расширения и возвращает его id. */
  async addResume({ name, text }) {
    const worker = await this.worker();
    return worker.evaluate((file) => afResumes.add(new File([file.text], file.name)), { name, text });
  }

  // ---------- страницы расширения ----------

  /**
   * Открывает окно расширения для указанной вкладки.
   *
   * Настоящее всплывающее окно Playwright не видит, поэтому popup.html открывается
   * обычной вкладкой. Из-за этого «активной вкладкой» для него была бы она сама —
   * подменяем один-единственный ответ: на вопрос «какая вкладка активна» возвращаем
   * вкладку с проверяемой страницей. Всё остальное в окне работает как у пользователя.
   *
   * @param {import('@playwright/test').Page} [target] без неё окно откроется «над самим собой»
   */
  async openPopup(target) {
    const page = await this.context.newPage();
    if (target) {
      const url = new URL(target.url());
      await page.addInitScript(
        ({ pattern, exact }) => {
          const query = chrome.tabs.query.bind(chrome.tabs);
          chrome.tabs.query = async (info) => {
            if (!info || !info.active) return query(info);
            return (await query({ url: pattern })).filter((tab) => tab.url === exact);
          };
        },
        { pattern: url.origin + '/*', exact: target.url() }
      );
    }
    await page.goto(this.url('popup.html'));
    return new PopupPage(page);
  }

  async openOptions() {
    const page = await this.context.newPage();
    await page.goto(this.url('options.html'));
    const options = new OptionsPage(page);
    await options.ready();
    return options;
  }

  // ---------- действия пользователя, которые нельзя нажать ----------

  /**
   * Горячая клавиша Alt+Shift+F. Сочетания расширений обрабатывает сам браузер,
   * до страницы они не доходят, и Playwright нажать их не может. Поэтому отправляем
   * расширению то же событие, которое браузер отправил бы после нажатия.
   */
  async pressHotkey(page) {
    const worker = await this.worker();
    await worker.evaluate(async (url) => {
      const tabs = await chrome.tabs.query({});
      chrome.commands.onCommand.dispatch('fill-form', tabs.find((tab) => tab.url === url));
    }, page.url());
  }

  /** Ждёт, пока расширение подключит автозаполнение ровно к этим сайтам. */
  async expectAutoFillSites(hosts) {
    const worker = await this.worker();
    await expect
      .poll(() =>
        worker.evaluate(async () => {
          const scripts = await chrome.scripting.getRegisteredContentScripts();
          return scripts.flatMap((script) => script.matches).sort();
        })
      )
      .toEqual(hosts.map((host) => `https://${host}/*`).sort());
  }

  // ---------- взгляд со стороны страницы ----------
  // Скрипт расширения работает внутри чужой страницы, в изолированном окружении.
  // Два метода ниже запускают код в этом же окружении и показывают, что ему доступно.

  /** Пробует прочитать хранилище расширения изнутри страницы. */
  async readStorageFromPage(page) {
    const worker = await this.worker();
    return worker.evaluate(async (url) => {
      const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
      const [injection] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: async () => {
          try {
            return { ok: true, data: await chrome.storage.local.get(null) };
          } catch (error) {
            return { ok: false, error: error.message };
          }
        },
      });
      return injection.result;
    }, page.url());
  }

  /** Отправляет фоновому скрипту сообщение так, как это сделал бы скрипт на странице. */
  async sendMessageFromPage(page, message) {
    const worker = await this.worker();
    return worker.evaluate(
      async ({ url, message }) => {
        const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
        const [injection] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: async (msg) => (await chrome.runtime.sendMessage(msg)) ?? null,
          args: [message],
        });
        return injection.result;
      },
      { url: page.url(), message }
    );
  }
}
