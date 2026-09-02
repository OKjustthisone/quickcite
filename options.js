(function () {
  'use strict';

  const SETTINGS_KEY = 'quickciteSettings';
  const HISTORY_KEY = 'quickciteHistory';
  let settings = { ...QuickCite.DEFAULT_SETTINGS };
  let toastTimer;

  const $ = (selector) => document.querySelector(selector);

  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 2400);
  }

  function populateFormats() {
    const select = $('#defaultFormat');
    select.innerHTML = '';
    QuickCite.FORMAT_DEFINITIONS.forEach((format) => {
      const option = document.createElement('option');
      option.value = format.id;
      option.textContent = format.label;
      select.appendChild(option);
    });
    select.value = settings.defaultFormat;
  }

  function renderStyleGrid() {
    const grid = $('#styleGrid');
    grid.innerHTML = '';
    QuickCite.FORMAT_DEFINITIONS.filter((format) => !['custom', 'bibtex', 'ris', 'csljson'].includes(format.id)).forEach((format) => {
      const item = document.createElement('div');
      item.className = `style-option${format.id === settings.defaultFormat ? ' active' : ''}`;
      const text = document.createElement('div');
      const title = document.createElement('span');
      title.textContent = format.label;
      const description = document.createElement('small');
      description.textContent = format.description;
      text.append(title, description);
      const chip = document.createElement('span');
      chip.className = 'style-chip';
      chip.textContent = format.id === 'vancouver' ? '[1]' : format.id === 'nature' ? 'N' : 'Aa';
      item.append(text, chip);
      grid.appendChild(item);
    });
  }

  function renderTokens() {
    const list = $('#tokenList');
    list.innerHTML = '';
    QuickCite.TOKEN_DEFINITIONS.forEach((definition) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'token-button';
      button.textContent = `{{${definition.token}}}`;
      button.title = `${definition.label} · ${definition.example}`;
      button.addEventListener('click', () => insertToken(`{{${definition.token}}}`));
      list.appendChild(button);
    });
  }

  function insertToken(token) {
    const textarea = $('#customFormat');
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    textarea.setRangeText(token, start, end, 'end');
    textarea.focus();
  }

  async function importCustomFormat(file) {
    const template = QuickCite.parseImportedCustomFormat(await file.text(), file.name);
    $('#customFormat').value = template;
    await saveSettings(false);
    showToast('自定义格式已导入');
  }

  function readForm() {
    return {
      ...settings,
      defaultFormat: $('#defaultFormat').value,
      customFormat: $('#customFormat').value.trim() || QuickCite.DEFAULT_CUSTOM_FORMAT,
      autoEnrich: $('#autoEnrich').checked,
      includeAccessDate: $('#includeAccessDate').checked
    };
  }

  async function saveSettings(showMessage) {
    settings = readForm();
    await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
    $('#saveStatus').textContent = '刚刚已保存 · 仅在本机生效';
    renderStyleGrid();
    if (showMessage) showToast('设置已保存');
  }

  async function loadHistoryCount() {
    const stored = await chrome.storage.local.get(HISTORY_KEY);
    const count = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY].length : 0;
    $('#historyCount').textContent = `${count} 条已保存`;
  }

  async function clearHistory() {
    const stored = await chrome.storage.local.get(HISTORY_KEY);
    const count = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY].length : 0;
    if (!count) return showToast('本机文库已经是空的');
    if (!window.confirm(`确定清空 ${count} 条本机引用吗？此操作无法撤销。`)) return;
    await chrome.storage.local.set({ [HISTORY_KEY]: [] });
    await loadHistoryCount();
    showToast('本机文库已清空');
  }

  async function init() {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    settings = { ...QuickCite.DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] || {}) };
    populateFormats();
    renderStyleGrid();
    renderTokens();
    $('#customFormat').value = settings.customFormat;
    $('#autoEnrich').checked = settings.autoEnrich !== false;
    $('#includeAccessDate').checked = settings.includeAccessDate === true;
    $('#defaultFormat').addEventListener('change', () => { settings.defaultFormat = $('#defaultFormat').value; renderStyleGrid(); });
    $('#saveButton').addEventListener('click', () => saveSettings(true).catch(() => showToast('保存失败')));
    $('#clearHistory').addEventListener('click', () => clearHistory().catch(() => showToast('清空失败')));
    $('#importFormatButton').addEventListener('click', () => $('#customFormatFile').click());
    $('#customFormatFile').addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      importCustomFormat(file)
        .catch((error) => showToast(error.message || '导入失败'))
        .finally(() => { event.target.value = ''; });
    });
    ['customFormat', 'autoEnrich', 'includeAccessDate'].forEach((id) => $(id === 'customFormat' ? '#customFormat' : `#${id}`).addEventListener('change', () => saveSettings(false).catch(() => {})));
    await loadHistoryCount();
  }

  document.addEventListener('DOMContentLoaded', () => init().catch(() => showToast('设置页初始化失败')));
})();
