import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_STYLE, toHtmlDoc, toMarkdownDoc, toTextDoc, migrateSettings, printCss } from '../lib/render.js';
const conv = { site: 'chatgpt', siteName: 'ChatGPT', title: 'Create Black Clover Video', url: 'https://chatgpt.com/c/1', exportedAt: '2026-12-05T09:00:00Z', messages: [{ i: 0, role: 'user', markdown: 'hi &#x20; there' }, { i: 1, role: 'assistant', markdown: 'Hello **you**' }] };
for (const [n, out] of [['html', toHtmlDoc(conv, conv.messages, { ...DEFAULT_STYLE, pdf: true })], ['md', toMarkdownDoc(conv, conv.messages, DEFAULT_STYLE)], ['txt', toTextDoc(conv, conv.messages, DEFAULT_STYLE)]]) {
  assert.ok(!/Exported from/.test(out), n + ': no "Exported from" line');
  assert.ok(out.includes('Create Black Clover Video'), n + ': title kept');
}
assert.ok(toHtmlDoc(conv, conv.messages, DEFAULT_STYLE).includes('&amp;#x20;'), 'odd text stays literal');
const css = printCss(conv, DEFAULT_STYLE);
assert.ok(!/Archiv AI|@top-/.test(css), 'no header band'); assert.match(css, /@bottom-right \{ content: counter\(page\) " \/ " counter\(pages\)/);
assert.deepEqual({ ...migrateSettings({ header: true, brandPdf: true, cover: true }) }, { header: false, brandPdf: false, cover: false, toc: false, pageNumPos: 'right', minimalV: 1 });
assert.equal(migrateSettings({ minimalV: 1, header: true }).header, true, 'later choices are kept');
const html = readFileSync(new URL('../export.html', import.meta.url), 'utf8');
assert.ok(html.includes('id="openTab"') && !html.includes('allZip') && html.includes('id="cpMenu"'));
console.log('MINIMAL PASSED');
