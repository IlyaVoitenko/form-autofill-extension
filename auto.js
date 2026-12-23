// Подключается только на сайтах, которые пользователь сам добавил в автозаполнение,
// и только в основном окне страницы (не во встроенных фреймах).
(() => {
  if (window !== window.top || window.__formAutofillAuto) return;
  window.__formAutofillAuto = true;

  const MAX_RUNS = 30; // на случай страницы, которая бесконечно перестраивает себя
  let defs = null;
  let filledText = '$1';
  let runs = 0;
  let busy = false;
  let again = false;
  let timer = null;

  async function run() {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      const api = window.__formAutofill;
      if (!api || runs >= MAX_RUNS) return;
      if (!defs) {
        const setup = await chrome.runtime.sendMessage({ type: 'af-defs' });
        if (!setup || !Array.isArray(setup.defs)) return;
        defs = setup.defs; // названия и ключевые слова, без значений
        if (typeof setup.filled === 'string') filledText = setup.filled;
      }
      // once: поле, которое уже заполнялось, второй раз не трогаем.
      const need = api.scan(defs, { overwrite: false, once: true });
      if (!need.length) return;
      runs++;
      const data = await chrome.runtime.sendMessage({ type: 'af-values', need });
      if (!data || !data.values) return;
      const result = await api.fill(data.values);
      if (result.count) {
        const labels = result.done.map((i) => (data.labels || {})[i]).filter(Boolean);
        api.toast('Form Autofill: ' + filledText.replace('$1', () => labels.join(', ')));
      }
    } catch (e) {
      // Расширение обновилось или отключено — ничего не делаем.
    } finally {
      busy = false;
      if (again) {
        again = false;
        schedule();
      }
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(run, 800);
  }

  setTimeout(run, 1000);

  // Анкеты из нескольких шагов показывают следующие поля без перезагрузки страницы —
  // следим за появлением новых полей и заполняем их тоже.
  const hasControl = (node) =>
    node.nodeType === 1 && (node.matches('input,textarea,select') || !!node.querySelector('input,textarea,select'));
  new MutationObserver((records) => {
    if (runs >= MAX_RUNS) return;
    if (records.some((r) => [...r.addedNodes].some(hasControl))) schedule();
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
