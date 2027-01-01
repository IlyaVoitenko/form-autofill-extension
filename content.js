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
  const MAX_MISSING = 8;
  const MAX_TYPED = 12;
  const MAX_PAGE_TEXT = 5000;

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
    for (const attr of DATA_ATTRS) add(el.getAttribute(attr), 1);
    if (el.type === 'email') add('email', 2);
    if (el.type === 'tel') add('phone', 2);

    if (!hasLabel) add(nearbyText(el), 2);
    return out;
  }

  // Нет подписи — берём текст ближайшего контейнера, где это поле единственное.
  function nearbyText(el) {
    let node = el.parentElement;
    for (let i = 0; i < 3 && node; i++, node = node.parentElement) {
      if (node.querySelectorAll('input:not([type=hidden]),textarea,select').length > 1) break;
      const text = textOf(node).trim();
      if (text && text.length <= 100) return text;
    }
    return '';
  }

  const DATA_ATTRS = ['data-testid', 'data-test', 'data-qa', 'data-automation-id', 'data-field'];
  // Технические имена, которые ничего не говорят о смысле поля.
  const NOISE = new Set(['input', 'field', 'text', 'value', 'form', 'question', 'answer', 'data', 'custom', 'item', 'control', 'element', 'name', 'id']);

  // Описание поля, которого нет в настройках: подпись, как её видит человек,
  // и технические имена — они станут ключевыми словами нового поля.
  function describe(el) {
    const tidy = (t) =>
      String(t || '')
        .replace(/\s+/g, ' ')
        .replace(/[\s*:]+$/, '')
        .trim();
    const texts = [];
    for (const label of el.labels || []) texts.push(textOf(label));
    texts.push(el.getAttribute('aria-label'));
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const root = el.getRootNode();
      const ref = root.getElementById ? root.getElementById(labelledBy.split(/\s+/)[0]) : null;
      if (ref) texts.push(textOf(ref));
    }
    texts.push(el.getAttribute('placeholder'), nearbyText(el));
    const label = texts.map(tidy).find((t) => t.length >= 2 && t.length <= 80);
    if (!label) return null;

    const own = norm(label);
    const keywords = [];
    for (const raw of [el.getAttribute('name'), el.id, ...DATA_ATTRS.map((a) => el.getAttribute(a))]) {
      const k = norm(raw);
      // Только осмысленные слова: без цифр и случайных идентификаторов вроде field_4821.
      if (k.length < 3 || k.length > 40 || !/^[\p{L} ]+$/u.test(k)) continue;
      if (k === own || keywords.includes(k) || k.split(' ').every((w) => NOISE.has(w))) continue;
      keywords.push(k);
    }
    return { label, keywords: keywords.slice(0, 4) };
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
        // В длинной подписи-вопросе («Why do you want to join our company?») одиночное
        // слово ничего не значит — там учитываются только ключевые фразы из двух и более слов.
        const question = s.text.length > 60;
        for (const k of f.pos) {
          if (question && !k.includes(' ')) continue;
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

  // Поле телефона, в которое сайт сам подставил код страны («+49 »), номера ещё не содержит.
  const DIAL_PREFIX = /^\+\d{1,4}[\s()-]*$/;

  function isEmpty(el) {
    if (el.tagName === 'SELECT') return !el.value || el.selectedIndex <= 0;
    const value = el.value.trim();
    return !value || DIAL_PREFIX.test(value);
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
  // Видимые пустые поля, для которых значения не нашлось: либо поля нет в настройках
  // (index === null), либо оно есть, но пустое.
  let missing = [];
  // Поля, которые расширение уже заполняло на этой странице. В автоматическом режиме
  // второй раз их не трогаем: если человек стёр значение, значит, оно ему не нужно.
  const filledOnce = new WeakSet();

  // Шаг 1. Возвращает индексы полей из настроек, для которых нашлось место на странице.
  function scan(defs, opts) {
    pending = [];
    missing = [];
    if (!Array.isArray(defs)) return [];
    // Крошечный встроенный фрейм — типичный способ спрятать форму.
    if (window !== window.top && (window.innerWidth < 200 || window.innerHeight < 100)) return [];
    const overwrite = !!(opts && opts.overwrite);
    const once = !!(opts && opts.once);
    const prepared = prepare(defs);
    const need = new Set();
    const seen = new Set();
    for (const el of collect(document)) {
      if (!usable(el)) continue;
      if (!overwrite && !isEmpty(el)) continue;
      if (once && filledOnce.has(el)) continue;
      const index = match(el, prepared);
      if (index >= 0 && prepared[index].hasValue) {
        pending.push({ el, index });
        need.add(index);
        continue;
      }
      if (missing.length >= MAX_MISSING || !isEmpty(el) || el.type === 'search') continue;
      const info = index >= 0 ? { label: String((defs[index] && defs[index].label) || ''), keywords: [] } : describe(el);
      if (!info || !info.label) continue;
      const key = index >= 0 ? index : norm(info.label);
      if (seen.has(key)) continue;
      seen.add(key);
      missing.push({ el, index: index >= 0 ? index : null, label: info.label, keywords: info.keywords });
    }
    return [...need];
  }

  // Что осталось пустым после заполнения. Значений здесь нет — только подписи полей.
  function unfilled() {
    return missing
      .map((m, id) => (usable(m.el) && isEmpty(m.el) ? { id, index: m.index, label: m.label, keywords: m.keywords } : null))
      .filter(Boolean);
  }

  async function fillOne(el, list) {
    if (el.tagName === 'SELECT') return fillSelect(el, list);
    if (isCombo(el)) return fillCombo(el, list);
    return fillText(el, list[0]);
  }

  // Заполняет одно поле из списка unfilled() значением, которое пользователь только что вписал.
  async function fillMissing(id, values) {
    const item = Number.isInteger(id) ? missing[id] : null;
    if (!item || !Array.isArray(values)) return false;
    const list = values.map((v) => String(v)).filter(Boolean);
    if (!list.length || !usable(item.el) || !isEmpty(item.el)) return false;
    try {
      const ok = await fillOne(item.el, list);
      if (ok) flash(item.el);
      return ok;
    } catch (e) {
      return false;
    }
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
        ok = await fillOne(el, list);
      } catch (e) {
        ok = false;
      }
      if (ok) {
        count++;
        done.add(index);
        filledOnce.add(el);
        flash(el);
      }
    }
    return { count, done: [...done] };
  }

  // ---------- то, что человек заполнил сам ----------

  // Поля, которые человек заполнил на странице вручную и которых расширение ещё не знает.
  // Вызывается только по кнопке «Запомнить заполненное».
  function typed(defs) {
    if (window !== window.top && (window.innerWidth < 200 || window.innerHeight < 100)) return [];
    const prepared = prepare(Array.isArray(defs) ? defs : []);
    const seen = new Set();
    const out = [];
    for (const el of collect(document)) {
      if (out.length >= MAX_TYPED) break;
      if (!usable(el) || isEmpty(el) || el.type === 'search') continue;
      const option = el.tagName === 'SELECT' ? el.selectedOptions[0] : null;
      const value = String(option ? option.textContent : el.value)
        .replace(/\s+/g, ' ')
        .trim();
      if (!value || value.length > 300) continue; // длинные ответы — не анкетные данные
      const index = match(el, prepared);
      if (index >= 0 && prepared[index].hasValue) continue; // это поле расширение уже знает
      const info = index >= 0 ? { label: String((defs[index] && defs[index].label) || ''), keywords: [] } : describe(el);
      if (!info || !info.label) continue;
      const key = index >= 0 ? index : norm(info.label);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ index: index >= 0 ? index : null, label: info.label, keywords: info.keywords, value });
    }
    return out;
  }

  // ---------- текст вакансии ----------

  const NOT_CONTENT =
    'nav,footer,form,aside,script,style,noscript,template,button,select,textarea,svg,iframe,dialog,' +
    '[role="navigation"],[role="contentinfo"],[role="dialog"],[aria-hidden="true"]';
  const BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,tr,dt,dd,blockquote,pre,div,section,article,main';

  // Основной текст страницы — описание вакансии для списка откликов. Меню, подвал,
  // формы и скрытые блоки пропускаются. Вызывается только по действию пользователя.
  function pageText() {
    let root = document.body;
    let best = 0;
    for (const node of [...document.querySelectorAll('main,article,[role="main"]')].slice(0, 20)) {
      const size = (node.textContent || '').length;
      if (size >= 200 && size > best && !node.closest(NOT_CONTENT)) {
        root = node;
        best = size;
      }
    }
    if (!root) return '';
    const lines = [];
    let block = null;
    let total = 0;
    let steps = 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode()) && total < MAX_PAGE_TEXT && steps++ < 20000) {
      const text = node.nodeValue.replace(/\s+/g, ' ');
      if (!text.trim()) continue;
      const parent = node.parentElement;
      if (!parent || parent.closest(NOT_CONTENT)) continue;
      if (parent.checkVisibility && !parent.checkVisibility({ checkVisibilityCSS: true })) continue;
      const owner = parent.closest(BLOCK);
      if (owner !== block || !lines.length) {
        lines.push(text);
        block = owner;
      } else {
        lines[lines.length - 1] += text;
      }
      total += text.length;
    }
    const out = lines
      .map((line) => line.trim())
      .filter(Boolean)
      .join('\n')
      .slice(0, MAX_PAGE_TEXT);
    return out.length >= 200 ? out : ''; // обрывок вроде «Apply now» — не описание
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

  window.__formAutofill = { scan, fill, unfilled, fillMissing, typed, pageText, toast, findResume, attach };
})();
