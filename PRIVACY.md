# Privacy Policy — Form Autofill

Last updated: 23 December 2026

Form Autofill is a browser extension that fills in job application forms with details you saved and keeps a list of the applications you sent. This policy explains what the extension stores and what happens to it.

## Summary

- Everything you enter is stored on your device, inside your browser.
- The extension has no server. The developer receives no data from it: no personal details, no usage statistics, no error reports.
- The extension contains no analytics, no advertising and no third-party code.
- Nothing is sold or shared with anyone.

## What the extension stores

All of the following is kept in the extension's own storage in your browser:

| Data | Where it comes from | Why it is stored |
|---|---|---|
| Field values (for example name, email, phone, address, links) | You type them in the settings or the popup | To fill in forms |
| Resume files | You add them in the settings | To attach the chosen file to a resume upload field |
| Applications: page title, page address without query parameters, site name, date, the resume used, status, and the text of the job description | Saved when you fill in a form or press "Add application" | To show your list of applications |
| Settings, including the list of sites where automatic filling is turned on | You change them | To make the extension behave as you chose |

The extension does not read or store passwords, payment card details or the contents of hidden fields.

## What the extension reads on web pages

The extension reads a page only when you ask it to: by pressing its button or keyboard shortcut, or on a site where you turned on automatic filling yourself.

- To fill in a form, it reads the labels and technical names of the form fields, to work out which field is which.
- "Remember what I filled in on this page" reads the values of visible fields you filled in, and shows them to you before anything is saved.
- When an application is added, it reads the visible text of the page to save the job description.

This information stays in your browser.

## What a web page receives

A page receives only the values for the fields its form actually contains, and a resume file only if the page has a resume upload field. Once a form is filled in, those values are part of that website's form, and what happens to them is governed by that website's own privacy policy.

## Sync between devices (optional, off by default)

If you turn on "Sync fields between devices", the list of fields and their values is saved through your browser's own sync feature (`chrome.storage.sync`) and travels through your browser account, for example your Google account in Chrome. That transfer is carried out by the browser and is covered by the browser vendor's privacy policy. Resume files, applications and the list of sites are never synced. You can turn sync off at any time.

## Network access

The extension's security policy blocks it from contacting any server. It can only read its own bundled files, such as translations.

## Permissions

- **storage** — to keep your data in the browser.
- **activeTab** and **scripting** — to read and fill in the form in the current tab at the moment you press the button or the keyboard shortcut.
- **Access to a site (optional)** — requested only when you turn on automatic filling for that site, or when you turn on filling of forms embedded from other sites. You can revoke it in the settings.

## Keeping and deleting data

Data stays until you delete it. You can delete individual fields, resumes, applications and sites in the settings. Removing the extension from the browser deletes everything it stored on that device. If sync was on, a copy of your fields is also held by your browser account's sync service; you can clear it in the sync settings of that account.

## Children

The extension is not directed at children and does not knowingly store data about them.

## Changes

If this policy changes, the new version will be published at the same address with a new date.

## Contact

Questions and requests: open an issue at <https://github.com/IlyaVoitenko/form-autofill-extension/issues>.
