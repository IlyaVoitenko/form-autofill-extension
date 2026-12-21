// Синхронизация: поля режутся на части (у chrome.storage.sync лимит 8 КБ на запись),
// а всё, что пришло из аккаунта, считается недоверенным.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fakeChrome } from './support/chrome-stub.js';
import { loadExtension, plain } from './support/load.js';

function setup(sync = {}) {
  const chrome = fakeChrome({ sync });
  const api = loadExtension({
    files: ['trigger.js', 'sync.js'],
    expose: ['afSyncPush', 'afSyncPull', 'AF_SYNC_CHUNK', 'AF_SYNC_MAX_CHUNKS'],
    chrome,
  });
  return { chrome, stored: () => chrome.storage.sync.dump(), ...api };
}

const field = (label, value = '', keywords = '') => ({ label, value, keywords });
const chunkKeys = (stored) => Object.keys(stored).filter((k) => k !== 'af_meta').sort();

describe('afSyncPush + afSyncPull', () => {
  it('поля возвращаются такими же, какими были отправлены', async () => {
    const { afSyncPush, afSyncPull } = setup();
    const fields = [field('First name', 'Ada', 'first name, имя'), field('Country', 'Ukraine | UA')];

    await afSyncPush(fields);

    assert.deepEqual(plain(await afSyncPull()), fields);
  });

  it('большой список режется на части и собирается обратно без потерь', async () => {
    const { afSyncPush, afSyncPull, stored, AF_SYNC_CHUNK } = setup();
    // Кириллица и эмодзи: граница части может попасть в середину суррогатной пары.
    const fields = Array.from({ length: 40 }, (_, i) => field('Поле ' + i, 'Значение 🙂 ' + 'я'.repeat(100), 'ключ, слово'));

    await afSyncPush(fields);

    const saved = stored();
    assert.ok(saved.af_meta.n > 1, 'данные заняли несколько частей');
    assert.equal(chunkKeys(saved).length, saved.af_meta.n);
    for (const key of chunkKeys(saved)) assert.ok(saved[key].length <= AF_SYNC_CHUNK);
    assert.deepEqual(plain(await afSyncPull()), fields);
  });

  it('после уменьшения списка лишние части удаляются', async () => {
    const { afSyncPush, afSyncPull, stored } = setup();
    await afSyncPush(Array.from({ length: 40 }, (_, i) => field('Field ' + i, 'x'.repeat(200))));
    const before = stored().af_meta.n;

    await afSyncPush([field('Only', 'one')]);

    assert.ok(before > 1);
    assert.deepEqual(chunkKeys(stored()), ['af_0']);
    assert.deepEqual(plain(await afSyncPull()), [field('Only', 'one')]);
  });

  it('отправляются только очищенные поля', async () => {
    const { afSyncPush, afSyncPull } = setup();

    await afSyncPush([{ label: 'Email', value: 'a@b.c', keywords: '', secret: 'не должно уйти' }]);

    assert.deepEqual(plain(await afSyncPull()), [field('Email', 'a@b.c')]);
  });

  it('отказывается отправлять слишком большой объём и ничего не записывает', async () => {
    const { afSyncPush, stored } = setup();
    const huge = Array.from({ length: 200 }, (_, i) => field('Field ' + i, 'x'.repeat(2000)));

    await assert.rejects(afSyncPush(huge), { message: /слишком много данных/ });
    assert.deepEqual(stored(), {});
  });
});

describe('afSyncPull — данные из аккаунта недоверенные', () => {
  it('возвращает null, когда в аккаунте ничего нет', async () => {
    const { afSyncPull } = setup();

    assert.equal(await afSyncPull(), null);
  });

  const broken = {
    'не хватает части': { af_meta: { n: 2 }, af_0: '[{"label":"A"' },
    'часть не строка': { af_meta: { n: 1 }, af_0: { label: 'A' } },
    'испорченный JSON': { af_meta: { n: 1 }, af_0: '[{"label":' },
    'не список': { af_meta: { n: 1 }, af_0: '{"label":"A"}' },
    'нулевое число частей': { af_meta: { n: 0 } },
    'дробное число частей': { af_meta: { n: 1.5 }, af_0: '[]' },
    'число частей больше допустимого': { af_meta: { n: 41 } },
    'число частей строкой': { af_meta: { n: '1' }, af_0: '[]' },
    'метаданные не объект': { af_meta: 'oops', af_0: '[]' },
  };

  for (const [name, sync] of Object.entries(broken)) {
    it(`возвращает null: ${name}`, async () => {
      const { afSyncPull } = setup(sync);

      assert.equal(await afSyncPull(), null);
    });
  }

  it('чистит поля, записанные в аккаунт в обход расширения', async () => {
    const { afSyncPull } = setup({
      af_meta: { n: 1 },
      af_0: JSON.stringify([{ label: 'Email', value: 7, evil: true }, 'мусор', null]),
    });

    assert.deepEqual(plain(await afSyncPull()), [field('Email', '7')]);
  });
});
