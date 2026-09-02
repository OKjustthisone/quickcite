import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const optionsHtml = fs.readFileSync(path.join(root, 'options.html'), 'utf8');
const popupHtml = fs.readFileSync(path.join(root, 'popup.html'), 'utf8');
const optionsCss = fs.readFileSync(path.join(root, 'options.css'), 'utf8');
const popupCss = fs.readFileSync(path.join(root, 'popup.css'), 'utf8');
const required = ['manifest.json', 'background.js', 'citation-core.js', 'content.js', 'popup.html', 'popup.js', 'popup.css', 'options.html', 'options.js', 'options.css'];
for (const file of required) assert.ok(fs.existsSync(path.join(root, file)), `${file} is missing`);
for (const file of ['icons/quickcite-16.png', 'icons/quickcite-32.png', 'icons/quickcite-48.png', 'icons/quickcite-128.png']) {
  assert.ok(fs.existsSync(path.join(root, file)), `${file} is missing`);
}
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.background.service_worker, 'background.js');
assert.equal(manifest.action.default_popup, 'popup.html');
assert.equal(manifest.icons['128'], 'icons/quickcite-128.png');
assert.equal(manifest.action.default_icon['16'], 'icons/quickcite-16.png');
assert.equal(manifest.options_page, 'options.html');
assert.deepEqual(manifest.content_scripts[0].js, ['citation-core.js', 'content.js']);
assert.ok(!fs.existsSync(path.join(root, 'dist')), 'dist must not be the Chrome loading directory');
assert.match(optionsHtml, /id="importFormatButton"/);
assert.match(optionsHtml, /id="customFormatFile"/);
assert.ok(!optionsHtml.includes('class="card-index"'), 'settings card index badges should be removed');
assert.match(popupHtml, /data-field="journalAbbr"/);
assert.match(popupHtml, /data-field="month"/);
assert.ok(!popupHtml.includes('class="source-card"'), 'current page card should be removed');
assert.ok(popupHtml.indexOf('class="preview-card"') < popupHtml.indexOf('class="fields-card"'), 'preview should appear before editable fields');
assert.match(popupHtml, /<circle cx="12" cy="12" r="3"/);
assert.match(popupCss, /max-width: 560px/);
assert.ok(!optionsCss.includes('grid-row: span 2'), 'settings cards should not leave an empty grid row');

for (const file of ['background.js', 'citation-core.js', 'content.js', 'popup.js', 'options.js']) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  assert.ok(source.length > 100, `${file} should not be empty`);
}

console.log('QuickCite extension structure checks passed');
