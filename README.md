# Form Autofill

**English** · [Українська](README.uk.md) · [Русский](README.ru.md)

An extension for Chrome, Brave and other Chromium browsers. It fills the usual form fields — name, email, phone, country, city, links to LinkedIn, a portfolio and GitHub — with values you enter once in the settings.

The field list is editable: add any field of your own and the extension finds it in a form by its label.

> The interface is available in 12 languages and follows your browser language; you can pick another one in the settings. Button names below are given as in the English interface.

## Features

- Recognizes fields by label, placeholder and the `name`, `id` and `autocomplete` attributes.
- Works with text fields, dropdowns and custom dropdowns (react-select and similar).
- Your own fields, synonyms and negative keywords, with no code changes.
- Fields the extension did not recognize are listed in the popup: type a value and the field is saved for next time, with no keywords to think up.
- Runs from a button, a keyboard shortcut, or automatically on sites you choose.
- Attaches a resume: keep several files and pick the right one for each vacancy.
- Application tracker: filling a form adds the vacancy to your list automatically, together with the text of the job description.
- Remembers what you typed by hand: fill a form yourself once and save those fields in one click.
- Optional sync of fields between devices through the browser account.
- Export and import of fields as JSON, export of applications as CSV.
- Data stays in the browser; the extension is not allowed to make network requests.
- Interface in 12 languages, switchable in the settings.

## Installation

The extension is not in the store yet, so it is installed from a folder:

1. Download the repository: **Code → Download ZIP** and unpack it, or use `git clone`.
2. Open `chrome://extensions` (in Brave, `brave://extensions`).
3. Turn on **Developer mode** in the top right corner.
4. Click **Load unpacked** and choose the folder that contains `manifest.json`.

The settings page opens after installation. Chrome 111 or newer is required.

To update, replace the files in the folder and press the reload button on the extension's card at `chrome://extensions`.

## Usage

1. In the settings, enter values for the fields you need. Changes are saved automatically.
2. Open a page with a form.
3. Click the extension icon → **Fill in form**, or press `Alt+Shift+F` (`⌥⇧F` on a Mac).

Filled fields are highlighted, and the extension lists which fields it filled. Fields that already contain something are left alone by default.

### Fields left empty

After filling, the popup lists the visible fields that stayed empty under **Left empty**: both fields missing from your settings and fields that have no value yet. Type a value next to one and press **Save**. The field on the page is filled right away, and the extension remembers it: the name is taken from the label in the form, and keywords from the field's technical names, so you do not have to write them yourself. Passwords, search boxes, hidden fields and long open questions are not offered.

### Resumes

In the **Resumes** section of the settings, add files (PDF, DOC, DOCX, ODT, RTF, TXT; up to 10 files of 5 MB each) and give them clear names, for example "Frontend EN". Before filling, pick the one you need in the extension popup: it is attached to the upload field labelled resume or CV. The choice is remembered and also applies to the keyboard shortcut. Cover letter and photo fields are not touched.

### Applications

When you fill a form with the button or the keyboard shortcut, the vacancy is added to **Applications** in the settings with the status Sent: date, page title, site and resume. If you changed your mind, set the status to **Not sent** or delete the record. Statuses: Sent, Interview, Offer, Rejected, Not sent. Automatic adding can be turned off in the settings; autofill on page load never adds an application.

The text of the job description is saved with the record, in case the page is removed later. Press **Description** next to a vacancy to read it. Menus, footers, forms and hidden blocks are left out, and the text is limited to 5,000 characters.

If the description and the form are on different pages, open the description first and press **Add application** in the popup, then go to the form and fill it. The form is attached to the saved vacancy instead of creating a second record. This works for a vacancy saved on the same site within the last 24 hours.

A short video (71 seconds, no sound, captions in Russian) shows the whole flow: [docs/how-to-add-vacancies.webm](docs/how-to-add-vacancies.webm).

Everything is stored in the browser only. The address is saved without query parameters. The list can be exported as CSV.

### Remembering what you typed

Fill the fields on the page by hand, open the popup and press **Remember what I filled in on this page**. The popup lists the filled fields the extension does not know yet, with your values. Switch off the ones you do not need, correct a value if necessary and press **Save selected**. Passwords, hidden fields and long free-text answers are never read.

### Interface language

The interface is translated into English, German, Spanish, French, Italian, Japanese, Polish, Portuguese (Brazil), Russian, Turkish, Ukrainian and Simplified Chinese. By default the extension follows the browser language and falls back to English. To choose a language yourself, open the settings → **Behavior** → **Language**; the change applies immediately, including the popup and the notifications on pages. Field names in the default set stay in English: they are matched against the labels of forms, not shown as interface text.

### Sync

The **Sync fields between devices** switch in the settings sends the field list and values through the browser account. On the other device, install the extension and turn on the same switch. Only fields are synced: resumes, applications and the site list stay on the device. It works where the browser syncs extension data (in Chrome, with sync turned on; in Brave it may not work).

An extension installed from a folder gets an ID that depends on the folder path, so two devices usually end up with different IDs and do not share synced data. Sync between devices works reliably once the extension is installed from the store.

### Autofill on a site

To have a form filled as soon as the page loads, open the popup on that site and turn on **Fill in automatically on this site**. The browser asks for access to that site. It works only over https and only in the main frame of the page. In forms split into steps, the fields of the next step are filled as they appear, without a page reload; a field you cleared yourself is not filled again. The list of such sites is shown in the settings, where a site can also be removed.

### Embedded forms

If an application form is embedded from another site (in a frame), turn on **Fill in forms embedded from other sites** in the settings. The browser asks for access to all https sites; the extension still runs only when you call it.

## Configuring fields

Each field has three parts: a name, a value and keywords.

| What | How to write it | Example |
|---|---|---|
| Name | The way the field is usually labelled in forms. It counts as a keyword itself. | `Salary expectations` |
| Keywords | Synonyms separated by commas. | `phone, mobile, telephone, телефон` |
| Negative keywords | With a minus: if the word is in the label, it is not this field. | `-company, -username` |
| Value alternatives | Separated by `\|`. A text field gets the first one; a dropdown is searched for any of them. | `Ukraine \| UA \| Україна` |
| Reference to another field | Its name in curly braces. | `{First name} {Last name}` |

If several of your fields match one form field, the longest match wins: `first name` beats plain `name`. A field with an empty value fills nothing.

The default set: First name, Last name, Full name, Email, Phone, Country, City, Address, Postal code, State / Region, Nationality, LinkedIn, Portfolio / Website, GitHub, Telegram, Current company, Job title, Years of experience, Salary expectations, Notice period, Work authorization, Visa sponsorship. Keywords are provided in English, Russian and Ukrainian.

## Privacy and security

- **Your data stays with you.** Fields, resumes and applications are kept in the extension's storage. The CSP forbids the extension any network requests (it may only read its own bundled files, such as translations); there is no analytics and no third-party scripts. The one exception is sync, if you turn it on: then the browser itself transfers the fields through your account.
- **Minimal permissions.** There is no permanent access to sites. Access to a page exists only for the current tab at the moment you call the extension.
- **The page gets the minimum.** First only names and keywords are passed to the page. Values are sent only for fields that were actually found in the form, and the resume file only if the page has a resume field. A resume is never attached automatically, without your command.
- **Storage is closed to pages.** Scripts on sites cannot read the saved data.
- **Hidden fields are skipped.** Invisible, transparent, tiny and off-screen fields are not filled — that is how sites try to quietly pull data out of autofill. Password fields are never filled.

Worth keeping in mind:

- Visibility checks are not all-powerful: a cleverly disguised field may get past them. Look at the list of filled fields after each run.
- Data is stored in the browser profile without encryption. Do not keep passwords, card numbers or document numbers in the extension.
- On http sites the extension warns that the connection is not encrypted.

### Permissions

| Permission | Why |
|---|---|
| `storage` | To keep your fields, settings and applications; with sync on, to transfer fields through the browser account. |
| `activeTab` | Access to the current tab at the moment the extension is called. |
| `scripting` | To insert the script that finds and fills fields into the page. |
| `https://*/*` (optional) | Requested only when you turn on autofill for a site or embedded forms. |

## Limitations

- Checkboxes and radio buttons are not supported. The only file that gets attached is a resume.
- A resume is attached to regular file upload fields; it may not work on sites with a custom uploader.
- Custom dropdowns are filled by typing and picking an option, which may not work on some sites.
- The extension does not work on browser service pages (`chrome://`, the extension store).
- Dark theme only.
- The English, Russian and Ukrainian texts are the reference ones. The other translations were not reviewed by native speakers; corrections are welcome in `_locales/<language>/messages.json`.

## Tests

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm test
```

Unit tests cover the logic without a browser; end-to-end tests run the extension in a real Chromium with Playwright. How they are organized and what they do not cover is described in [tests/README.md](tests/README.md) (in Russian). The extension itself still needs no install and no build step: `npm` is only for the tests.

## Project structure

| File | Purpose |
|---|---|
| `manifest.json` | Manifest (Manifest V3), permissions and CSP. |
| `content.js` | Runs on the page: finds fields and fills them. |
| `trigger.js` | The trusted part: reads the data and decides what to give the page; logs applications. |
| `resumes.js` | Storage for resume files (IndexedDB). |
| `sync.js` | Sync of fields through the browser account. |
| `i18n.js` | Loads interface texts and lets the user choose the language. |
| `_locales/` | Interface texts, one `messages.json` per language. |
| `background.js` | Background script: the keyboard shortcut and autofill on allowed sites. |
| `auto.js` | Starts autofill when a page loads. |
| `popup.*` | The extension popup. |
| `options.*` | The settings page. |
| `defaults.js` | The default set of fields and keywords. |
| `tokens.css` | Colors, spacing and shared styles. |
| `tests/` | Unit and end-to-end tests. |
| `package.json`, `playwright.config.js` | Test tooling only; not part of the extension. |
| `scripts/` | Builds the archive for the Chrome Web Store (`npm run package`). |
| `store/` | Store listing texts, screenshots and the promo tile. |
| `PRIVACY.md` | Privacy policy. |

The extension has no build step and no dependencies: it is plain HTML, CSS and JavaScript.

## Publishing

`npm run package` builds `dist/form-autofill-<version>.zip` with the extension files only — no tests, dependencies or documentation. What to enter in the Chrome Web Store listing, the permission justifications and the images are in [store/](store/listing.md) (in Russian). The privacy policy is in [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE)
