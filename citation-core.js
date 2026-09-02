(function (root) {
  'use strict';

  const DEFAULT_CUSTOM_FORMAT = '{{authors}} ({{year}}). {{title}}. {{journal}}, {{volume}}({{issue}}), {{pages}}. {{doiUrl}}';

  const DEFAULT_SETTINGS = {
    defaultFormat: 'apa7',
    customFormat: DEFAULT_CUSTOM_FORMAT,
    autoEnrich: true,
    includeAccessDate: false
  };

  const FORMAT_DEFINITIONS = [
    { id: 'apa7', label: 'APA 7th', description: '作者—年份制，适合综述和社会科学引用' },
    { id: 'vancouver', label: 'Vancouver', description: '生物医学常用编号制' },
    { id: 'nature', label: 'Nature', description: 'Nature 系列期刊常用格式' },
    { id: 'nlm', label: 'NLM / PubMed', description: '医学文献书目格式' },
    { id: 'chicago', label: 'Chicago', description: '作者—日期制' },
    { id: 'ieee', label: 'IEEE', description: '工程和计算生物学常用格式' },
    { id: 'bibtex', label: 'BibTeX', description: '导入 LaTeX、Overleaf、Zotero' },
    { id: 'ris', label: 'RIS', description: '导入 EndNote、Zotero、NoteExpress' },
    { id: 'csljson', label: 'CSL-JSON', description: '适合文献管理工具和自动化流程' },
    { id: 'custom', label: '自定义格式', description: '使用字段占位符自由组合' }
  ];

  const TOKEN_DEFINITIONS = [
    { token: 'authors', label: '作者（全名）', example: 'Zhang Wei; Smith John' },
    { token: 'authorsApa', label: '作者（APA）', example: 'Zhang, W., & Smith, J.' },
    { token: 'authorsVancouver', label: '作者（Vancouver）', example: 'Zhang W, Smith J' },
    { token: 'title', label: '题名', example: 'Article title' },
    { token: 'journal', label: '期刊', example: 'Nature Medicine' },
    { token: 'journalAbbr', label: '杂志缩写', example: 'Nat Med' },
    { token: 'year', label: '年份', example: '2025' },
    { token: 'month', label: '月份（英文缩写）', example: 'Nov' },
    { token: 'monthNumber', label: '月份（数字）', example: '11' },
    { token: 'volume', label: '卷', example: '31' },
    { token: 'issue', label: '期', example: '4' },
    { token: 'pages', label: '页码', example: '123-130' },
    { token: 'doi', label: 'DOI', example: '10.1038/s41591-025-...' },
    { token: 'doiUrl', label: 'DOI 链接', example: 'https://doi.org/...' },
    { token: 'pmid', label: 'PMID', example: '12345678' },
    { token: 'pmcid', label: 'PMCID', example: 'PMC1234567' },
    { token: 'url', label: '网页链接', example: 'https://...' },
    { token: 'accessDate', label: '访问日期', example: '2025-04-09' },
    { token: 'publisher', label: '出版社', example: 'Springer Nature' },
    { token: 'type', label: '文献类型', example: 'journal-article' }
  ];

  const MONTH_SHORT_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH_LONG_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function clean(value) {
    return String(value == null ? '' : value)
      .replace(/\s+/g, ' ')
      .replace(/^\s+|\s+$/g, '')
      .trim();
  }

  function firstText(...values) {
    for (const value of values.flat(Infinity)) {
      if (value == null || typeof value === 'object') continue;
      const text = clean(value);
      if (text) return text;
    }
    return '';
  }

  function unique(values) {
    const seen = new Set();
    return values.filter((value) => {
      const key = clean(value).toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function stripTrailingPunctuation(value) {
    return clean(value).replace(/[.,;:，。；：)\]}]+$/g, '');
  }

  function parseName(value) {
    if (value && typeof value === 'object') {
      const family = clean(value.family || value.lastName || value.surname);
      const given = clean(value.given || value.firstName || value.foreName || value.initials);
      const literal = clean(value.literal || value.name);
      if (family || given) {
        return { family, given, name: clean(literal || [given, family].filter(Boolean).join(' ')) };
      }
      if (literal) return parseName(literal);
    }

    const text = clean(value);
    if (!text) return { family: '', given: '', name: '' };
    if (text.includes(',')) {
      const parts = text.split(',').map(clean).filter(Boolean);
      const family = parts.shift() || '';
      return { family, given: parts.join(' '), name: [parts.join(' '), family].filter(Boolean).join(' ') };
    }
    const parts = text.split(' ').filter(Boolean);
    if (parts.length === 1) return { family: parts[0], given: '', name: parts[0] };
    if (/^[A-Z]{1,5}\.?$/.test(parts.at(-1)) && parts.length > 1) {
      const given = parts.pop();
      const family = parts.join(' ');
      return { family, given, name: [family, given].filter(Boolean).join(' ') };
    }
    const family = parts.pop();
    const given = parts.join(' ');
    return { family, given, name: text };
  }

  function parseAuthorInput(value) {
    if (Array.isArray(value)) return value.map(parseName).filter((author) => author.name);
    return unique(String(value || '').split(/\s*;\s*|\s+and\s+|\n+/i))
      .map(parseName)
      .filter((author) => author.name);
  }

  function displayName(author) {
    const parsed = parseName(author);
    return clean(parsed.name || [parsed.given, parsed.family].filter(Boolean).join(' '));
  }

  function initials(value) {
    return clean(value)
      .replace(/[-–—]/g, ' ')
      .split(/[\s.]+/)
      .filter(Boolean)
      .map((part) => part[0].toUpperCase())
      .join('');
  }

  function authorFullText(record) {
    return (record.authors || []).map(displayName).filter(Boolean).join('; ');
  }

  function authorApaText(record) {
    const authors = (record.authors || []).map(parseName).filter((author) => author.family || author.given);
    if (!authors.length) return '无作者';
    const formatted = authors.map((author) => {
      const family = author.family || author.name;
      const given = initials(author.given);
      return given ? `${family}, ${given.split('').join('. ')}.` : family;
    });
    if (formatted.length === 1) return formatted[0];
    if (formatted.length === 2) return `${formatted[0]} & ${formatted[1]}`;
    if (formatted.length <= 20) return `${formatted.slice(0, -1).join(', ')}, & ${formatted.at(-1)}`;
    return `${formatted.slice(0, 19).join(', ')}, ... ${formatted.at(-1)}`;
  }

  function authorVancouverText(record) {
    const authors = (record.authors || []).map(parseName).filter((author) => author.family || author.given);
    if (!authors.length) return '无作者';
    const formatted = authors.map((author) => `${author.family || author.name} ${initials(author.given)}`.trim());
    return formatted.length > 6 ? `${formatted.slice(0, 6).join(', ')}, et al` : formatted.join(', ');
  }

  function authorNatureText(record) {
    const authors = (record.authors || []).map(parseName).filter((author) => author.family || author.given);
    if (!authors.length) return '无作者';
    const formatted = authors.map((author) => `${author.family || author.name} ${initials(author.given)}`.trim());
    if (formatted.length === 1) return formatted[0];
    if (formatted.length === 2) return `${formatted[0]} & ${formatted[1]}`;
    return formatted.length > 10 ? `${formatted.slice(0, 10).join(', ')}, et al.` : `${formatted.slice(0, -1).join(', ')} & ${formatted.at(-1)}`;
  }

  function normalizeMonth(value) {
    const text = clean(value);
    if (!text) return '';
    const numeric = text.match(/^(0?[1-9]|1[0-2])月?$/);
    if (numeric) return numeric[1].padStart(2, '0');
    const index = [...MONTH_SHORT_NAMES, ...MONTH_LONG_NAMES].findIndex((name) => name.toLowerCase() === text.toLowerCase());
    if (index >= 0) return String(index % 12 + 1).padStart(2, '0');
    return text;
  }

  function monthShort(value) {
    const normalized = normalizeMonth(value);
    const number = Number.parseInt(normalized, 10);
    return number >= 1 && number <= 12 ? MONTH_SHORT_NAMES[number - 1] : normalized;
  }

  function parseDate(value) {
    const text = clean(value);
    const year = (text.match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/) || [])[1] || '';
    const monthNames = [...MONTH_LONG_NAMES, ...MONTH_SHORT_NAMES].join('|');
    const numericMonth = (text.match(/(?:^|[-/. ])(0?[1-9]|1[0-2])(?:[-/. ]|$)/) || [])[1] || '';
    const namedMonth = (text.match(new RegExp(`\\b(?:${monthNames})\\b`, 'i')) || [])[0] || '';
    const month = normalizeMonth(numericMonth || namedMonth);
    const isoDay = (text.match(/(?:^|\D)(?:19|20)\d{2}[-/.](?:0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])(?:\D|$)/) || [])[1] || '';
    const trailingYearDay = (text.match(/(?:^|\D)(?:0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])[-/.](?:19|20)\d{2}(?:\D|$)/) || [])[1] || '';
    const namedDayAfter = (text.match(new RegExp(`(?:${monthNames})[\\s,/-]+(0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?(?:\\D|$)`, 'i')) || [])[1] || '';
    const namedDayBefore = (text.match(new RegExp(`(?:^|\\D)(0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?[\\s,/-]+(?:${monthNames})(?:\\D|$)`, 'i')) || [])[1] || '';
    const day = isoDay || trailingYearDay || namedDayAfter || namedDayBefore;
    return { year, month, day: day ? String(day).padStart(2, '0') : '' };
  }

  function normalizeDoi(value) {
    let text = clean(value);
    if (!text) return '';
    text = text.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
    const match = text.match(/10\.\d{4,9}\/[\-._;()/:a-z0-9]+/i);
    return stripTrailingPunctuation(match ? match[0] : text);
  }

  function findDoi(values) {
    for (const value of values.flat(Infinity)) {
      const doi = normalizeDoi(value);
      if (/^10\.\d{4,9}\//i.test(doi)) return doi;
    }
    return '';
  }

  function findPmid(values) {
    for (const value of values.flat(Infinity)) {
      const match = clean(value).match(/(?:pmid(?:\s*:\s*|\/)|pubmed\.ncbi\.nlm\.nih\.gov\/|ncbi\.nlm\.nih\.gov\/pubmed\/)(\d{5,10})/i) || clean(value).match(/^\s*(\d{5,10})\s*$/);
      if (match) return match[1];
    }
    return '';
  }

  function metaValues(doc) {
    const result = {};
    if (!doc || !doc.querySelectorAll) return result;
    doc.querySelectorAll('meta').forEach((node) => {
      const key = clean(node.getAttribute('name') || node.getAttribute('property') || node.getAttribute('itemprop')).toLowerCase();
      const value = clean(node.getAttribute('content'));
      if (!key || !value) return;
      if (!result[key]) result[key] = [];
      result[key].push(value);
    });
    return result;
  }

  function firstValue(meta, keys) {
    for (const key of keys) {
      const value = (meta[key] || [])[0];
      if (value) return value;
    }
    return '';
  }

  function allValues(meta, keys) {
    return unique(keys.flatMap((key) => meta[key] || []));
  }

  function jsonLdArticles(doc) {
    const items = [];
    if (!doc || !doc.querySelectorAll) return items;
    doc.querySelectorAll('script[type="application/ld+json"]').forEach((node) => {
      try {
        const parsed = JSON.parse(node.textContent || '');
        const values = Array.isArray(parsed) ? parsed : (parsed && parsed['@graph'] ? parsed['@graph'] : [parsed]);
        values.filter(Boolean).forEach((item) => {
          const types = Array.isArray(item['@type']) ? item['@type'] : [item['@type']];
          if (types.some((type) => /article|scholarly|publication/i.test(String(type))) || item.headline || item.isPartOf) items.push(item);
        });
      } catch (_) {
        // Some publisher pages contain invalid JSON-LD. Other metadata is still useful.
      }
    });
    return items;
  }

  function jsonLdAuthors(value) {
    const values = Array.isArray(value) ? value : value ? [value] : [];
    return values.flatMap((author) => {
      if (typeof author === 'string') return [parseName(author)];
      if (author && author.name) return [parseName(author.name)];
      return [parseName(author)];
    }).filter((author) => author.name);
  }

  function jsonLdIdentifier(item, type) {
    const values = [];
    if (!item) return '';
    if (item.identifier) values.push(item.identifier);
    if (item.sameAs) values.push(item.sameAs);
    const flat = values.flat(Infinity).map((value) => {
      if (value && typeof value === 'object') return value.value || value.name || value.url || '';
      return value;
    });
    return type === 'doi' ? findDoi(flat) : findPmid(flat);
  }

  function sourceInfo(url) {
    let host = '';
    try { host = new URL(url).hostname.toLowerCase(); } catch (_) {}
    if (/pubmed\.ncbi\.nlm\.nih\.gov$/.test(host)) return { source: 'pubmed', sourceLabel: 'PubMed' };
    if (/pmc\.ncbi\.nlm\.nih\.gov$/.test(host)) return { source: 'pmc', sourceLabel: 'PubMed Central' };
    if (/europepmc\.org$/.test(host)) return { source: 'europepmc', sourceLabel: 'Europe PMC' };
    if (/doi\.org$/.test(host)) return { source: 'doi', sourceLabel: 'DOI' };
    if (/crossref\.org$/.test(host)) return { source: 'crossref', sourceLabel: 'Crossref' };
    if (/scholar\.google\./.test(host)) return { source: 'scholar', sourceLabel: 'Google Scholar' };
    if (/nature\.com$/.test(host)) return { source: 'nature', sourceLabel: 'Nature' };
    if (/sciencedirect\.com$/.test(host)) return { source: 'sciencedirect', sourceLabel: 'ScienceDirect' };
    if (/springer\.com$|link\.springer\.com$/.test(host)) return { source: 'springer', sourceLabel: 'Springer' };
    if (/wiley\.com$|onlinelibrary\.wiley\.com$/.test(host)) return { source: 'wiley', sourceLabel: 'Wiley' };
    if (/biomedcentral\.com$/.test(host)) return { source: 'bmc', sourceLabel: 'BMC' };
    if (/bioarxiv\.org$/.test(host)) return { source: 'biorxiv', sourceLabel: 'bioRxiv' };
    if (/thelancet\.com$/.test(host)) return { source: 'lancet', sourceLabel: 'The Lancet' };
    if (/nejm\.org$/.test(host)) return { source: 'nejm', sourceLabel: 'NEJM' };
    if (/bmj\.com$/.test(host)) return { source: 'bmj', sourceLabel: 'BMJ' };
    if (/jamanetwork\.com$/.test(host)) return { source: 'jama', sourceLabel: 'JAMA' };
    if (/cell\.com$/.test(host)) return { source: 'cell', sourceLabel: 'Cell Press' };
    if (/pnas\.org$/.test(host)) return { source: 'pnas', sourceLabel: 'PNAS' };
    if (/frontiersin\.org$/.test(host)) return { source: 'frontiers', sourceLabel: 'Frontiers' };
    if (/mdpi\.com$/.test(host)) return { source: 'mdpi', sourceLabel: 'MDPI' };
    if (/academic\.oup\.com$/.test(host)) return { source: 'oup', sourceLabel: 'Oxford Academic' };
    if (/plos\.org$/.test(host)) return { source: 'plos', sourceLabel: 'PLOS' };
    return { source: host.replace(/^www\./, '') || 'web', sourceLabel: host.replace(/^www\./, '') || '网页' };
  }

  function normalizeRecord(input) {
    const record = { ...(input || {}) };
    const parsedDate = record.date ? parseDate(record.date) : {};
    record.title = clean(record.title);
    record.authors = (Array.isArray(record.authors) ? record.authors : parseAuthorInput(record.authors || '')).map(parseName).filter((author) => author.name || author.family || author.given);
    record.journal = clean(record.journal || record.journalTitle || record.publicationName);
    record.journalAbbr = firstText(
      record.journalAbbr,
      record.journalAbbreviation,
      record.journalAbbrev,
      record.journalShort,
      record.shortJournal,
      record.containerTitleShort,
      record['container-title-short'],
      record.isoAbbreviation,
      record.isoabbreviation
    );
    record.year = clean(record.year || parsedDate.year);
    record.month = normalizeMonth(record.month || parsedDate.month);
    record.day = clean(record.day || parsedDate.day);
    record.volume = clean(record.volume);
    record.issue = clean(record.issue || record.number);
    record.pages = clean(record.pages || record.pageRange || [record.firstPage, record.lastPage].filter(Boolean).join('-'));
    record.doi = normalizeDoi(record.doi);
    record.pmid = clean(record.pmid).replace(/\D/g, '');
    record.pmcid = clean(record.pmcid);
    record.url = clean(record.url);
    record.publisher = clean(record.publisher);
    record.type = clean(record.type || 'journal-article');
    record.source = clean(record.source);
    record.sourceLabel = clean(record.sourceLabel);
    record.accessDate = clean(record.accessDate || new Date().toISOString().slice(0, 10));
    if (!record.id) record.id = record.doi ? `doi:${record.doi.toLowerCase()}` : record.pmid ? `pmid:${record.pmid}` : `page:${record.url || record.title}`;
    if (!record.sourceLabel && record.url) Object.assign(record, sourceInfo(record.url));
    record.completeness = completeness(record);
    return record;
  }

  function extractFromDocument(doc) {
    const meta = metaValues(doc);
    const jsonItems = jsonLdArticles(doc);
    const json = jsonItems[0] || {};
    const jsonJournal = json.isPartOf || json.periodical || json.publication || {};
    const canonical = firstValue(meta, ['og:url', 'twitter:url']) || (doc.querySelector('link[rel="canonical"]') || {}).href || (root.location && root.location.href) || '';
    const title = firstValue(meta, ['citation_title', 'dc.title', 'dcterms.title', 'og:title', 'twitter:title']) || clean(json.headline || json.name || '') || clean(doc.title) || clean((doc.querySelector('h1') || {}).textContent);
    const authorValues = allValues(meta, ['citation_author', 'citation_authors', 'dc.creator', 'dcterms.creator', 'author', 'parsely-author', 'article:author']);
    const jsonAuthors = jsonLdAuthors(json.author);
    const authors = (authorValues.length ? parseAuthorInput(authorValues.join('; ')) : jsonAuthors);
    const date = firstValue(meta, ['citation_publication_date', 'citation_date', 'prism.publicationdate', 'dc.date', 'dcterms.issued', 'article:published_time', 'date']) || json.datePublished || json.dateCreated || '';
    const parsedDate = parseDate(date);
    const doiCandidates = allValues(meta, ['citation_doi', 'dc.identifier', 'dcterms.identifier', 'prism.doi', 'doi']);
    doiCandidates.push(jsonLdIdentifier(json, 'doi'));
    doiCandidates.push(canonical);
    const pmidCandidates = allValues(meta, ['citation_pmid', 'pmid', 'dc.identifier', 'dcterms.identifier', 'ncbi_uidlist']);
    pmidCandidates.push(jsonLdIdentifier(json, 'pmid'));
    pmidCandidates.push(canonical);
    const source = sourceInfo(canonical);
    const pageRange = firstValue(meta, ['citation_pages', 'prism.pagerange', 'article:page_range']) || clean(json.pagination || [json.pageStart, json.pageEnd].filter(Boolean).join('-'));
    const record = normalizeRecord({
      title,
      authors,
      journal: firstValue(meta, ['citation_journal_title', 'prism.publicationname', 'dc.source', 'dcterms.source']) || clean(jsonJournal.name || jsonJournal.headline || ''),
      journalAbbr: firstValue(meta, ['citation_journal_abbreviation', 'citation_journal_abbrev', 'citation_short_journal_title', 'citation_journal_short']) || firstText(jsonJournal.alternateName, jsonJournal.abbreviation, jsonJournal.shortTitle, jsonJournal.shortName),
      year: parsedDate.year,
      month: parsedDate.month,
      day: parsedDate.day,
      volume: firstValue(meta, ['citation_volume', 'prism.volume']) || clean(json.volumeNumber || ''),
      issue: firstValue(meta, ['citation_issue', 'prism.number']) || clean(json.issueNumber || ''),
      pages: pageRange,
      firstPage: firstValue(meta, ['citation_firstpage', 'prism.startpage']) || clean(json.pageStart || ''),
      lastPage: firstValue(meta, ['citation_lastpage', 'prism.endpage']) || clean(json.pageEnd || ''),
      doi: findDoi(doiCandidates),
      pmid: findPmid(pmidCandidates),
      pmcid: firstValue(meta, ['citation_pmcid', 'pmcid']),
      url: canonical,
      publisher: firstValue(meta, ['citation_publisher', 'dc.publisher', 'dcterms.publisher']) || clean((json.publisher || {}).name || json.publisher || ''),
      type: clean((Array.isArray(json['@type']) ? json['@type'][0] : json['@type']) || 'journal-article'),
      abstract: firstValue(meta, ['citation_abstract', 'description', 'og:description']) || clean(json.description || '')
    });
    Object.assign(record, source);
    if (!record.pages && (record.firstPage || record.lastPage)) record.pages = [record.firstPage, record.lastPage].filter(Boolean).join('-');
    record.completeness = completeness(record);
    return record;
  }

  function completeness(record) {
    const checks = [record.title, record.authors && record.authors.length, record.journal, record.year, record.doi || record.pmid, record.pages || record.volume];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }

  function valueMap(record) {
    const normalized = normalizeRecord(record);
    return {
      authors: authorFullText(normalized),
      authorsApa: authorApaText(normalized),
      authorsVancouver: authorVancouverText(normalized),
      authorsNature: authorNatureText(normalized),
      title: normalized.title || '未识别题名',
      journal: normalized.journal,
      journalAbbr: normalized.journalAbbr,
      journalAbbreviation: normalized.journalAbbr,
      year: normalized.year,
      month: monthShort(normalized.month),
      monthNumber: normalized.month,
      volume: normalized.volume,
      issue: normalized.issue,
      pages: normalized.pages,
      doi: normalized.doi,
      doiUrl: normalized.doi ? `https://doi.org/${normalized.doi}` : '',
      pmid: normalized.pmid,
      pmcid: normalized.pmcid,
      url: normalized.url,
      accessDate: normalized.accessDate,
      publisher: normalized.publisher,
      type: normalized.type
    };
  }

  function tidyCitation(value) {
    return String(value || '')
      .replace(/\s+([,.;:])/g, '$1')
      .replace(/([,.;:])\s*([,.;:])/g, '$1')
      .replace(/\(\s*\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+\./g, '.')
      .trim();
  }

  function formatApa(record) {
    const value = valueMap(record);
    const date = value.year ? `(${value.year}).` : '(n.d.).';
    const journal = [value.journal, value.volume && value.volume, value.issue && `(${value.issue})`].filter(Boolean).join(', ');
    const source = journal ? `${journal}${value.pages ? `, ${value.pages}` : ''}.` : '';
    return tidyCitation(`${value.authorsApa}. ${date} ${value.title}. ${source} ${value.doiUrl || value.url}`);
  }

  function formatVancouver(record) {
    const value = valueMap(record);
    const journal = [value.journal, value.year].filter(Boolean).join('. ');
    const issue = value.volume ? `${value.volume}${value.issue ? `(${value.issue})` : ''}` : '';
    const details = [issue, value.pages].filter(Boolean).join(':');
    const doi = value.doi ? `doi:${value.doi}.` : '';
    return tidyCitation(`${value.authorsVancouver}. ${value.title}. ${journal}${journal ? '.' : ''} ${details}${details ? '.' : ''} ${doi || value.url}`);
  }

  function formatNature(record) {
    const value = valueMap(record);
    const journal = [value.journal, value.volume && value.volume + (value.pages ? `, ${value.pages}` : '')].filter(Boolean).join(' ');
    const year = value.year ? `(${value.year})` : '';
    return tidyCitation(`${value.authorsNature}. ${value.title}. ${journal} ${year}. ${value.doiUrl || value.url}`);
  }

  function formatNlm(record) {
    const value = valueMap(record);
    const details = [value.year, value.volume && `${value.volume}${value.issue ? `(${value.issue})` : ''}`].filter(Boolean).join(';');
    const pageDetails = value.pages ? `${details ? ':' : ''}${value.pages}` : '';
    return tidyCitation(`${value.authorsVancouver}. ${value.title}. ${value.journal || '网页文献'}. ${details}${pageDetails}. ${value.doi ? `doi:${value.doi}.` : `Available from: ${value.url}`}`);
  }

  function formatChicago(record) {
    const value = valueMap(record);
    const details = [value.volume && `vol. ${value.volume}`, value.issue && `no. ${value.issue}`, value.year && `(${value.year})`, value.pages && `pp. ${value.pages}`].filter(Boolean).join(', ');
    return tidyCitation(`${value.authors}. “${value.title}.” ${value.journal || '网页文献'}${details ? `, ${details}` : ''}. ${value.doiUrl || value.url}`);
  }

  function formatIeee(record) {
    const value = valueMap(record);
    const details = [value.volume && `vol. ${value.volume}`, value.issue && `no. ${value.issue}`, value.pages && `pp. ${value.pages}`, value.year].filter(Boolean).join(', ');
    return tidyCitation(`[1] ${value.authorsVancouver}, “${value.title},” ${value.journal || '网页文献'}${details ? `, ${details}` : ''}${value.doi ? `, doi: ${value.doi}` : ''}.`);
  }

  function escapeBib(value) {
    return String(value || '').replace(/[{}]/g, '').replace(/([\\])/g, '\\$1');
  }

  function bibtexKey(record) {
    const first = parseName((record.authors || [])[0] || '').family || 'article';
    return `${first.toLowerCase().replace(/[^a-z0-9]+/gi, '') || 'article'}${record.year || 'nd'}`;
  }

  function formatBibtex(record) {
    const value = valueMap(record);
    const authors = (record.authors || []).map((author) => {
      const parsed = parseName(author);
      return [parsed.family, parsed.given].filter(Boolean).join(', ');
    }).join(' and ');
    const lines = [
      `@article{${bibtexKey(record)},`,
      `  title = {${escapeBib(value.title)}},`,
      `  author = {${escapeBib(authors)}},`,
      value.journal && `  journal = {${escapeBib(value.journal)}},`,
      value.year && `  year = {${escapeBib(value.year)}},`,
      value.volume && `  volume = {${escapeBib(value.volume)}},`,
      value.issue && `  number = {${escapeBib(value.issue)}},`,
      value.pages && `  pages = {${escapeBib(value.pages)}},`,
      value.doi && `  doi = {${escapeBib(value.doi)}},`,
      !value.doi && value.url && `  url = {${escapeBib(value.url)}},`,
      '}'
    ].filter(Boolean);
    return lines.join('\n');
  }

  function formatRis(record) {
    const value = valueMap(record);
    const lines = ['TY  - JOUR'];
    (record.authors || []).map(parseName).forEach((author) => {
      lines.push(`AU  - ${[author.family, author.given].filter(Boolean).join(', ')}`);
    });
    if (value.title) lines.push(`TI  - ${value.title}`);
    if (value.journal) lines.push(`JO  - ${value.journal}`);
    if (value.year) lines.push(`PY  - ${value.year}`);
    if (value.volume) lines.push(`VL  - ${value.volume}`);
    if (value.issue) lines.push(`IS  - ${value.issue}`);
    if (value.pages) {
      const [start, end] = value.pages.split(/[-–—]/);
      if (start) lines.push(`SP  - ${start}`);
      if (end) lines.push(`EP  - ${end}`);
    }
    if (value.doi) lines.push(`DO  - ${value.doi}`);
    if (value.pmid) lines.push(`AN  - PMID:${value.pmid}`);
    if (value.url) lines.push(`UR  - ${value.url}`);
    lines.push('ER  -');
    return lines.join('\n');
  }

  function toCslJson(record) {
    const normalized = normalizeRecord(record);
    const value = valueMap(normalized);
    const issuedParts = [value.year && Number(value.year), value.monthNumber && Number(value.monthNumber), normalized.day && Number(normalized.day)].filter(Boolean);
    return {
      id: normalized.id,
      type: 'article-journal',
      title: value.title,
      author: (normalized.authors || []).map(parseName).map((author) => ({ family: author.family, given: author.given })).filter((author) => author.family || author.given),
      'container-title': value.journal || undefined,
      'container-title-short': value.journalAbbr || undefined,
      issued: issuedParts.length ? { 'date-parts': [issuedParts] } : undefined,
      volume: value.volume || undefined,
      issue: value.issue || undefined,
      page: value.pages || undefined,
      DOI: value.doi || undefined,
      PMID: value.pmid || undefined,
      URL: value.url || undefined,
      publisher: value.publisher || undefined
    };
  }

  function formatCslJson(record) {
    return JSON.stringify(toCslJson(record), null, 2);
  }

  function parseImportedCustomFormat(content, filename) {
    const text = String(content == null ? '' : content).replace(/^\uFEFF/, '').trim();
    if (!text) throw new Error('导入文件为空');

    const name = String(filename || '');
    const shouldParseJson = /\.json$/i.test(name) || /^[\[{]/.test(text);
    if (!shouldParseJson) return text;

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      if (/\.json$/i.test(name)) throw new Error('导入的 JSON 格式无效');
      return text;
    }

    if (typeof parsed === 'string') {
      if (!parsed.trim()) throw new Error('导入文件中的格式为空');
      return parsed.trim();
    }

    const candidates = [parsed, parsed && parsed.settings].filter(Boolean);
    const keys = ['customFormat', 'template', 'citationTemplate', 'citation', 'value', 'format'];
    for (const candidate of candidates) {
      if (typeof candidate !== 'object' || Array.isArray(candidate)) continue;
      for (const key of keys) {
        if (typeof candidate[key] === 'string' && candidate[key].trim()) return candidate[key].trim();
      }
    }
    throw new Error('JSON 中未找到 customFormat 或 template 字段');
  }

  function resolveCustom(record, template, options) {
    const values = valueMap(record);
    if (options && options.includeAccessDate === false) values.accessDate = '';
    return tidyCitation(String(template || DEFAULT_CUSTOM_FORMAT).replace(/{{\s*([a-zA-Z][\w]*)\s*}}/g, (_, token) => values[token] == null ? '' : values[token]));
  }

  function formatCitation(record, formatId, customFormat, options) {
    const normalized = normalizeRecord(record);
    switch (formatId) {
      case 'vancouver': return formatVancouver(normalized);
      case 'nature': return formatNature(normalized);
      case 'nlm': return formatNlm(normalized);
      case 'chicago': return formatChicago(normalized);
      case 'ieee': return formatIeee(normalized);
      case 'bibtex': return formatBibtex(normalized);
      case 'ris': return formatRis(normalized);
      case 'csljson': return formatCslJson(normalized);
      case 'custom': return resolveCustom(normalized, customFormat, options);
      case 'apa7':
      default: return formatApa(normalized);
    }
  }

  function extensionForFormat(formatId) {
    if (formatId === 'bibtex') return 'bib';
    if (formatId === 'ris') return 'ris';
    if (formatId === 'csljson') return 'json';
    return 'txt';
  }

  function slug(value) {
    return clean(value).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'quickcite-reference';
  }

  function filenameForRecord(record, formatId) {
    return `${slug(record.title || 'quickcite-reference')}.${extensionForFormat(formatId)}`;
  }

  const API = {
    DEFAULT_SETTINGS,
    DEFAULT_CUSTOM_FORMAT,
    FORMAT_DEFINITIONS,
    TOKEN_DEFINITIONS,
    clean,
    parseName,
    parseAuthorInput,
    displayName,
    parseDate,
    normalizeMonth,
    monthShort,
    normalizeDoi,
    normalizeRecord,
    extractFromDocument,
    sourceInfo,
    completeness,
    valueMap,
    formatCitation,
    toCslJson,
    parseImportedCustomFormat,
    extensionForFormat,
    filenameForRecord
  };

  root.QuickCite = API;
})(typeof globalThis !== 'undefined' ? globalThis : window);
