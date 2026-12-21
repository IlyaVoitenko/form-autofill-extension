// Логика полей: очистка данных, шаблоны, варианты значения и выбор того, что отдать странице.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadExtension, plain } from './support/load.js';

const { afCleanFields, afValues, afPick, afResultText, AF_MAX_FIELDS, AF_MAX_LEN } = loadExtension({
  files: ['trigger.js'],
  expose: ['afCleanFields', 'afValues', 'afPick', 'afResultText', 'AF_MAX_FIELDS', 'AF_MAX_LEN'],
});

const field = (label, value = '', keywords = '') => ({ label, value, keywords });

describe('afCleanFields — очистка импортированных и синхронизированных полей', () => {
  it('оставляет только label, value и keywords', () => {
    const dirty = [{ label: 'Email', value: 'a@b.c', keywords: 'mail', __proto__: { evil: 1 }, onload: 'x', id: 7 }];

    assert.deepEqual(plain(afCleanFields(dirty)), [{ label: 'Email', value: 'a@b.c', keywords: 'mail' }]);
  });

  it('приводит значения к строкам, а пропущенные делает пустыми', () => {
    const cleaned = plain(afCleanFields([{ label: 42, value: null }]));

    assert.deepEqual(cleaned, [{ label: '42', value: '', keywords: '' }]);
  });

  it('выбрасывает всё, что не является объектом', () => {
    const cleaned = plain(afCleanFields([null, 'строка', 5, undefined, field('City')]));

    assert.deepEqual(cleaned, [field('City')]);
  });

  it('обрезает слишком длинные строки', () => {
    const [cleaned] = afCleanFields([field('L'.repeat(500), 'V'.repeat(AF_MAX_LEN + 50), 'K'.repeat(AF_MAX_LEN + 50))]);

    assert.equal(cleaned.label.length, 200);
    assert.equal(cleaned.value.length, AF_MAX_LEN);
    assert.equal(cleaned.keywords.length, AF_MAX_LEN);
  });

  it('ограничивает количество полей', () => {
    const many = Array.from({ length: AF_MAX_FIELDS + 25 }, (_, i) => field('Field ' + i));

    assert.equal(afCleanFields(many).length, AF_MAX_FIELDS);
  });

  // Один и тот же сценарий на разных входных данных — таблицей, а не копированием теста.
  for (const notAList of [null, undefined, {}, 'fields', 42]) {
    it(`отклоняет ${JSON.stringify(notAList)} вместо списка`, () => {
      assert.throws(() => afCleanFields(notAList), { message: /Ожидался список полей/ });
    });
  }
});

describe('afValues — что именно подставлять в поле', () => {
  it('возвращает значение как единственный вариант', () => {
    const email = field('Email', 'ada@example.com');

    assert.deepEqual(plain(afValues(email, [email])), ['ada@example.com']);
  });

  it('делит варианты по вертикальной черте и убирает пробелы', () => {
    const country = field('Country', ' Ukraine | UA |  Україна ');

    assert.deepEqual(plain(afValues(country, [country])), ['Ukraine', 'UA', 'Україна']);
  });

  it('пропускает пустые варианты', () => {
    const country = field('Country', 'Ukraine || | UA');

    assert.deepEqual(plain(afValues(country, [country])), ['Ukraine', 'UA']);
  });

  it('у пустого значения вариантов нет', () => {
    const empty = field('Phone', '   ');

    assert.deepEqual(plain(afValues(empty, [empty])), []);
  });

  describe('шаблоны {Название поля}', () => {
    const first = field('First name', 'Ada');
    const last = field('Last name', 'Lovelace');

    it('подставляет значения других полей', () => {
      const full = field('Full name', '{First name} {Last name}');

      assert.deepEqual(plain(afValues(full, [first, last, full])), ['Ada Lovelace']);
    });

    it('находит поле без учёта регистра и лишних пробелов', () => {
      const full = field('Full name', '{ first NAME }');

      assert.deepEqual(plain(afValues(full, [first, full])), ['Ada']);
    });

    it('берёт первый вариант поля, на которое ссылается', () => {
      const country = field('Country', 'Ukraine | UA');
      const location = field('Location', 'Kyiv, {Country}');

      assert.deepEqual(plain(afValues(location, [country, location])), ['Kyiv, Ukraine']);
    });

    it('убирает лишний пробел, если одно из полей пустое', () => {
      const full = field('Full name', '{First name} {Last name}');

      assert.deepEqual(plain(afValues(full, [first, field('Last name'), full])), ['Ada']);
    });

    it('оставляет ссылку на неизвестное поле как есть', () => {
      const full = field('Full name', '{Nickname}');

      assert.deepEqual(plain(afValues(full, [full])), ['{Nickname}']);
    });

    it('не зацикливается, когда поле ссылается на себя', () => {
      const loop = field('Loop', 'x {Loop}');

      assert.deepEqual(plain(afValues(loop, [loop])), ['x {Loop}']);
    });
  });
});

describe('afPick — значения только для полей, которые нашлись на странице', () => {
  const fields = [field('First name', 'Ada'), field('Phone', ''), field('Country', 'Ukraine | UA')];

  it('отдаёт значения и названия запрошенных полей', () => {
    assert.deepEqual(plain(afPick(fields, [0, 2])), {
      values: { 0: ['Ada'], 2: ['Ukraine', 'UA'] },
      labels: { 0: 'First name', 2: 'Country' },
    });
  });

  it('не отдаёт поля, которые страница не запросила', () => {
    const { values } = afPick(fields, [2]);

    assert.deepEqual(Object.keys(values), ['2']);
  });

  it('пропускает поля без значения', () => {
    assert.deepEqual(plain(afPick(fields, [1])), { values: {}, labels: {} });
  });

  // Номера полей присылает страница, то есть недоверенный код.
  it('игнорирует мусор вместо номеров полей', () => {
    const hostile = [-1, 3, 99, 0.5, '0', null, NaN, {}, 'constructor', '__proto__'];

    assert.deepEqual(plain(afPick(fields, hostile)), { values: {}, labels: {} });
  });

  for (const notAList of [undefined, null, '0', { 0: 0 }, 0]) {
    it(`ничего не отдаёт, если вместо списка пришло ${JSON.stringify(notAList)}`, () => {
      assert.deepEqual(plain(afPick(fields, notAList)), { values: {}, labels: {} });
    });
  }
});

describe('afResultText — сообщение о результате', () => {
  const cases = [
    [{ count: 2, labels: ['Email', 'Phone'], resume: null }, 'заполнено — Email, Phone'],
    [{ count: 0, labels: [], resume: 'CV EN' }, 'прикреплено резюме «CV EN»'],
    [{ count: 1, labels: ['Email'], resume: 'CV EN' }, 'заполнено — Email; прикреплено резюме «CV EN»'],
    [{ count: 0, labels: [], resume: null }, ''],
  ];

  for (const [result, expected] of cases) {
    it(`${JSON.stringify(result)} → «${expected}»`, () => {
      assert.equal(afResultText(result), expected);
    });
  }
});
