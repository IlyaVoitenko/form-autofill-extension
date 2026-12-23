// Переводы: все языки полные и согласованные, а код не ссылается на несуществующие тексты.
// Эти проверки ловят типичную поломку: добавили строку в один язык и забыли про остальные.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadExtension, messages, plain } from './support/load.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LOCALES = readdirSync(path.join(ROOT, '_locales')).sort();
const EN = messages('en');

const { AF_LANGS, afPickLang } = loadExtension({ files: ['i18n.js'], expose: ['AF_LANGS', 'afPickLang'] });
const placeholders = (text) => [...new Set(text.match(/\$\d/g) || [])].sort();
const codeParts = (text) => [...text.matchAll(/<code>(.*?)<\/code>/g)].map((m) => m[1]).sort();

describe('список языков', () => {
  it('в настройках предлагаются ровно те языки, для которых есть перевод', () => {
    assert.deepEqual(Object.keys(plain(AF_LANGS)).sort(), LOCALES);
  });

  it('есть английский — на нём показывается всё, чего нет в выбранном языке', () => {
    assert.ok(LOCALES.includes('en'));
    assert.equal(JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).default_locale, 'en');
  });
});

for (const lang of LOCALES) {
  describe(`перевод ${lang}`, () => {
    const own = messages(lang);

    it('содержит те же ключи, что и английский', () => {
      assert.deepEqual(Object.keys(own).sort(), Object.keys(EN).sort());
    });

    it('не содержит пустых текстов', () => {
      const empty = Object.keys(own).filter((key) => !own[key].trim());
      assert.deepEqual(empty, []);
    });

    it('использует те же места подстановки ($1, $2), что и английский', () => {
      for (const key of Object.keys(EN)) {
        assert.deepEqual(placeholders(own[key] || ''), placeholders(EN[key]), key);
      }
    });

    it('не переводит примеры кода и не добавляет другой разметки', () => {
      for (const key of Object.keys(EN)) {
        assert.deepEqual(codeParts(own[key] || ''), codeParts(EN[key]), key);
        assert.doesNotMatch((own[key] || '').replace(/<\/?code>/g, ''), /<[a-z/!]/i, key);
      }
    });

    it('описание для магазина расширений укладывается в 132 знака', () => {
      assert.ok(own.ext_description.length <= 132, `${own.ext_description.length} знаков`);
    });
  });
}

describe('ключи в коде', () => {
  const files = readdirSync(ROOT).filter((name) => /\.(js|html)$/.test(name) && name !== 'playwright.config.js');
  const source = files.map((name) => readFileSync(path.join(ROOT, name), 'utf8')).join('\n');
  const used = new Set([
    ...[...source.matchAll(/afT\(\s*'([a-z0-9_]+)'/g)].map((m) => m[1]),
    ...[...source.matchAll(/data-i18n="([a-z0-9_]+)"/g)].map((m) => m[1]),
    ...[...source.matchAll(/__MSG_([a-z0-9_]+)__/g)].map((m) => m[1]),
    ...[...readFileSync(path.join(ROOT, 'manifest.json'), 'utf8').matchAll(/__MSG_([a-z0-9_]+)__/g)].map((m) => m[1]),
    // Ключи, которые выбираются выражением вида afT(условие ? 'a' : 'b') или лежат в таблицах.
    ...[...source.matchAll(/'((?:status|log|col|csv|field|app|no|err)_[a-z0-9_]+)'/g)].map((m) => m[1]),
    ...[...source.matchAll(/\? '([a-z_]+)' : '([a-z_]+)'/g)].flatMap((m) => [m[1], m[2]]),
    'resume',
  ]);

  it('каждый ключ, на который ссылается код, есть в переводах', () => {
    const missing = [...used].filter((key) => !Object.hasOwn(EN, key));
    assert.deepEqual(missing, []);
  });

  it('в переводах нет текстов, которые нигде не используются', () => {
    const unused = Object.keys(EN).filter((key) => !used.has(key));
    assert.deepEqual(unused, []);
  });
});

describe('afT — подстановка значений', () => {
  const { afT } = loadExtension({ files: ['trigger.js'], expose: ['afT'] });

  it('подставляет значения на места $1 и $2', () => {
    assert.equal(afT('count_filled', 3, 22), '3 из 22 заполнено');
  });

  it('значение со знаком $ вставляется как есть, без повторной подстановки', () => {
    assert.equal(afT('field_saved', 'Salary $1 $2'), 'Поле «Salary $1 $2» сохранено');
  });

  it('без значения оставляет место подстановки нетронутым', () => {
    assert.equal(afT('result_filled'), 'заполнено — $1');
  });

  it('для неизвестного ключа возвращает сам ключ, а не падает', () => {
    assert.equal(afT('no_such_key'), 'no_such_key');
    assert.equal(afT('constructor'), 'constructor');
  });

  it('тексты берутся на выбранном языке', () => {
    const german = loadExtension({ files: ['trigger.js'], expose: ['afResultText'], lang: 'de' });
    assert.equal(german.afResultText({ count: 1, labels: ['Email'], resume: 'CV' }), 'ausgefüllt — Email; Lebenslauf „CV“ angehängt');
  });
});

describe('afPickLang — выбор языка по языку браузера', () => {
  const cases = [
    ['ru', 'ru'],
    ['ru-RU', 'ru'],
    ['de-AT', 'de'],
    ['en-GB', 'en'],
    ['pt-BR', 'pt_BR'],
    ['pt-PT', 'pt_BR'],
    ['pt', 'pt_BR'],
    ['zh-CN', 'zh_CN'],
    ['zh-TW', 'zh_CN'],
    ['uk', 'uk'],
    ['xx', ''],
    ['', ''],
    [undefined, ''],
    ['constructor', ''],
  ];
  for (const [wanted, expected] of cases) {
    it(`${JSON.stringify(wanted)} → ${JSON.stringify(expected)}`, () => {
      assert.equal(afPickLang(wanted), expected);
    });
  }
});
