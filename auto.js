// Подключается только на сайтах, которые пользователь сам добавил в автозаполнение,
// и только в основном окне страницы (не во встроенных фреймах).
(() => {
  if (window !== window.top || window.__formAutofillAuto) return;
  window.__formAutofillAuto = true;
  setTimeout(async () => {
    try {
      const api = window.__formAutofill;
      if (!api) return;
      const setup = await chrome.runtime.sendMessage({ type: 'af-defs' });
      if (!setup || !Array.isArray(setup.defs)) return;
      const need = api.scan(setup.defs, { overwrite: false });
      if (!need.length) return;
      const data = await chrome.runtime.sendMessage({ type: 'af-values', need });
      if (!data || !data.values) return;
      const result = await api.fill(data.values);
      if (result.count) {
        const labels = result.done.map((i) => (data.labels || {})[i]).filter(Boolean);
        api.toast('Form Autofill: заполнено — ' + labels.join(', '));
      }
    } catch (e) {
      // Расширение обновилось или отключено — ничего не делаем.
    }
  }, 1000);
})();
