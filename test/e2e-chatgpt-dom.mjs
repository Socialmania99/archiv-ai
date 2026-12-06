// ChatGPT images: (a) API gives the file id but only the page's own signed address works; (b) no API at all, page images only.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-cgd-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const BIG = Buffer.concat([PNG, Buffer.alloc(300)]);
const run = async (id, withApi) => {
  const page = `<!doctype html><title>Pic - ChatGPT</title><main>
   <article data-testid="conversation-turn-1"><div data-message-author-role="user"><div class="whitespace-pre-wrap">Make a cat</div></div></article>
   <article data-testid="conversation-turn-2"><div data-message-author-role="assistant"><div class="markdown"><p>Here is a cat.</p></div><img alt="Generated image" width="512" height="512" src="/backend-api/estuary/content?id=file_cat1&ts=1&p=fs&sig=ok"></div></article></main>`;
  await ctx.route('https://chatgpt.com/c/' + id, (r) => r.fulfill({ contentType: 'text/html', body: page }));
  if (withApi) {
    await ctx.route('https://chatgpt.com/api/auth/session', (r) => r.fulfill({ json: { accessToken: 'tok' } }));
    const node = (i, parent, role, content) => ({ id: i, parent, children: [], message: { id: i, author: { role }, content, metadata: {}, recipient: 'all' } });
    const mapping = { root: { id: 'root', parent: null, children: ['u'], message: null }, u: node('u', 'root', 'user', { content_type: 'text', parts: ['Make a cat'] }), t: node('t', 'u', 'tool', { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'sediment://file_cat1' }] }), a: node('a', 't', 'assistant', { content_type: 'text', parts: ['Here is a cat.'] }) };
    await ctx.route('https://chatgpt.com/backend-api/conversation/' + id, (r) => r.fulfill({ json: { title: 'Pic', current_node: 'a', mapping } }));
  }
  // only the exact signed address works, and it answers with no image type
  await ctx.route('https://chatgpt.com/backend-api/estuary/content*', (r) => /sig=ok/.test(r.request().url()) ? r.fulfill({ contentType: 'application/octet-stream', body: BIG }) : r.fulfill({ status: 403, body: 'no' }));
  const p = await ctx.newPage(); await p.goto('https://chatgpt.com/c/' + id); await p.bringToFront(); await p.waitForTimeout(1200);
  await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', autoload: true }); });
  const pay = await sw.evaluate(async () => Object.values(await chrome.storage.local.get(null)).filter((v) => v && v.messages).sort((a, b) => a.exportedAt.localeCompare(b.exportedAt)).pop());
  console.log(withApi ? 'api' : 'dom', pay.source, pay.messages.map((m) => m.role + ': ' + m.markdown.replace(/\n+/g, ' / ').slice(0, 80)), 'media', pay.mediaFound, pay.mediaSaved, JSON.stringify(pay.mediaFails));
  assert.equal(pay.mediaFound, 1); assert.equal(pay.mediaSaved, 1, 'the picture is inside the export (' + (withApi ? 'api' : 'dom') + ')');
  assert.match(Object.values(pay.media)[0], /^data:image\/png;base64,/);
  await p.close();
};
await run('11111111-2222-3333-4444-555555555551', true);
await run('11111111-2222-3333-4444-555555555552', false);
console.log('CHATGPT DOM E2E PASSED'); await ctx.close();
