const fillBtn = document.getElementById('fill');
const resultEl = document.getElementById('result');

document.getElementById('options').addEventListener('click', () => chrome.runtime.openOptionsPage());

fillBtn.addEventListener('click', async () => {
  const { fields } = await chrome.storage.local.get('fields');
  if (!Array.isArray(fields) || !fields.some((f) => f.value)) {
    resultEl.textContent = 'Сначала впишите значения в настройках';
    return;
  }
  fillBtn.disabled = true;
  resultEl.className = '';
  resultEl.textContent = 'Заполняю…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const count = await triggerFill(tab.id);
    resultEl.className = count ? 'ok' : '';
    resultEl.textContent = count ? 'Заполнено полей: ' + count : 'Подходящих пустых полей нет';
  } catch (e) {
    resultEl.textContent = 'На этой странице расширение не работает';
  }
  fillBtn.disabled = false;
});
