// Распознаёт поля формы по подписи / name / id / placeholder / autocomplete
// и подставляет значения из настроек расширения.
(() => {
  if (window.__formAutofill) return;

  // "firstName", "first_name", "First Name*" -> "first name"
  const norm = (s) =>
    String(s || '')
      .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  // ---------- подготовка полей из настроек ----------

  function prepare(fields) {
    const byLabel = new Map(fields.map((f) => [norm(f.label), f]));
    const resolve = (value) =>
      String(value || '')
        .replace(/\{([^}]+)\}/g, (whole, name) => {
          const ref = byLabel.get(norm(name));
          return ref ? String(ref.value || '').split('|')[0].trim() : whole;
        })
        .replace(/\s+/g, ' ')
        .trim();

    return fields.map((f) => {
      const pos = [];
      const neg = [];
      for (const raw of String(f.keywords || '').split(/[,\n]/)) {
        const k = raw.trim();
        if (!k) continue;
        if (k.startsWith('-')) {
          const n = norm(k.slice(1));
          if (n) neg.push(n);
        } else {
          const n = norm(k);
          if (n) pos.push(n);
        }
      }
      const labelKey = norm(f.label);
      if (labelKey && !pos.includes(labelKey)) pos.push(labelKey);
      const values = resolve(f.value)
        .split('|')
        .map((v) => v.trim())
        .filter(Boolean);
      return { label: f.label, pos, neg, values };
    });
  }

  // ---------- сбор признаков поля ----------

  function textOf(node) {
    let s = '';
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const p = n.parentElement;
      if (p && p.closest('select,option,textarea,script,style')) continue;
      s += ' ' + n.nodeValue;
      if (s.length > 400) break;
    }
    return s;
  }

  function signals(el) {
    const out = [];
    const add = (text, w) => {
      const n = norm(text);
      if (n && n.length <= 300) out.push({ text: ' ' + n + ' ', w });
    };

    const ac = el.getAttribute('autocomplete');
    if (ac && !/^(on|off|nope|false|none)$/i.test(ac)) add(ac, 3);

    let hasLabel = false;
    for (const label of el.labels || []) {
      add(textOf(label), 3);
      hasLabel = true;
    }
    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel) {
      add(ariaLabel, 3);
      hasLabel = true;
    }
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const root = el.getRootNode();
      for (const id of labelledBy.split(/\s+/)) {
        const ref = root.getElementById ? root.getElementById(id) : null;
        if (ref) {
          add(textOf(ref), 3);
          hasLabel = true;
        }
      }
    }

    add(el.getAttribute('placeholder'), 2);
    add(el.getAttribute('name'), 2);
    add(el.id, 2);
    add(el.getAttribute('title'), 1);
    for (const attr of ['data-testid', 'data-test', 'data-qa', 'data-automation-id', 'data-field']) {
      add(el.getAttribute(attr), 1);
    }
    if (el.type === 'email') add('email', 2);
    if (el.type === 'tel') add('phone', 2);

    // Нет нормальной подписи — берём текст ближайшего контейнера,
    // в котором это поле единственное.
    if (!hasLabel) {
      let node = el.parentElement;
      for (let i = 0; i < 3 && node; i++, node = node.parentElement) {
        if (node.querySelectorAll('input:not([type=hidden]),textarea,select').length > 1) break;
        const text = textOf(node).trim();
        if (text && text.length <= 100) {
          add(text, 2);
          break;
        }
      }
    }
    return out;
  }

  function match(el, prepared) {
    const sig = signals(el);
    if (!sig.length) return null;
    let best = null;
    let bestScore = 0;
    for (const f of prepared) {
      if (f.neg.some((k) => sig.some((s) => s.text.includes(' ' + k + ' ')))) continue;
      let score = 0;
      for (const s of sig) {
        for (const k of f.pos) {
          if (s.text.includes(' ' + k + ' ')) score = Math.max(score, s.w * 100 + k.length);
          else if (k.length >= 5 && s.text.includes(k)) score = Math.max(score, s.w * 40 + k.length);
        }
      }
      if (score > bestScore) {
        best = f;
        bestScore = score;
      }
    }
    return best;
  }

  // ---------- поиск полей ----------

  const TEXT_TYPES = new Set(['text', 'email', 'tel', 'url', 'search', 'number', 'textarea', 'select-one']);

  function collect(root, out = []) {
    for (const el of root.querySelectorAll('input,textarea,select')) out.push(el);
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) collect(el.shadowRoot, out);
    }
    return out;
  }

  function fillable(el) {
    if (el.disabled || el.readOnly) return false;
    if (!TEXT_TYPES.has(el.type)) return false;
    if (!el.getClientRects().length) return false;
    return getComputedStyle(el).visibility !== 'hidden';
  }

  function isEmpty(el) {
    if (el.tagName === 'SELECT') return !el.value || el.selectedIndex <= 0;
    return !el.value.trim();
  }

  // ---------- заполнение ----------

  function setValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    // Нативный сеттер — иначе React/Vue не заметят изменение.
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function fillText(el, value) {
    if (el.value === value) return false;
    el.focus();
    setValue(el, value);
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return el.value !== '';
  }

  // items: [{ node, texts: [...] }]; values — варианты в порядке приоритета
  function bestOption(items, values) {
    const prepared = items.map((it) => ({ node: it.node, texts: it.texts.map(norm).filter(Boolean) }));
    for (const raw of values) {
      const v = norm(raw);
      if (!v) continue;
      const tiers = [
        (t) => t === v,
        (t) => t.startsWith(v + ' '),
        (t) => (' ' + t + ' ').includes(' ' + v + ' '),
      ];
      for (const test of tiers) {
        const hit = prepared.find((it) => it.texts.some(test));
        if (hit) return hit.node;
      }
    }
    return null;
  }

  function fillSelect(el, values) {
    const items = [...el.options]
      .filter((o) => !o.disabled && o.value !== '')
      .map((o) => ({ node: o, texts: [o.textContent, o.value] }));
    const option = bestOption(items, values);
    if (!option || el.value === option.value) return false;
    el.focus();
    el.value = option.value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  const isCombo = (el) =>
    el.tagName === 'INPUT' &&
    (el.getAttribute('role') === 'combobox' ||
      ['list', 'both'].includes(el.getAttribute('aria-autocomplete')) ||
      el.getAttribute('aria-haspopup') === 'listbox');

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Кастомные выпадающие списки (react-select и т.п.): печатаем текст,
  // ждём варианты и кликаем подходящий.
  async function fillCombo(el, values) {
    el.focus();
    setValue(el, values[0]);
    const doc = el.ownerDocument;
    const deadline = Date.now() + 1500;
    let option = null;
    while (Date.now() < deadline && !option) {
      await sleep(120);
      const items = [...doc.querySelectorAll('[role="option"]')]
        .filter((o) => o.getClientRects().length)
        .map((o) => ({ node: o, texts: [o.textContent] }));
      option = bestOption(items, values);
    }
    if (option) {
      for (const type of ['mousedown', 'mouseup', 'click']) {
        option.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
      }
      return true;
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return el.value !== '';
  }

  function flash(el) {
    const prev = el.style.outline;
    el.style.outline = '2px solid #5e6ad2';
    setTimeout(() => {
      el.style.outline = prev;
    }, 1500);
  }

  function toast(message) {
    const box = document.createElement('div');
    box.textContent = message;
    box.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:10px 14px;' +
      'background:#141516;color:#f7f8f8;font:500 13px/1.4 Inter,system-ui,sans-serif;' +
      'border:1px solid #34343a;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.4);pointer-events:none';
    document.documentElement.appendChild(box);
    setTimeout(() => box.remove(), 2500);
  }

  let running = null;

  async function doRun() {
    const data = await chrome.storage.local.get(['fields', 'settings']);
    const settings = data.settings || {};
    const prepared = prepare(Array.isArray(data.fields) ? data.fields : []);
    if (!prepared.some((f) => f.values.length)) return 0;

    let filled = 0;
    for (const el of collect(document)) {
      if (!fillable(el)) continue;
      if (!settings.overwrite && !isEmpty(el)) continue;
      const field = match(el, prepared);
      // Поле с пустым значением тоже «забирает» совпадение — так можно
      // запретить заполнять что-то лишнее.
      if (!field || !field.values.length) continue;
      let ok = false;
      try {
        if (el.tagName === 'SELECT') ok = fillSelect(el, field.values);
        else if (isCombo(el)) ok = await fillCombo(el, field.values);
        else ok = fillText(el, field.values[0]);
      } catch (e) {
        ok = false;
      }
      if (ok) {
        filled++;
        flash(el);
      }
    }
    return filled;
  }

  function run() {
    if (!running) {
      running = doRun().finally(() => {
        running = null;
      });
    }
    return running;
  }

  window.__formAutofill = { run, toast };

  // Автозаполнение при загрузке страницы (включается в настройках).
  chrome.storage.local.get('settings').then(({ settings }) => {
    if (!settings || !settings.autoFill) return;
    setTimeout(async () => {
      const n = await run();
      if (n) toast('Form Autofill: заполнено полей — ' + n);
    }, 1000);
  });
})();
