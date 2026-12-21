// Запоминание поля из окна расширения. Подписи и ключевые слова приходят со страницы,
// поэтому здесь много проверок на недоверенные данные.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fakeChrome } from './support/chrome-stub.js';
import { loadExtension, plain } from './support/load.js';

function setup(fields) {
  const chrome = fakeChrome({ local: fields ? { fields } : {} });
  const api = loadExtension({
    files: ['trigger.js'],
    expose: ['afCleanMissing', 'afNewKeywords', 'afRemember', 'AF_MAX_MISSING', 'AF_MAX_FIELDS'],
    chrome,
  });
  return { chrome, saved: () => chrome.storage.local.dump().fields, ...api };
}

const field = (label, value = '', keywords = '') => ({ label, value, keywords });

describe('afCleanMissing — список пустых полей от страницы', () => {
  const { afCleanMissing, AF_MAX_MISSING } = setup();

  it('сохраняет корректную запись и добавляет номер фрейма', () => {
    const list = [{ id: 0, index: null, label: 'Gender', keywords: ['gender identity'] }];

    assert.deepEqual(plain(afCleanMissing(7, list)), [
      { frameId: 7, id: 0, index: null, label: 'Gender', keywords: ['gender identity'] },
    ]);
  });

  it('схлопывает пробелы в подписи и обрезает её', () => {
    const [item] = afCleanMissing(0, [{ id: 0, label: '  Date \n of   birth ' + 'x'.repeat(200) }]);

    assert.ok(item.label.startsWith('Date of birth x'));
    assert.equal(item.label.length, 80);
  });

  it('нормализует ключевые слова и выбрасывает слишком короткие', () => {
    const [item] = afCleanMissing(0, [{ id: 0, label: 'X1', keywords: ['Gender-Identity', 'ab', null, 'K'.repeat(100)] }]);

    assert.deepEqual(plain(item.keywords), ['gender identity', 'k'.repeat(40)]);
  });

  it('берёт не больше четырёх ключевых слов', () => {
    const [item] = afCleanMissing(0, [{ id: 0, label: 'X1', keywords: ['aaa', 'bbb', 'ccc', 'ddd', 'eee', 'fff'] }]);

    assert.deepEqual(plain(item.keywords), ['aaa', 'bbb', 'ccc', 'ddd']);
  });

  for (const broken of [{ id: 0 }, { id: 0, label: '   ' }, { id: -1, label: 'A1' }, { id: '0', label: 'A1' }, { id: 1.5, label: 'A1' }, null, 'x']) {
    it(`отбрасывает запись ${JSON.stringify(broken)}`, () => {
      assert.deepEqual(plain(afCleanMissing(0, [broken])), []);
    });
  }

  it('некорректный номер поля заменяет на «нового поля нет в настройках»', () => {
    for (const index of [-1, 2.5, '3', {}, undefined]) {
      assert.equal(afCleanMissing(0, [{ id: 0, index, label: 'A1' }])[0].index, null);
    }
  });

  it('ограничивает длину списка', () => {
    const many = Array.from({ length: 50 }, (_, id) => ({ id, label: 'Field ' + id }));

    assert.equal(afCleanMissing(0, many).length, AF_MAX_MISSING);
  });

  for (const notAList of [undefined, null, {}, 'list']) {
    it(`возвращает пустой список для ${JSON.stringify(notAList)}`, () => {
      assert.deepEqual(plain(afCleanMissing(0, notAList)), []);
    });
  }
});

describe('afNewKeywords — ключевые слова нового поля', () => {
  const { afNewKeywords } = setup();
  const existing = [field('Email', '', 'email, e-mail, почта'), field('Full name', '', 'your name, -company')];

  it('оставляет слова, которых ещё нет у других полей', () => {
    assert.deepEqual(plain(afNewKeywords(['gender identity'], 'Gender', existing)), ['gender identity']);
  });

  // Иначе страница могла бы подсунуть name="email", и новое поле перехватывало бы чужие формы.
  it('отбрасывает слова, по которым уже находится другое поле', () => {
    assert.deepEqual(plain(afNewKeywords(['email', 'E-Mail', 'your name', 'full name'], 'Colour', existing)), []);
  });

  it('отбрасывает и чужие минус-слова', () => {
    assert.deepEqual(plain(afNewKeywords(['company'], 'Colour', existing)), []);
  });

  it('не повторяет название самого поля и убирает дубликаты', () => {
    assert.deepEqual(plain(afNewKeywords(['Gender', 'pronouns', 'Pronouns'], 'Gender', existing)), ['pronouns']);
  });

  it('понимает отсутствие ключевых слов', () => {
    assert.deepEqual(plain(afNewKeywords(undefined, 'Gender', existing)), []);
  });
});

describe('afRemember — сохранение значения', () => {
  it('добавляет новое поле в конец списка', async () => {
    const { afRemember, saved } = setup([field('Email', 'a@b.c')]);

    const result = await afRemember({ index: null, label: 'Gender', keywords: ['gender identity'] }, ' Female ');

    assert.equal(result.index, 1);
    assert.deepEqual(saved(), [field('Email', 'a@b.c'), field('Gender', 'Female', 'gender identity')]);
  });

  it('вписывает значение в существующее поле по его номеру', async () => {
    const { afRemember, saved } = setup([field('Email', 'a@b.c'), field('Phone', '', 'phone, mobile')]);

    const result = await afRemember({ index: 1, label: 'Phone', keywords: [] }, '+380');

    assert.equal(result.index, 1);
    assert.deepEqual(saved(), [field('Email', 'a@b.c'), field('Phone', '+380', 'phone, mobile')]);
  });

  // Между показом списка и сохранением настройки могли измениться — номер поля уже не тот.
  it('если номер устарел, находит поле по названию', async () => {
    const { afRemember, saved } = setup([field('Phone', ''), field('Email', 'a@b.c')]);

    await afRemember({ index: 1, label: 'phone', keywords: [] }, '+380');

    assert.deepEqual(saved(), [field('Phone', '+380'), field('Email', 'a@b.c')]);
  });

  it('не затирает чужое поле, если номер указывает на поле с другим названием', async () => {
    const { afRemember, saved } = setup([field('Email', 'a@b.c')]);

    await afRemember({ index: 0, label: 'Gender', keywords: [] }, 'Female');

    assert.deepEqual(saved(), [field('Email', 'a@b.c'), field('Gender', 'Female')]);
  });

  it('работает, когда в настройках ещё ничего нет', async () => {
    const { afRemember, saved } = setup();

    await afRemember({ index: null, label: 'Gender', keywords: [] }, 'Female');

    assert.deepEqual(saved(), [field('Gender', 'Female')]);
  });

  for (const [why, item, value, message] of [
    ['пустое значение', { label: 'Gender' }, '   ', /впишите значение/],
    ['нет названия', { label: '  ' }, 'x', /нет названия/],
  ]) {
    it(`отказывается сохранять: ${why}`, async () => {
      const { afRemember, saved } = setup([field('Email', 'a@b.c')]);

      await assert.rejects(afRemember(item, value), { message });
      assert.deepEqual(saved(), [field('Email', 'a@b.c')]);
    });
  }

  it('не добавляет поле сверх лимита', async () => {
    const { afRemember, AF_MAX_FIELDS } = setup(Array.from({ length: 200 }, (_, i) => field('Field ' + i)));

    assert.equal(AF_MAX_FIELDS, 200);
    await assert.rejects(afRemember({ label: 'One more' }, 'x'), { message: /слишком много полей/ });
  });
});
