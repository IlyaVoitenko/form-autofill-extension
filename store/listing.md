# Chrome Web Store — что вписывать в карточку

Шпаргалка для заполнения Developer Dashboard. Тексты на английском вписываются как есть;
русские пояснения — для вас. Поля идут в том порядке, в каком их спрашивает панель.

Архив для загрузки собирается командой `npm run package` и появляется в `dist/`.

## Вкладка «Store listing»

**Название** — берётся из манифеста: `Form Autofill`.

**Краткое описание** — берётся из переводов (`ext_description`) автоматически для всех 12 языков,
вписывать вручную не нужно. Английский вариант:

> Fills in job application forms with your saved details in one click. Your data stays in your browser.

**Категория:** Workflow & Planning (запасной вариант — Tools). Категории в магазине идут одним списком, раздела Productivity больше нет.

**Язык по умолчанию:** English.

**Подробное описание (English):**

```
Applying for jobs means typing the same things over and over: name, email, phone, city, LinkedIn, salary expectations. Form Autofill fills them in for you and keeps a list of where you applied.

HOW IT WORKS
• Enter your details once in the settings.
• Open a job application form and click the extension, or press Alt+Shift+F.
• The fields it recognises are filled in. The ones it did not recognise are listed in the popup: type a value there and the extension remembers the field for next time.

WHAT IT CAN DO
• Fills in text fields, dropdowns and custom dropdowns, including forms inside Shadow DOM.
• Recognises fields by their labels in English, Russian and Ukrainian. You can add your own fields and keywords.
• Attaches the resume you chose to the resume upload field. Keep several resumes for different kinds of jobs.
• Adds every application to a list: date, job, site, resume and status (Sent, Interview, Offer, Rejected). The text of the job description is saved too, in case the page is removed later.
• Remembers what you typed by hand: fill in a form yourself once, then save those fields in one click.
• Can fill in forms automatically on sites you choose, including forms split into several steps.
• Optional sync of your fields between devices through your browser account.
• Export of your fields to a file and of your applications to CSV.
• Interface in 12 languages: English, German, Spanish, French, Italian, Japanese, Polish, Portuguese (Brazil), Russian, Turkish, Ukrainian and Simplified Chinese.

PRIVACY
• Your data is stored in your browser only. The extension has no server and cannot make network requests.
• No analytics, no ads, no third-party code.
• It runs only when you call it, and only on the current tab. Automatic filling works only on sites you turned it on for.
• A page receives only the values for the fields its form contains.
• Hidden, transparent and off-screen fields are never filled in, and passwords are never read or stored.

The source code is open: https://github.com/IlyaVoitenko/form-autofill-extension
```

**Подробное описание (Русский)** — добавляется в панели как перевод карточки:

```
Отклик на вакансию — это одни и те же поля снова и снова: имя, почта, телефон, город, LinkedIn, зарплатные ожидания. Form Autofill заполняет их за вас и ведёт список откликов.

КАК ЭТО РАБОТАЕТ
• Один раз впишите свои данные в настройках.
• Откройте анкету и нажмите на значок расширения или Alt+Shift+F.
• Распознанные поля заполнятся. Остальные появятся списком в окне расширения: впишите значение, и расширение запомнит поле на будущее.

ЧТО УМЕЕТ
• Заполняет текстовые поля, выпадающие списки и нестандартные списки, в том числе в Shadow DOM.
• Узнаёт поля по подписям на английском, русском и украинском. Можно добавлять свои поля и ключевые слова.
• Прикрепляет выбранное резюме к полю загрузки. Можно хранить несколько резюме под разные вакансии.
• Добавляет каждый отклик в список: дата, вакансия, сайт, резюме и статус (Отправлено, Интервью, Оффер, Отказ). Текст вакансии тоже сохраняется — на случай, если страницу удалят.
• Запоминает введённое вручную: заполните анкету один раз сами и сохраните эти поля одним нажатием.
• Может заполнять формы автоматически на выбранных вами сайтах, включая анкеты из нескольких шагов.
• По желанию синхронизирует поля между устройствами через аккаунт браузера.
• Экспорт полей в файл и откликов в CSV.
• Интерфейс на 12 языках.

ПРИВАТНОСТЬ
• Данные хранятся только в вашем браузере. У расширения нет сервера, сетевые запросы ему запрещены.
• Нет аналитики, рекламы и стороннего кода.
• Работает только по вашей команде и только на текущей вкладке. Автозаполнение — только на сайтах, где вы его включили.
• Страница получает значения лишь тех полей, что есть в её форме.
• Скрытые, прозрачные и вынесенные за экран поля не заполняются, пароли не читаются и не хранятся.

Исходный код открыт: https://github.com/IlyaVoitenko/form-autofill-extension
```

**Подробное описание (Українська):**

```
Відгук на вакансію — це ті самі поля знову і знову: ім'я, пошта, телефон, місто, LinkedIn, зарплатні очікування. Form Autofill заповнює їх за вас і веде список відгуків.

ЯК ЦЕ ПРАЦЮЄ
• Один раз впишіть свої дані в налаштуваннях.
• Відкрийте анкету й натисніть на значок розширення або Alt+Shift+F.
• Розпізнані поля заповняться. Решта з'явиться списком у вікні розширення: впишіть значення, і розширення запам'ятає поле на майбутнє.

ЩО ВМІЄ
• Заповнює текстові поля, випадні списки та нестандартні списки, зокрема в Shadow DOM.
• Упізнає поля за підписами англійською, російською та українською. Можна додавати власні поля і ключові слова.
• Прикріплює вибране резюме до поля завантаження. Можна зберігати кілька резюме під різні вакансії.
• Додає кожен відгук до списку: дата, вакансія, сайт, резюме і статус (Надіслано, Інтерв'ю, Офер, Відмова). Текст вакансії теж зберігається — на випадок, якщо сторінку видалять.
• Запам'ятовує введене вручну: заповніть анкету один раз самі та збережіть ці поля одним натисканням.
• Може заповнювати форми автоматично на вибраних вами сайтах, зокрема анкети з кількох кроків.
• За бажанням синхронізує поля між пристроями через акаунт браузера.
• Експорт полів у файл і відгуків у CSV.
• Інтерфейс 12 мовами.

ПРИВАТНІСТЬ
• Дані зберігаються лише у вашому браузері. Розширення не має сервера, мережеві запити йому заборонені.
• Немає аналітики, реклами та стороннього коду.
• Працює лише за вашою командою і лише на поточній вкладці. Автозаповнення — тільки на сайтах, де ви його ввімкнули.
• Сторінка отримує значення лише тих полів, що є в її формі.
• Приховані, прозорі та винесені за екран поля не заповнюються, паролі не зчитуються і не зберігаються.

Вихідний код відкритий: https://github.com/IlyaVoitenko/form-autofill-extension
```

**Картинки** лежат в этой же папке:

| Файл | Куда |
|---|---|
| `screenshot-1.png` … `screenshot-5.png` | Screenshots (1280×800) |
| `promo-small.png` | Small promo tile (440×280) |
| `../icons/icon128.png` | Store icon (128×128) — подставится из архива |

**Сайт / поддержка:** `https://github.com/IlyaVoitenko/form-autofill-extension` и
`https://github.com/IlyaVoitenko/form-autofill-extension/issues`.

## Вкладка «Privacy practices»

**Single purpose (единственное назначение):**

```
Form Autofill helps people apply for jobs: it fills in job application forms with details the user saved in the extension, and keeps a local list of the applications the user sent.
```

**Обоснования разрешений:**

`storage`
```
Stores the user's field values, settings and list of job applications in the browser's local extension storage. If the user turns on the optional sync setting, the field list is also saved to chrome.storage.sync so it appears on the user's other devices.
```

`activeTab`
```
Gives access to the current tab only at the moment the user clicks the extension button or presses the keyboard shortcut, so the extension can find the form fields on that page and fill them in. No access to other tabs or to pages the user did not invoke the extension on.
```

`scripting`
```
Injects the extension's own bundled script (content.js) into the current tab when the user invokes the extension, to detect form fields and fill them in. Also registers the same bundled script for the specific sites where the user turned on automatic filling. No remote code is injected.
```

`Host permission` (optional `https://*/*`)
```
Declared only as an optional permission and never granted at install. It is requested at runtime in two cases, both started by the user: (1) when the user turns on "Fill in automatically on this site" in the popup, access is requested for that single site only; (2) when the user turns on "Fill in forms embedded from other sites" in the settings, access to https sites is requested so that forms inside cross-origin frames can be filled in. The user can revoke either in the settings.
```

**Are you using remote code?** — `No, I am not using remote code`.

**Data usage (галочки «какие данные собираете»).** Расширение ничего не передаёт разработчику
и вообще никуда: всё лежит в браузере пользователя. Как Google трактует слово «collect» для
данных, которые не покидают устройство, я точно не знаю, поэтому осторожный вариант —
отметить то, с чем расширение работает, и объяснить в политике, что данные не передаются:

- [x] Personally identifiable information (имя, адрес, почта, телефон — пользователь вводит сам)
- [x] Website content (текст вакансии сохраняется в список откликов)
- [ ] остальное не отмечать

Три подтверждения внизу отметить все:

- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:**

```
https://github.com/IlyaVoitenko/form-autofill-extension/blob/main/PRIVACY.md
```

## Вкладка «Distribution»

- Visibility: Public.
- Regions: All regions.
- Pricing: Free.

## Перед отправкой на проверку

1. `npm test` — всё зелёное.
2. `npm run package` — загрузить `dist/form-autofill-<версия>.zip`.
3. Проверить в панели предпросмотр карточки на английском и русском.
4. После публикации у расширения появится постоянный идентификатор — с этого момента
   синхронизация полей между устройствами работает у всех, кто установил его из магазина.
