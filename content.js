// Внедряется в страницу только по действию пользователя (или на сайтах,
// которые он сам добавил в автозаполнение). Работает в два шага:
//   scan(defs)  — получает ТОЛЬКО названия и ключевые слова, без значений,
//                 и сообщает, какие поля нашлись на странице;
//   fill(values) — получает значения лишь для найденных полей.
// Так страница никогда не получает данных больше, чем в неё вписывается.
(() => {
  if (window.__formAutofill) return;

  const MAX_CONTROLS = 400;
  const MAX_DEFS = 300;

  // "firstName", "first_name", "First Name*" -> "first name"
  const norm = (s) =>
    String(s || '')
      .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  function prepare(defs) {
    return defs.slice(0, MAX_DEFS).map((d) => {
      const pos = [];
      const neg = [];
      for (const raw of String((d && d.keywords) || '').split(/[,\n]/)) {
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
      const labelKey = norm(d && d.label);
      if (labelKey && !pos.includes(labelKey)) pos.push(labelKey);
      return { pos, neg, hasValue: !!(d && d.hasValue) };
    });
  }

  // ---------- признаки поля ----------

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
      const n = norm(String(text || '').slice(0, 400));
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
      for (const id of labelledBy.split(/\s+/).slice(0, 5)) {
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

    // Нет подписи — берём текст ближайшего контейнера, где это поле единственное.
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
    if (!sig.length) return -1;
    let best = -1;
    let bestScore = 0;
    prepared.forEach((f, i) => {
      if (f.neg.some((k) => sig.some((s) => s.text.includes(' ' + k + ' ')))) return;
      let score = 0;
      for (const s of sig) {
        for (const k of f.pos) {
          if (s.text.includes(' ' + k + ' ')) score = Math.max(score, s.w * 100 + k.length);
          else if (k.length >= 5 && s.text.includes(k)) score = Math.max(score, s.w * 40 + k.length);
        }
      }
      if (score > bestScore) {
        best = i;
        bestScore = score;
      }
    });
    return best;
  }

  // ---------- какие поля вообще можно трогать ----------

  const TEXT_TYPES = new Set(['text', 'email', 'tel', 'url', 'search', 'number', 'textarea', 'select-one']);

  function collect(root, out = []) {
    for (const el of root.querySelectorAll('input,textarea,select')) {
      if (out.length >= MAX_CONTROLS) return out;
      out.push(el);
    }
    for (const el of root.querySelectorAll('*')) {
      if (out.length >= MAX_CONTROLS) return out;
      if (el.shadowRoot) collect(el.shadowRoot, out);
    }
    return out;
  }

  // Защита от сбора данных через невидимые поля: заполняем только то,
  // что человек реально видит на странице.
  function visible(el) {
    if (
      el.checkVisibility &&
      !el.checkVisibility({
        checkOpacity: true,
        checkVisibilityCSS: true,
        opacityProperty: true,
        visibilityProperty: true,
      })
    ) {
      return false;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 8) return false;
    // Вынесено за левый или верхний край документа.
    if (r.right + window.scrollX <= 0 || r.bottom + window.scrollY <= 0) return false;

    let opacity = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement || n.getRootNode().host || null) {
      const cs = getComputedStyle(n);
      const o = parseFloat(cs.opacity);
      opacity *= Number.isFinite(o) ? o : 1;
      if (opacity < 0.2) return false;
      if (n !== el && cs.overflow !== 'visible') {
        const box = n.getBoundingClientRect();
        if (box.width < 4 || box.height < 4) return false; // схлопнутый контейнер-обрезка
      }
      if (cs.clipPath && cs.clipPath !== 'none' && /inset\(\s*(50|100)%/.test(cs.clipPath)) return false;
    }
    return true;
  }

  function usable(el) {
    if (!el.isConnected || el.disabled || el.readOnly) return false;
    if (!TEXT_TYPES.has(el.type)) return false; // пароли, скрытые поля, файлы и т.п. не трогаем никогда
    return visible(el);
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

  // Кастомные списки (react-select и т.п.): печатаем текст и кликаем подходящий вариант.
  // Кликаем только по обычным пунктам списка — не по ссылкам и не по кнопкам отправки.
  async function fillCombo(el, values) {
    el.focus();
    setValue(el, values[0]);
    const doc = el.ownerDocument;
    const deadline = Date.now() + 1500;
    let option = null;
    while (Date.now() < deadline && !option) {
      await sleep(120);
      const items = [...doc.querySelectorAll('[role="option"]')]
        .slice(0, 300)
        .filter(
          (o) =>
            o.getClientRects().length &&
            !o.closest('a[href],button,input,[type=submit]') &&
            !o.querySelector('a[href],[type=submit]')
        )
        .map((o) => ({ node: o, texts: [String(o.textContent).slice(0, 200)] }));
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
    box.textContent = String(message).slice(0, 300);
    box.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:360px;padding:10px 14px;' +
      'background:#141516;color:#f7f8f8;font:500 13px/1.4 Inter,system-ui,sans-serif;' +
      'border:1px solid #34343a;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.4);pointer-events:none';
    document.documentElement.appendChild(box);
    setTimeout(() => box.remove(), 3000);
  }

  let pending = [];

  // Шаг 1. Возвращает индексы полей из настроек, для которых нашлось место на странице.
  function scan(defs, opts) {
    pending = [];
    if (!Array.isArray(defs)) return [];
    // Крошечный встроенный фрейм — типичный способ спрятать форму.
    if (window !== window.top && (window.innerWidth < 200 || window.innerHeight < 100)) return [];
    const overwrite = !!(opts && opts.overwrite);
    const prepared = prepare(defs);
    const need = new Set();
    for (const el of collect(document)) {
      if (!usable(el)) continue;
      if (!overwrite && !isEmpty(el)) continue;
      const index = match(el, prepared);
      if (index < 0 || !prepared[index].hasValue) continue;
      pending.push({ el, index });
      need.add(index);
    }
    return [...need];
  }

  // Шаг 2. values: { индекс: [варианты значения] }.
  async function fill(values) {
    const items = pending;
    pending = [];
    const done = new Set();
    let count = 0;
    for (const { el, index } of items) {
      const raw = values && values[index];
      if (!Array.isArray(raw)) continue;
      const list = raw.map((v) => String(v)).filter(Boolean);
      if (!list.length || !usable(el)) continue; // страница могла измениться между шагами
      let ok = false;
      try {
        if (el.tagName === 'SELECT') ok = fillSelect(el, list);
        else if (isCombo(el)) ok = await fillCombo(el, list);
        else ok = fillText(el, list[0]);
      } catch (e) {
        ok = false;
      }
      if (ok) {
        count++;
        done.add(index);
        flash(el);
      }
    }
    return { count, done: [...done] };
  }

  // ---------- резюме ----------

  const RESUME_RE = / (resume|cv|curriculum vitae|резюме) /;
  const NOT_RESUME_RE = / (cover letter|coverletter|cover|motivation|сопроводительное|photo|avatar|picture|portfolio) /;
  let pendingFile = null;

  // Ищет поле загрузки, явно подписанное как резюме. Такие поля обычно скрыты за
  // красивой кнопкой, поэтому видимость здесь не проверяется — зато файл никогда
  // не прикрепляется автоматически, только по команде пользователя.
  function findResume() {
    pendingFile = null;
    if (window !== window.top && (window.innerWidth < 200 || window.innerHeight < 100)) return false;
    for (const el of collect(document)) {
      if (el.tagName !== 'INPUT' || el.type !== 'file') continue;
      if (!el.isConnected || el.disabled || el.files.length) continue;
      const text = signals(el)
        .map((s) => s.text)
        .join(' ');
      if (NOT_RESUME_RE.test(text) || !RESUME_RE.test(text)) continue;
      pendingFile = el;
      return true;
    }
    return false;
  }

  function attach(file) {
    const el = pendingFile;
    pendingFile = null;
    if (!el || !el.isConnected || !file || typeof file.b64 !== 'string') return false;
    const binary = atob(file.b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], String(file.name || 'resume').slice(0, 150), { type: String(file.type || '') }));
    el.files = transfer.files;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return el.files.length === 1;
  }

  window.__formAutofill = { scan, fill, toast, findResume, attach };
})();
