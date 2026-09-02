import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('./citation-core.js', import.meta.url), 'utf8');
const context = { console, URL, Date, Set, Map };
vm.runInNewContext(source, context, { filename: 'citation-core.js' });
const QuickCite = context.QuickCite;
assert.ok(QuickCite, 'QuickCite API should be exposed');

const metaNodes = [
  ['citation_title', 'A practical test of biomedical metadata'],
  ['citation_authors', 'Zhang W;Smith J;'],
  ['citation_journal_title', 'Journal of Test Medicine'],
  ['citation_journal_abbreviation', 'J Test Med'],
  ['citation_publication_date', '2025-04-09'],
  ['citation_volume', '12'],
  ['citation_issue', '3'],
  ['citation_firstpage', '101'],
  ['citation_lastpage', '109'],
  ['citation_doi', '10.1234/test.2025.001'],
  ['citation_pmid', '12345678']
].map(([name, content]) => ({ getAttribute(key) { return key === 'name' ? name : key === 'content' ? content : ''; } }));

const documentStub = {
  title: 'Fallback title',
  querySelectorAll(selector) {
    if (selector === 'meta') return metaNodes;
    if (selector === 'script[type="application/ld+json"]') return [];
    return [];
  },
  querySelector(selector) {
    if (selector === 'link[rel="canonical"]') return { href: 'https://pubmed.ncbi.nlm.nih.gov/12345678/' };
    return null;
  }
};

const record = QuickCite.extractFromDocument(documentStub);
assert.equal(record.title, 'A practical test of biomedical metadata');
assert.equal(record.authors.length, 2);
assert.equal(record.doi, '10.1234/test.2025.001');
assert.equal(record.pmid, '12345678');
assert.equal(record.journalAbbr, 'J Test Med');
assert.equal(record.pages, '101-109');
assert.equal(record.sourceLabel, 'PubMed');
assert.ok(record.completeness >= 80);

const apa = QuickCite.formatCitation(record, 'apa7');
const vancouver = QuickCite.formatCitation(record, 'vancouver');
const bibtex = QuickCite.formatCitation(record, 'bibtex');
const ris = QuickCite.formatCitation(record, 'ris');
const csl = JSON.parse(QuickCite.formatCitation(record, 'csljson'));
const custom = QuickCite.formatCitation(record, 'custom', '{{authorsVancouver}} | {{year}} | {{doi}}');
const customWithJournalAbbr = QuickCite.formatCitation(record, 'custom', '{{journal}} | {{journalAbbr}}');
const customWithoutAccessDate = QuickCite.formatCitation(record, 'custom', '{{title}} | {{accessDate}}', { includeAccessDate: false });
const datedRecord = QuickCite.normalizeRecord({ title: 'Monthly test', date: '2018 Nov', journal: 'Cellular and Molecular Immunology', volume: '15', issue: '11', pages: '953-962' });
const monthCustom = QuickCite.formatCitation(datedRecord, 'custom', '{{journal}}. {{year}} {{month}};{{volume}}({{issue}}):{{pages}}');

assert.match(apa, /10\.1234\/test\.2025\.001/);
assert.match(vancouver, /Journal of Test Medicine/);
assert.match(bibtex, /^@article\{/);
assert.match(ris, /TY  - JOUR/);
assert.equal(csl.DOI, '10.1234/test.2025.001');
assert.equal(csl['container-title-short'], 'J Test Med');
assert.match(custom, /Zhang W/);
assert.equal(customWithJournalAbbr, 'Journal of Test Medicine | J Test Med');
assert.equal(customWithoutAccessDate, 'A practical test of biomedical metadata |');
assert.equal(datedRecord.month, '11');
assert.equal(QuickCite.valueMap(datedRecord).month, 'Nov');
assert.equal(monthCustom, 'Cellular and Molecular Immunology. 2018 Nov;15(11):953-962');
assert.equal(QuickCite.valueMap({ journalAbbreviation: 'J Test Med' }).journalAbbr, 'J Test Med');
assert.equal(QuickCite.parseImportedCustomFormat('\ufeff{{title}} — {{journalAbbr}}', 'format.txt'), '{{title}} — {{journalAbbr}}');
assert.equal(QuickCite.parseImportedCustomFormat('{"customFormat":"{{authors}} | {{journalAbbr}}"}', 'format.json'), '{{authors}} | {{journalAbbr}}');
assert.equal(QuickCite.extensionForFormat('bibtex'), 'bib');
assert.equal(QuickCite.extensionForFormat('ris'), 'ris');
assert.equal(QuickCite.extensionForFormat('csljson'), 'json');

console.log('QuickCite core tests passed');
