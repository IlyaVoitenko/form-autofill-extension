// Переводы интерфейса. Тексты лежат в _locales/<язык>/messages.json — в том же формате,
// что понимает сам браузер (из них же берутся описание расширения и название команды).
//
// Свой загрузчик вместо chrome.i18n нужен ради выбора языка в настройках:
// chrome.i18n всегда берёт язык браузера и переключать его не умеет.

const AF_LANGS = {
  en: 'English',
  de: 'Deutsch',
  es: 'Español',
  fr: 'Français',
  it: 'Italiano',
  ja: '日本語',
  pl: 'Polski',
  pt_BR: 'Português (Brasil)',
  ru: 'Русский',
  tr: 'Türkçe',
  uk: 'Українська',
  zh_CN: '简体中文',
};

// Пусто — язык браузера. Тестовая сборка подставляет сюда свой язык, чтобы тесты
// не зависели от языка машины, на которой запущены.
const AF_FORCED_LANG = '';

let afLang = 'en';
let afMessages = {};
const afLoaded = {};

// «pt-PT» → pt_BR, «de-AT» → de, неизвестный язык → ''.
function afPickLang(wanted) {
  const code = String(wanted || '').replace('-', '_');
  if (!code) return '';
  if (Object.hasOwn(AF_LANGS, code)) return code;
  const base = code.split('_')[0].toLowerCase();
  if (Object.hasOwn(AF_LANGS, base)) return base;
  return Object.keys(AF_LANGS).find((lang) => lang.split('_')[0] === base) || '';
}

async function afReadMessages(lang) {
  if (!afLoaded[lang]) {
    const response = await fetch(chrome.runtime.getURL('_locales/' + lang + '/messages.json'));
    const raw = await response.json();
    const map = {};
    for (const key of Object.keys(raw)) map[key] = String(raw[key].message);
    afLoaded[lang] = map;
  }
  return afLoaded[lang];
}

// Вызывается перед первым текстом на экране. Порядок выбора: язык из настроек,
// затем язык браузера, затем английский.
async function afI18n() {
  const { settings } = await chrome.storage.local.get('settings');
  const lang =
    afPickLang(settings && settings.lang) ||
    afPickLang(AF_FORCED_LANG) ||
    afPickLang(chrome.i18n.getUILanguage()) ||
    'en';
  const base = await afReadMessages('en');
  // Чего нет в переводе — показываем по-английски, а не пустым местом.
  const own = lang === 'en' ? base : await afReadMessages(lang).catch(() => base);
  afMessages = { ...base, ...own };
  afLang = lang;
  return lang;
}

// afT('field_saved', 'Phone') → «Поле «Phone» сохранено». $1, $2 — места для подстановки.
function afT(key, ...subs) {
  const text = Object.hasOwn(afMessages, key) ? afMessages[key] : key;
  return text.replace(/\$(\d)/g, (whole, n) => (n - 1 < subs.length ? String(subs[n - 1]) : whole));
}

// Язык в виде, который понимают даты и атрибут lang: pt_BR → pt-BR.
function afLocale() {
  return afLang.replace('_', '-');
}

// Подставляет тексты в разметку: <h2 data-i18n="fields"></h2>.
// Из разметки в переводах разрешён только <code>…</code>; всё остальное выводится как текст.
function afApplyI18n(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) {
    el.textContent = '';
    for (const [i, part] of afT(el.dataset.i18n).split(/<code>(.*?)<\/code>/).entries()) {
      if (!part) continue;
      if (i % 2) {
        const code = document.createElement('code');
        code.textContent = part;
        el.append(code);
      } else {
        el.append(part);
      }
    }
  }
  document.documentElement.lang = afLocale();
}
