// Список сайтов с автозаполнением и трекер откликов.
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { fakeChrome } from './support/chrome-stub.js';
import { loadExtension, plain } from './support/load.js';

const EXPOSE = ['afSiteList', 'afAllowedSites', 'afSetSite', 'afCleanApps', 'afApps', 'afLogApp', 'AF_MAX_APPS'];

/** Свежий экземпляр кода и своё хранилище на каждый тест. */
function setup(options) {
  const chrome = fakeChrome(options);
  return { chrome, ...loadExtension({ files: ['trigger.js'], expose: EXPOSE, chrome }) };
}

describe('afSiteList — список сайтов из настроек', () => {
  const { afSiteList } = setup();

  it('возвращает сохранённые хосты', () => {
    assert.deepEqual(plain(afSiteList({ autoSites: ['jobs.example.com', 'boards.greenhouse.io'] })), [
      'jobs.example.com',
      'boards.greenhouse.io',
    ]);
  });

  it('убирает повторы', () => {
    assert.deepEqual(plain(afSiteList({ autoSites: ['a.com', 'a.com', 'b.com'] })), ['a.com', 'b.com']);
  });

  // Из хоста собирается шаблон вида https://<хост>/*, поэтому в нём не должно быть
  // ничего, что этот шаблон расширит или сломает.
  it('отбрасывает всё, что не похоже на имя хоста', () => {
    const hostile = ['*', '*.com', 'a.com/*', 'https://a.com', 'a.com:8080', ' a.com', '', '-a.com', 'a.com-', 42, null];

    assert.deepEqual(plain(afSiteList({ autoSites: hostile })), []);
  });

  for (const settings of [undefined, null, {}, { autoSites: 'a.com' }, { autoSites: { 0: 'a.com' } }]) {
    it(`возвращает пустой список для настроек ${JSON.stringify(settings)}`, () => {
      assert.deepEqual(plain(afSiteList(settings)), []);
    });
  }
});

describe('afAllowedSites — сайт разрешён, только если он в списке И браузер выдал доступ', () => {
  it('возвращает хосты, на которые есть доступ', async () => {
    const { afAllowedSites } = setup({
      local: { settings: { autoSites: ['granted.com', 'revoked.com'] } },
      granted: ['https://granted.com/*'],
    });

    assert.deepEqual(plain(await afAllowedSites()), ['granted.com']);
  });

  it('не считает разрешённым сайт, которого нет в списке, даже при выданном доступе', async () => {
    const { afAllowedSites } = setup({ local: { settings: { autoSites: [] } }, granted: ['https://granted.com/*'] });

    assert.deepEqual(plain(await afAllowedSites()), []);
  });
});

describe('afSetSite — включение и выключение сайта', () => {
  it('добавляет сайт и не трогает остальные настройки', async () => {
    const { chrome, afSetSite } = setup({ local: { settings: { overwrite: true, autoSites: ['a.com'] } } });

    await afSetSite('b.com', true);

    assert.deepEqual(chrome.storage.local.dump().settings, { overwrite: true, autoSites: ['a.com', 'b.com'] });
  });

  it('не добавляет сайт второй раз', async () => {
    const { chrome, afSetSite } = setup({ local: { settings: { autoSites: ['a.com'] } } });

    await afSetSite('a.com', true);

    assert.deepEqual(chrome.storage.local.dump().settings.autoSites, ['a.com']);
  });

  it('убирает сайт', async () => {
    const { chrome, afSetSite } = setup({ local: { settings: { autoSites: ['a.com', 'b.com'] } } });

    await afSetSite('a.com', false);

    assert.deepEqual(chrome.storage.local.dump().settings.autoSites, ['b.com']);
  });

  it('не сохраняет некорректный хост', async () => {
    const { chrome, afSetSite } = setup();

    await afSetSite('*.com', true);

    assert.deepEqual(chrome.storage.local.dump(), {});
  });
});

describe('afCleanApps — очистка списка откликов', () => {
  const { afCleanApps, AF_MAX_APPS } = setup();
  const app = (extra = {}) => ({
    id: 'id-1',
    ts: 1700000000000,
    title: 'Frontend Developer',
    url: 'https://jobs.example.com/frontend',
    host: 'jobs.example.com',
    resume: 'CV EN',
    status: 'interview',
    ...extra,
  });

  it('сохраняет корректную запись без изменений', () => {
    assert.deepEqual(plain(afCleanApps([app()])), [app()]);
  });

  // Адрес потом становится ссылкой на странице настроек.
  for (const url of ['javascript:alert(1)', 'data:text/html,<script>', 'chrome://settings', 'file:///etc/passwd', '', undefined]) {
    it(`отбрасывает запись с адресом ${JSON.stringify(url)}`, () => {
      assert.deepEqual(plain(afCleanApps([app({ url })])), []);
    });
  }

  it('заменяет неизвестный статус на «отправлено»', () => {
    const [cleaned] = afCleanApps([app({ status: 'hired<script>' })]);

    assert.equal(cleaned.status, 'sent');
  });

  it('не принимает за статус встроенные свойства объекта', () => {
    const [cleaned] = afCleanApps([app({ status: 'constructor' })]);

    assert.equal(cleaned.status, 'sent');
  });

  it('обрезает длинные строки и убирает лишние свойства', () => {
    const [cleaned] = afCleanApps([app({ title: 'T'.repeat(999), resume: 'R'.repeat(999), extra: 'x' })]);

    assert.equal(cleaned.title.length, 200);
    assert.equal(cleaned.resume.length, 100);
    assert.equal('extra' in cleaned, false);
  });

  it('ограничивает количество записей', () => {
    const many = Array.from({ length: AF_MAX_APPS + 10 }, (_, i) => app({ id: 'id-' + i }));

    assert.equal(afCleanApps(many).length, AF_MAX_APPS);
  });

  it('возвращает пустой список, если данные повреждены', () => {
    assert.deepEqual(plain(afCleanApps('не список')), []);
  });
});

describe('afLogApp — запись отклика', () => {
  let chrome;
  let afLogApp;
  let afApps;

  // Общая подготовка — в beforeEach, чтобы каждый тест начинал с чистого хранилища.
  beforeEach(() => {
    ({ chrome, afLogApp, afApps } = setup());
  });

  it('сохраняет страницу, резюме и статус «отправлено»', async () => {
    await afLogApp({ url: 'https://jobs.example.com/frontend', title: 'Frontend Developer' }, 'CV EN');

    const [saved] = await afApps();
    assert.equal(saved.title, 'Frontend Developer');
    assert.equal(saved.url, 'https://jobs.example.com/frontend');
    assert.equal(saved.host, 'jobs.example.com');
    assert.equal(saved.resume, 'CV EN');
    assert.equal(saved.status, 'sent');
    assert.match(saved.id, /^[0-9a-f-]{36}$/);
    assert.ok(Math.abs(saved.ts - Date.now()) < 5000, 'время записи — сейчас');
  });

  it('сохраняет адрес без параметров и якоря — в них бывают личные токены', async () => {
    await afLogApp({ url: 'https://jobs.example.com/apply?token=SECRET&utm=x#step-2', title: 'Apply' });

    const [saved] = await afApps();
    assert.equal(saved.url, 'https://jobs.example.com/apply');
    assert.equal(JSON.stringify(chrome.storage.local.dump()).includes('SECRET'), false);
  });

  it('повторный отклик на ту же страницу заменяет прежнюю запись', async () => {
    await afLogApp({ url: 'https://jobs.example.com/a?x=1', title: 'Первая версия' });
    await afLogApp({ url: 'https://jobs.example.com/a?x=2', title: 'Вторая версия' });

    const apps = await afApps();
    assert.equal(apps.length, 1);
    assert.equal(apps[0].title, 'Вторая версия');
  });

  it('ставит новый отклик первым', async () => {
    await afLogApp({ url: 'https://a.example.com/', title: 'A' });
    await afLogApp({ url: 'https://b.example.com/', title: 'B' });

    assert.deepEqual((await afApps()).map((a) => a.title), ['B', 'A']);
  });

  it('подставляет имя сайта, если у страницы нет заголовка', async () => {
    await afLogApp({ url: 'https://jobs.example.com/x', title: '' });

    assert.equal((await afApps())[0].title, 'jobs.example.com');
  });

  for (const url of ['chrome://extensions', 'about:blank', 'file:///tmp/a.html']) {
    it(`отказывается записывать служебную страницу ${url}`, async () => {
      await assert.rejects(afLogApp({ url, title: 'x' }), { message: /служебная страница/ });
      assert.deepEqual(chrome.storage.local.dump(), {});
    });
  }
});
