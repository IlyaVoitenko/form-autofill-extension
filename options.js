const rowsEl = document.getElementById('rows');
const statusEl = document.getElementById('status');
const overwriteEl = document.getElementById('overwrite');
const autoFillEl = document.getElementById('autoFill');
const fileEl = document.getElementById('file');
const countEl = document.getElementById('count');

function updateCount() {
  const fields = readFields();
  const filled = fields.filter((f) => f.value).length;
  countEl.textContent = filled + ' из ' + fields.length + ' заполнено';
}

function addRow(field = { label: '', value: '', keywords: '' }) {
  const row = document.createElement('div');
  row.className = 'row';

  const label = document.createElement('input');
  label.type = 'text';
  label.placeholder = 'Напр. Salary expectations';
  label.value = field.label || '';
  label.dataset.key = 'label';

  const value = document.createElement('input');
  value.type = 'text';
  value.placeholder = 'Ваше значение';
  value.value = field.value || '';
  value.dataset.key = 'value';

  const keywords = document.createElement('textarea');
  keywords.placeholder = 'Необязательно: синонимы через запятую, -минус-слова';
  keywords.value = field.keywords || '';
  keywords.dataset.key = 'keywords';

  const del = document.createElement('button');
  del.className = 'del';
  del.textContent = '✕';
  del.title = 'Удалить поле';
  del.addEventListener('click', () => {
    row.remove();
    updateCount();
    save();
  });

  row.append(label, value, keywords, del);
  rowsEl.append(row);
  return row;
}

function readFields() {
  return [...rowsEl.children]
    .map((row) => {
      const field = {};
      for (const el of row.querySelectorAll('[data-key]')) field[el.dataset.key] = el.value.trim();
      return field;
    })
    .filter((f) => f.label || f.value || f.keywords);
}

function render(fields) {
  rowsEl.textContent = '';
  for (const f of fields) addRow(f);
  updateCount();
}

let statusTimer;
async function save() {
  await chrome.storage.local.set({
    fields: readFields(),
    settings: { overwrite: overwriteEl.checked, autoFill: autoFillEl.checked },
  });
  statusEl.textContent = 'Сохранено';
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (statusEl.textContent = ''), 1500);
}

let saveTimer;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 300);
}

function sanitize(list) {
  if (!Array.isArray(list)) throw new Error('Ожидался список полей');
  return list
    .filter((f) => f && typeof f === 'object')
    .map((f) => ({
      label: String(f.label || ''),
      value: String(f.value || ''),
      keywords: String(f.keywords || ''),
    }));
}

document.addEventListener('input', () => {
  updateCount();
  scheduleSave();
});

document.getElementById('add').addEventListener('click', () => {
  addRow().querySelector('input').focus();
  updateCount();
});

document.getElementById('reset').addEventListener('click', () => {
  if (!confirm('Заменить все поля стандартным набором? Ваши значения будут удалены.')) return;
  render(DEFAULT_FIELDS);
  save();
});

document.getElementById('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(readFields(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'form-autofill-fields.json';
  a.click();
  URL.revokeObjectURL(a.href);
});

document.getElementById('import').addEventListener('click', () => fileEl.click());
fileEl.addEventListener('change', async () => {
  const file = fileEl.files[0];
  fileEl.value = '';
  if (!file) return;
  try {
    render(sanitize(JSON.parse(await file.text())));
    save();
  } catch (e) {
    alert('Не удалось импортировать файл: ' + e.message);
  }
});

(async () => {
  const data = await chrome.storage.local.get(['fields', 'settings']);
  const settings = data.settings || {};
  overwriteEl.checked = !!settings.overwrite;
  autoFillEl.checked = !!settings.autoFill;
  if (Array.isArray(data.fields)) {
    render(data.fields);
  } else {
    render(DEFAULT_FIELDS);
    save();
  }
})();
