// ChatGPT media: uploaded image, generated image delivered as a tool message, image whose signed link is cross-site (no CORS).
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-cgm-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const BIG = Buffer.concat([PNG, Buffer.alloc(300)]);
const ID = '11111111-2222-3333-4444-555555555555';
const node = (id, parent, role, content, extra = {}) => ({ id, parent, children: [], message: { id, author: { role, name: extra.name }, content, metadata: extra.metadata || {}, recipient: extra.recipient || 'all' } });
const mapping = {
  root: { id: 'root', parent: null, children: ['u1'], message: null },
  u1: node('u1', 'root', 'user', { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'file-service://file-up1' }, 'Describe my sketch'] }),
  a1: node('a1', 'u1', 'assistant', { content_type: 'text', parts: ['It is a sketch.'] }),
  u2: node('u2', 'a1', 'user', { content_type: 'text', parts: ['Draw a red fox'] }),
  t1: node('t1', 'u2', 'tool', { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'sediment://file_gen1', metadata: { dalle: { prompt: 'fox' } } }] }, { name: 'dalle.text2im' }),
  a2: node('a2', 't1', 'assistant', { content_type: 'text', parts: ['Here is your fox.'] }),
  u3: node('u3', 'a2', 'user', { content_type: 'text', parts: ['Another one'] }),
  t2: node('t2', 'u3', 'tool', { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'file-service://file-gen2' }] }, { name: 'bio' }),
  a3: node('a3', 't2', 'assistant', { content_type: 'text', parts: ['Second fox.'] }),
  u4: node('u4', 'a3', 'user', { content_type: 'text', parts: ['Compare tools'] }, { metadata: { attachments: [{ name: 'Episode.mkv', size: 282570000, mime_type: 'video/x-matroska' }, { name: 'pic.png', size: 100, mime_type: 'image/png' }] } }),
  a4: node('a4', 'u4', 'assistant', { content_type: 'text', parts: ['Pick \ue200entity\ue202["software","Luma AI","video tool"]\ue201 first.\n\n\ue200image_group\ue202{"query":["asta"]}\ue201\n\nDone \ue200cite\ue202turn0search0\ue201'] }, { metadata: { model_slug: 'gpt-test-thinking', content_references: [{ matched_text: '\ue200image_group\ue202{"query":["asta"]}\ue201', type: 'image_group', images: [{ url: 'https://wall.alphacoders.com/a.jpg', content_url: 'https://wall.alphacoders.com/a.jpg', title: 'Asta', attribution: 'wall.alphacoders.com' }, { url: 'https://blackclover.fandom.com/b.jpg', thumbnail_url: 'https://blackclover.fandom.com/bt.jpg', title: 'Fields' }] }] } })
};
const GT = '**Proposed video**\n\n<grid columns={2} gap={2}>\n<grid-item>\n<AsyncImage query="Black Clover Asta sword" aspectRatio="16:9"/>\n**Asta — Character**\n</grid-item>\n<grid-item>\n<AsyncImage query="Black Clover Yuno wind" aspectRatio="16:9"/>\n**Yuno — Magic**\n</grid-item>\n<grid-item>\n<AsyncImage query="nothing resolved" aspectRatio="16:9"/>\n**World design**\n</grid-item>\n</grid>';
Object.assign(mapping, {
  u5: node('u5', 'a4', 'user', { content_type: 'text', parts: ['Show the plan'] }),
  a5: node('a5', 'u5', 'assistant', { content_type: 'text', parts: [GT] }, { metadata: { opGenui: { componentResults: {
    c1: { status: 'resolved', componentName: 'AsyncImage', state: { query: 'Black Clover Yuno wind', images: [{ content_url: 'https://wall.alphacoders.com/yuno.jpg', title: 'Yuno' }] } },
    c2: { status: 'resolved', componentName: 'AsyncImage', state: { query: 'Black Clover Asta sword', images: [{ content_url: 'https://wall.alphacoders.com/asta2.jpg', title: 'Asta' }] } } } } } })
});
const W1 = '\ue200widget\ue202calc\ue201', W2 = '\ue200widget\ue202stats\ue201', W3 = '\ue200genui\ue202' + JSON.stringify({ charts_widget_v2: { content: { chartType: 'bar', meta: { title: 'Cast split' }, data: [{ name: 'Main', n: 3 }, { name: 'Supporting', n: 154 }] } } }) + '\ue201';
const CALC = '<div><h3>AI video generation calculator</h3><p>Estimate the workload.</p><label for="d">Episode duration (minutes)</label><input id="d" type="number" value="23"><label>Average clip duration</label><input type="range" aria-label="Average clip duration" value="5"><button>Reset</button><script>alert(1)</script></div>';
const TILES = '<div><div class="g"><div><span>Total listed cast</span><b>157</b></div><div><span>Main characters</span><b>3</b></div><div><span>Supporting cast</span><b>154</b></div></div><table><thead><tr><th>ID</th><th>Character name</th></tr></thead><tbody><tr><td>004</td><td>Abari</td></tr><tr><td>005</td><td>Acier Silva</td></tr></tbody></table></div>';
Object.assign(mapping, {
  u6: node('u6', 'a5', 'user', { content_type: 'text', parts: ['Calculator please'] }),
  a6: node('a6', 'u6', 'assistant', { content_type: 'text', parts: ['Try it:\n\n' + W1 + '\n\nThen:\n\n' + W2 + '\n\nChart:\n\n' + W3 + '\n\nEnd.'] }, { metadata: { content_references: [
    { matched_text: W1, type: 'client_defined_widget', category: 'app_block', data: { language: 'html', title: 'AI video generation calculator', content: CALC } },
    { matched_text: W2, type: 'client_defined_widget', category: 'app_block', data: { language: 'html', title: 'Searchable character database', content: TILES } }] } })
});
mapping.a5.children = ['u6'];
Object.assign(mapping, {
  u7: node('u7', 'a6', 'user', { content_type: 'text', parts: ['Calculator please'] }),
  a7: node('a7', 'u7', 'assistant', { content_type: 'text', parts: ['## 8. Full episode\n\n\ue200genui\ue202{"x":1}\ue201'] }, { metadata: { model_dil_v1: { source: { code: 'x', fallbackMarkdown: '## 8\\. Full episode\n\n**AI video generation calculator**\n\nEpisode duration (minutes)\n\n[Input placeholder: 23] (Current value unavailable.)\n\n> **Slider**\n>\n> Current value unavailable.\n>\n> **Range:** 1 to 10\n>\n> **Step:** 1\n\n| Estimated clips | 276 |\n|-|-|\n| Total AI generations | 828 |' } } } })
});
Object.assign(mapping, {
  u8: node('u8', 'a7', 'user', { content_type: 'text', parts: ['Calc again'] }),
  a8: node('a8', 'u8', 'assistant', { content_type: 'text', parts: ['## 8. Full\n\n{@body const [m,setM]=DIL.useState("23")}\n{@body const [d,setD]=DIL.useState(5)}\n{@body const c=Math.ceil((Number(m)||0)*60/d)}\n<card gap={3}>\n<title>AI calc</title>\n<label>Minutes</label>\n<input inputType="number" value={m} onChange={setM}/>\n<slider min={3} max={15} step={1} value={d} onChange={setD}/>\n- <caption>Estimated clips</caption> <title size="2xl">{c}</title>\n</card>\n\nEnd.'] })
});
mapping.a7.children = ['u8'];
mapping.a6.children = ['u7'];
mapping.a4.children = ['u5'];
mapping.a4.message.create_time = 1796333418; mapping.a4.message.metadata.default_model_slug = 'x';
await ctx.route('https://chatgpt.com/c/' + ID, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Fox - ChatGPT</title><main>shell</main>' }));
await ctx.route('https://chatgpt.com/api/auth/session', (r) => r.fulfill({ json: { accessToken: 'tok' } }));
await ctx.route('https://chatgpt.com/backend-api/conversation/' + ID, (r) => r.fulfill({ json: { title: 'Fox', current_node: 'a8', mapping } }));
// same-origin bytes need the bearer token
await ctx.route('https://chatgpt.com/backend-api/estuary/content*', (r) => r.request().headers().authorization === 'Bearer tok' && !/file-gen2/.test(r.request().url()) ? r.fulfill({ contentType: 'image/png', body: BIG }) : r.fulfill({ status: 403, body: 'no' }));
// the other one only has a cross-site signed link that sends no CORS headers
await ctx.route('https://chatgpt.com/backend-api/files/file-gen2/download', (r) => r.fulfill({ json: { download_url: 'https://files.oaiusercontent.com/file-gen2.png' } }));
await ctx.route('https://wall.alphacoders.com/*', (r) => r.fulfill({ contentType: 'image/jpeg', body: BIG }));
await ctx.route('https://blackclover.fandom.com/*', (r) => r.fulfill({ contentType: 'image/jpeg', body: BIG }));
await ctx.route('https://files.oaiusercontent.com/*', (r) => r.fulfill({ contentType: 'application/octet-stream', body: BIG }));   // no image type: must be recognised by its bytes
const p = await ctx.newPage(); await p.goto('https://chatgpt.com/c/' + ID); await p.bringToFront(); await p.waitForTimeout(1000);
await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', autoload: true }); });
const pay = await sw.evaluate(async () => Object.values(await chrome.storage.local.get(null)).filter((v) => v && v.messages).sort((a, b) => a.exportedAt.localeCompare(b.exportedAt)).pop());
console.log(pay.messages.map((m) => m.role + ': ' + m.markdown.replace(/\n+/g, ' / ').slice(0, 90)), 'media', pay.mediaFound, pay.mediaSaved);
assert.deepEqual(pay.messages.map((m) => m.role), ['user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant']);
assert.match(pay.messages[0].markdown, /^!\[image\]\(.+file-up1\)\n\nDescribe my sketch$/);
assert.match(pay.messages[3].markdown, /^Here is your fox\.\n\n!\[Generated image\]\(.+file_gen1\)$/);
assert.match(pay.messages[5].markdown, /^Second fox\.\n\n!\[image\]\(.+\)$/);
assert.equal(pay.messages[6].markdown, ':::file Episode.mkv | 269.5 MB\n\nCompare tools', 'file card, image attachment not repeated');
const grid = pay.messages[9].markdown;
assert.ok(!/<\/?(grid|AsyncImage)/i.test(grid), 'no raw tags: ' + grid);
assert.match(grid, /:::gallery\n!\[Asta — Character\]\(https:\/\/wall\.alphacoders\.com\/asta2\.jpg\) \| wall\.alphacoders\.com\n!\[Yuno — Magic\]\(https:\/\/wall\.alphacoders\.com\/yuno\.jpg\)[^\n]*\n:::\n\n- World design/);
const wd = pay.messages[11].markdown;
assert.match(wd, /:::card AI video generation calculator\n[\s\S]*Episode duration \(minutes\): 23[\s\S]*Average clip duration: 5[\s\S]*\n:::/);
assert.ok(!/alert|Reset/.test(wd), 'scripts and buttons dropped');
assert.match(wd, /:::card Searchable character database\n[\s\S]*\| Total listed cast \| Main characters \| Supporting cast \|\n\| --- \| --- \| --- \|\n\| 157 \| 3 \| 154 \|[\s\S]*\| ID \| Character name \|\n\| --- \| --- \|\n\| 004 \| Abari \|/);
assert.match(wd, /:::card Cast split\n\*\*Cast split\*\*\n\n\| name \| n \|[\s\S]*\| Supporting \| 154 \|/);
const wid = pay.messages[13].markdown;
assert.ok(!/unavailable|genui|\ue200/.test(wid), 'widget text is plain: ' + wid);
assert.match(wid, /^## 8\. Full episode\n\n\*\*AI video generation calculator\*\*[\s\S]*\*23\*[\s\S]*\*\(Slider: range 1 to 10, step 1\)\*[\s\S]*\| Total AI generations \| 828 \|$/);
assert.equal(pay.messages[15].markdown, '## 8. Full\n\n**AI calc**\n\nMinutes: 23\n\nEstimated clips: 276\n\nEnd.', 'widget program becomes plain text with numbers');
const last = pay.messages[7];
assert.match(last.markdown, /^Pick Luma AI first\.\n\n:::gallery\n!\[Asta\]\(https:\/\/wall\.alphacoders\.com\/a\.jpg\) \| wall\.alphacoders\.com\n!\[Fields\]\(https:\/\/blackclover\.fandom\.com\/b\.jpg\) \| blackclover\.fandom\.com\n:::\n\nDone$/);
assert.equal(last.model, 'gpt-test-thinking'); assert.match(last.ts, /^2026-12-0[34]T/);
assert.equal(pay.mediaFound, 7); assert.equal(pay.mediaSaved, 7, 'all five images saved into the export');
assert.deepEqual(pay.mediaFails, []);
assert.ok(Object.values(pay.media).every((d) => /^data:image\/(png|jpeg);base64,/.test(d)), 'octet-stream bytes became a proper image type');
// the same message in every output
const R = await import(new URL('../lib/render.js', import.meta.url));
const { parseBlocks, blocksToText, applyThinking } = await import(new URL('../lib/markdown.js', import.meta.url));
const html = R.blocksHtml(parseBlocks(applyThinking(last.markdown, true, true)));
assert.match(html, /<div class="gallery"><figure><img src="https:\/\/wall\.alphacoders\.com\/a\.jpg" alt="Asta"><span class="srcpill">wall\.alphacoders\.com<\/span><figcaption>Asta<\/figcaption>/);
assert.match(R.blocksHtml(parseBlocks(pay.messages[6].markdown)), /<div class="filecard"><span class="fi">.*<b>Episode\.mkv<\/b><small>269\.5 MB<\/small>/);
assert.match(applyThinking(last.markdown), /!\[Asta\]\(https:\/\/wall\.alphacoders\.com\/a\.jpg\)\n\n\*wall\.alphacoders\.com\*/);
assert.match(blocksToText(parseBlocks(pay.messages[6].markdown)), /📎 Episode\.mkv \(269\.5 MB\)/);

// reader header shows tokens used / left, characters and words
const pid = await sw.evaluate(async () => Object.entries(await chrome.storage.local.get(null)).filter(([k, v]) => k.startsWith('pending:') && v && v.messages).sort((a, b) => a[1].exportedAt.localeCompare(b[1].exportedAt)).pop()[0].slice(8));
const ex = await ctx.newPage(); await ex.goto('chrome-extension://' + sw.url().split('/')[2] + '/export.html?id=' + pid);
await ex.waitForFunction(() => /tokens/.test(document.getElementById('meta').textContent), null, { timeout: 15000 });
const mt = await ex.evaluate(() => document.getElementById('meta').textContent); console.log(mt);
assert.match(mt, /~[\d.]+K? tokens · [\d,]+ characters · [\d,]+ words/);
// service-worker image fetch: refuses safely when the user has not allowed all sites; never throws
const ep = await ctx.newPage(); await ep.goto('chrome-extension://' + sw.url().split('/')[2] + '/popup.html');
const ask = (url) => ep.evaluate((u) => new Promise((res) => chrome.runtime.sendMessage({ type: 'fetch-image', url: u }, (r) => res(r === undefined ? 'ignored' : r))), url);
assert.equal(await ask('https://wall.alphacoders.com/a.jpg'), null, 'no data without the optional all-sites permission');
assert.equal(await ask('file:///etc/passwd'), 'ignored', 'non-http urls ignored');
console.log('sw fetch guard ok');
assert.match(R.blocksHtml(parseBlocks(wd)), /<div class="wcard"><div class="wtitle">AI video generation calculator<\/div>[\s\S]*<table>/);
assert.match(applyThinking(wd), /^Try it:\n\n\*\*AI video generation calculator\*\*/);
console.log('CHATGPT MEDIA E2E PASSED'); await ctx.close();
