(function () {
  'use strict';

  const SETTINGS_KEY = 'quickciteSettings';
  const state = {
    record: null,
    settings: { ...QuickCite.DEFAULT_SETTINGS },
    formatId: 'apa7',
    history: [],
    toastTimer: null
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  function sendMessage(message) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(message, (response) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError) reject(new Error(runtimeError.message));
        else resolve(response);
      });
    });
  }

  function showToast(message, isError) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.toggle('error', Boolean(isError));
    toast.classList.add('visible');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.remove('visible'), 2600);
  }

  function setMode(mode) {
    $('#loadingState').classList.toggle('hidden', mode !== 'loading');
    $('#errorState').classList.toggle('hidden', mode !== 'error');
    $('#recordState').classList.toggle('hidden', mode !== 'record');
  }

  function populateFormats() {
    const select = $('#formatSelect');
    select.innerHTML = '';
    QuickCite.FORMAT_DEFINITIONS.forEach((format) => {
      const option = document.createElement('option');
      option.value = format.id;
      option.textContent = format.label;
      select.appendChild(option);
    });
    select.value = state.formatId;
  }

  function authorInputValue(record) {
    return (record.authors || []).map((author) => QuickCite.displayName ? QuickCite.displayName(author) : QuickCite.parseName(author).name).filter(Boolean).join('; ');
  }

  function setFieldValue(field, value) {
    const input = document.querySelector(`[data-field="${field}"]`);
    if (input) input.value = value || '';
  }

  function renderRecord() {
    const record = state.record;
    if (!record) return;
    setFieldValue('title', record.title);
    setFieldValue('authors', authorInputValue(record));
    setFieldValue('journal', record.journal);
    setFieldValue('journalAbbr', record.journalAbbr);
    setFieldValue('year', record.year);
    setFieldValue('month', QuickCite.monthShort ? QuickCite.monthShort(record.month) : record.month);
    setFieldValue('volume', record.volume);
    setFieldValue('issue', record.issue);
    setFieldValue('pages', record.pages);
    setFieldValue('doi', record.doi);
    setFieldValue('pmid', record.pmid);
    setFieldValue('pmcid', record.pmcid);

    renderPreview();
  }

  function renderPreview() {
    if (!state.record) return;
    const format = QuickCite.FORMAT_DEFINITIONS.find((item) => item.id === state.formatId) || QuickCite.FORMAT_DEFINITIONS[0];
    const citation = QuickCite.formatCitation(state.record, state.formatId, state.settings.customFormat, { includeAccessDate: state.settings.includeAccessDate });
    $('#formatDescription').textContent = format.description;
    $('#previewFormat').textContent = format.label;
    $('#citationPreview').value = citation;
    $('#downloadExtension').textContent = `.${QuickCite.extensionForFormat(state.formatId)}`;
  }

  function readFields() {
    if (!state.record) return;
    const values = Object.fromEntries($$('[data-field]').map((input) => [input.dataset.field, input.value.trim()]));
    state.record = QuickCite.normalizeRecord({
      ...state.record,
      ...values,
      authors: QuickCite.parseAuthorInput(values.authors)
    });
    renderPreview();
  }

  async function loadSettings() {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    state.settings = { ...QuickCite.DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] || {}) };
    state.formatId = state.settings.defaultFormat || 'apa7';
    populateFormats();
  }

  async function loadHistory() {
    try {
      const response = await sendMessage({ type: 'GET_HISTORY' });
      state.history = response?.ok ? response.history : [];
    } catch (_) {
      state.history = [];
    }
    renderHistory();
  }

  function renderHistory() {
    const list = $('#historyList');
    list.innerHTML = '';
    if (!state.history.length) {
      list.innerHTML = '<div class="history-empty">生成后点击“存入文库”，你的本机引用会出现在这里。</div>';
      return;
    }
    state.history.slice(0, 3).forEach((item) => {
      const button = document.createElement('button');
      button.className = 'history-item';
      button.type = 'button';
      const record = item.record || {};
      const mark = document.createElement('span');
      mark.className = 'history-item-mark';
      mark.textContent = (record.journal || record.sourceLabel || '文').slice(0, 1);
      const text = document.createElement('span');
      text.className = 'history-item-text';
      const title = document.createElement('span');
      title.className = 'history-item-title';
      title.textContent = record.title || '未命名文献';
      const meta = document.createElement('span');
      meta.className = 'history-item-meta';
      meta.textContent = [record.journal, record.year, item.formatId].filter(Boolean).join(' · ');
      text.append(title, meta);
      button.append(mark, text);
      button.addEventListener('click', () => {
        state.record = QuickCite.normalizeRecord(record);
        state.formatId = item.formatId || state.formatId;
        $('#formatSelect').value = state.formatId;
        renderRecord();
        showToast('已载入这条引用');
      });
      list.appendChild(button);
    });
  }

  async function identify() {
    setMode('loading');
    try {
      const response = await sendMessage({ type: 'GET_ACTIVE_RECORD' });
      if (!response?.ok) throw new Error(response?.error || '当前页面没有可读取的文献内容');
      state.record = QuickCite.normalizeRecord(response.record);
      setMode('record');
      renderRecord();
      if (state.settings.autoEnrich && (state.record.doi || state.record.pmid)) {
        const enriched = await sendMessage({ type: 'ENRICH_RECORD', record: state.record });
        if (enriched?.ok && enriched.record) {
          state.record = QuickCite.normalizeRecord(enriched.record);
          renderRecord();
        }
      }
    } catch (error) {
      $('#errorText').textContent = error.message || '这可能是 Chrome 系统页面、扩展商店页面或受限 PDF。';
      setMode('error');
    }
  }

  async function copyCitation() {
    const value = $('#citationPreview').value;
    try {
      await navigator.clipboard.writeText(value);
    } catch (_) {
      const textarea = $('#citationPreview');
      textarea.focus();
      textarea.select();
      document.execCommand('copy');
      textarea.setSelectionRange(0, 0);
    }
    showToast('引用已复制到剪贴板');
  }

  async function saveCitation() {
    if (!state.record) return;
    const response = await sendMessage({
      type: 'SAVE_CITATION',
      record: state.record,
      formatId: state.formatId,
      customFormat: state.settings.customFormat,
      citation: $('#citationPreview').value
    });
    if (!response?.ok) throw new Error(response?.error || '保存失败');
    showToast('已保存到本机文库');
    await loadHistory();
  }

  async function downloadCitation() {
    if (!state.record) return;
    const formatId = state.formatId;
    const content = $('#citationPreview').value;
    const mime = formatId === 'csljson' ? 'application/json' : 'text/plain';
    const blobUrl = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
    const filename = QuickCite.filenameForRecord(state.record, formatId);
    chrome.downloads.download({ url: blobUrl, filename, saveAs: true }, (downloadId) => {
      const error = chrome.runtime.lastError;
      setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      if (error) showToast(error.message || '下载失败', true);
      else showToast(`已导出 ${filename}`);
    });
  }

  function openLibrary() {
    chrome.runtime.openOptionsPage();
  }

  function bindEvents() {
    $('#settingsButton').addEventListener('click', openLibrary);
    $('#optionsLink').addEventListener('click', openLibrary);
    $('#viewLibraryButton').addEventListener('click', openLibrary);
    $('#retryButton').addEventListener('click', identify);
    $('#formatSelect').addEventListener('change', (event) => {
      state.formatId = event.target.value;
      renderPreview();
    });
    $$('[data-field]').forEach((input) => input.addEventListener('input', readFields));
    $('#copyButton').addEventListener('click', () => copyCitation().catch((error) => showToast(error.message, true)));
    $('#saveButton').addEventListener('click', () => saveCitation().catch((error) => showToast(error.message, true)));
    $('#downloadButton').addEventListener('click', () => downloadCitation().catch((error) => showToast(error.message, true)));
  }

  async function init() {
    bindEvents();
    await loadSettings();
    await Promise.all([identify(), loadHistory()]);
  }

  document.addEventListener('DOMContentLoaded', () => init().catch((error) => {
    $('#errorText').textContent = error.message || 'QuickCite 初始化失败';
    setMode('error');
  }));
})();
