importScripts('citation-core.js');

const SETTINGS_KEY = 'quickciteSettings';
const HISTORY_KEY = 'quickciteHistory';

chrome.runtime.onInstalled.addListener(async () => {
  const stored = await chrome.storage.local.get(SETTINGS_KEY);
  if (!stored[SETTINGS_KEY]) await chrome.storage.local.set({ [SETTINGS_KEY]: QuickCite.DEFAULT_SETTINGS });
});

async function extractActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab || tab.id == null) throw new Error('找不到当前标签页');

  let record;
  try {
    record = await chrome.tabs.sendMessage(tab.id, { type: 'QUICKCITE_EXTRACT' });
  } catch (_) {
    // Restricted pages may not have received the static content script. Try the
    // active-tab injection path once, which also covers pages opened before install.
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['citation-core.js', 'content.js'] });
    record = await chrome.tabs.sendMessage(tab.id, { type: 'QUICKCITE_EXTRACT' });
  }

  if (!record || record.error) throw new Error(record && record.error ? record.error : '当前页面没有可读取的文献内容');
  record.url = record.url || tab.url || '';
  record.title = record.title || tab.title || '';
  return QuickCite.normalizeRecord(record);
}

function mergeExternal(original, external) {
  const merged = { ...(original || {}) };
  for (const [key, value] of Object.entries(external || {})) {
    if (value == null || value === '' || (Array.isArray(value) && !value.length)) continue;
    if (key === 'authors') {
      const existingScore = (merged.authors || []).reduce((score, author) => score + QuickCite.parseName(author).given.length, 0);
      const externalScore = value.reduce((score, author) => score + QuickCite.parseName(author).given.length, 0);
      if (!merged.authors?.length || externalScore > existingScore) merged.authors = value;
    }
    else if (!merged[key]) merged[key] = value;
  }
  return QuickCite.normalizeRecord(merged);
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCrossref(doi) {
  const data = await fetchJson(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  const item = data && data.message;
  if (!item) throw new Error('Crossref 未返回记录');
  const dateParts = item.published?.['date-parts']?.[0] || item['published-print']?.['date-parts']?.[0] || item['published-online']?.['date-parts']?.[0] || [];
  return {
    title: Array.isArray(item.title) ? item.title[0] : item.title,
    authors: (item.author || []).map((author) => ({ given: author.given || '', family: author.family || '' })),
    journal: Array.isArray(item['container-title']) ? item['container-title'][0] : item['container-title'],
    journalAbbr: Array.isArray(item['short-container-title']) ? item['short-container-title'][0] : item['short-container-title'],
    year: dateParts[0] ? String(dateParts[0]) : '',
    month: dateParts[1] ? String(dateParts[1]).padStart(2, '0') : '',
    day: dateParts[2] ? String(dateParts[2]).padStart(2, '0') : '',
    volume: item.volume,
    issue: item.issue,
    pages: item.page,
    doi: item.DOI || doi,
    url: item.URL,
    publisher: item.publisher,
    type: item.type || 'journal-article'
  };
}

async function fetchPubMed(pmid) {
  const url = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${encodeURIComponent(pmid)}&retmode=json`;
  const data = await fetchJson(url);
  const item = data && data.result && data.result[String(pmid)];
  if (!item || item.error) throw new Error('PubMed 未返回记录');
  const date = QuickCite.clean(item.pubdate || item.epubdate || item.sortpubdate);
  const parsedDate = QuickCite.parseDate(date);
  const articleIds = (item.articleids || []).reduce((result, entry) => {
    if (entry.idtype && entry.value) result[entry.idtype] = entry.value;
    return result;
  }, {});
  return {
    title: item.title,
    authors: (item.authors || []).map((author) => QuickCite.parseName(author.name || author))
      .filter((author) => author.name),
    journal: item.fulljournalname || item.source,
    journalAbbr: item.source,
    year: (date.match(/(?:19|20)\d{2}/) || [])[0] || '',
    month: parsedDate.month,
    day: parsedDate.day,
    volume: item.volume,
    issue: item.issue,
    pages: item.pages,
    doi: articleIds.doi,
    pmid: String(pmid),
    pmcid: articleIds.pmc,
    url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
    type: 'journal-article'
  };
}

async function enrichRecord(record) {
  const normalized = QuickCite.normalizeRecord(record);
  const results = await Promise.allSettled([
    normalized.doi ? fetchCrossref(normalized.doi) : Promise.resolve(null),
    normalized.pmid ? fetchPubMed(normalized.pmid) : Promise.resolve(null)
  ]);
  let merged = normalized;
  const providers = [];
  const errors = [];
  for (const result of results) {
    if (result.status === 'fulfilled' && result.value) {
      merged = mergeExternal(merged, result.value);
      providers.push(result.value.doi ? 'Crossref' : 'PubMed');
    } else if (result.status === 'rejected') {
      errors.push(result.reason?.message || '补全失败');
    }
  }
  return { record: merged, providers, errors };
}

async function saveCitation(payload) {
  const stored = await chrome.storage.local.get(HISTORY_KEY);
  const history = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [];
  const record = QuickCite.normalizeRecord(payload.record);
  const item = {
    id: record.id,
    record,
    formatId: payload.formatId || 'apa7',
    citation: payload.citation || QuickCite.formatCitation(record, payload.formatId || 'apa7', payload.customFormat),
    savedAt: new Date().toISOString()
  };
  const next = [item, ...history.filter((entry) => entry.id !== item.id)].slice(0, 60);
  await chrome.storage.local.set({ [HISTORY_KEY]: next });
  return item;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      switch (message?.type) {
        case 'GET_ACTIVE_RECORD':
          sendResponse({ ok: true, record: await extractActiveTab() });
          break;
        case 'ENRICH_RECORD':
          sendResponse({ ok: true, ...(await enrichRecord(message.record)) });
          break;
        case 'SAVE_CITATION':
          sendResponse({ ok: true, item: await saveCitation(message) });
          break;
        case 'GET_HISTORY': {
          const stored = await chrome.storage.local.get(HISTORY_KEY);
          sendResponse({ ok: true, history: Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : [] });
          break;
        }
        case 'DELETE_HISTORY': {
          const stored = await chrome.storage.local.get(HISTORY_KEY);
          const history = (stored[HISTORY_KEY] || []).filter((entry) => entry.id !== message.id);
          await chrome.storage.local.set({ [HISTORY_KEY]: history });
          sendResponse({ ok: true });
          break;
        }
        case 'CLEAR_HISTORY':
          await chrome.storage.local.set({ [HISTORY_KEY]: [] });
          sendResponse({ ok: true });
          break;
        default:
          sendResponse({ ok: false, error: '未知请求' });
      }
    } catch (error) {
      sendResponse({ ok: false, error: error.message || 'QuickCite 请求失败' });
    }
  })();
  return true;
});
