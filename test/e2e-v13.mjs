// ChatGPT: API path (branches, hidden/tool nodes, images, thinking) + DOM fallback (image outside role element); nothing drawn on the site.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-13-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const ID = '11111111-2222-3333-4444-555555555555';
const node = (id, parent, role, content, extra = {}) => ({ id, parent, children: [], message: { id, author: { role }, content, metadata: extra.metadata || {}, recipient: extra.recipient || 'all' } });
const mapping = {
  root: { id: 'root', parent: null, children: ['s'], message: null },
  s: node('s', 'root', 'system', { content_type: 'text', parts: [''] }, { metadata: { is_visually_hidden_from_conversation: true } }),
  u1: node('u1', 's', 'user', { content_type: 'text', parts: ['First question'] }),
  oldA: node('oldA', 'u1', 'assistant', { content_type: 'text', parts: ['OLD BRANCH ANSWER'] }),
  th: node('th', 'u1', 'assistant', { content_type: 'thoughts', thoughts: [{ summary: 'Plan', content: 'thinking hard' }] }),
  tool: node('tool', 'th', 'assistant', { content_type: 'code', text: 'search()', language: 'unknown' }, { recipient: 'browser' }),
  a1: node('a1', 'tool', 'assistant', { content_type: 'text', parts: ['Answer one citeturn0search0 done'] }),
  u2: node('u2', 'a1', 'user', { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'file-service://file-abc' }, 'Look at this picture'] }),
  a2: node('a2', 'u2', 'assistant', { content_type: 'code', text: 'print(1)', language: 'python' }),
  a3: node('a3', 'a2', 'assistant', { content_type: 'text', parts: ['Last answer'] })
};
await ctx.route('https://chatgpt.com/c/' + ID, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Trip - ChatGPT</title><main>shell</main>' }));
await ctx.route('https://chatgpt.com/api/auth/session', (r) => r.fulfill({ json: { accessToken: 'tok' } }));
let authSeen = '';
await ctx.route('https://chatgpt.com/backend-api/conversation/' + ID, (r) => { authSeen = r.request().headers().authorization; r.fulfill({ json: { title: 'API Title', current_node: 'a3', mapping } }); });
await ctx.route('https://chatgpt.com/backend-api/files/file-abc/download', (r) => r.fulfill({ json: { download_url: 'https://chatgpt.com/img/file-abc.png' } }));
await ctx.route('https://chatgpt.com/img/*', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
const p = await ctx.newPage(); const before = [];
await p.goto('https://chatgpt.com/c/' + ID); await p.bringToFront(); await p.waitForTimeout(1000);
const send = (a) => sw.evaluate(async (a) => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', action: a, autoload: true }); }, a);
const pending = () => sw.evaluate(async () => Object.values(await chrome.storage.local.get(null)).filter((v) => v && v.messages).sort((a, b) => a.exportedAt.localeCompare(b.exportedAt)).pop());
let [pv] = await Promise.all([ctx.waitForEvent('page'), send('preview')]); await pv.waitForSelector('#preview .msg', { timeout: 15000 });
let pay = await pending();
assert.equal(authSeen, 'Bearer tok');
assert.deepEqual(pay.messages.map((m) => m.role), ['user', 'assistant', 'user', 'assistant', 'assistant'].slice(0, 5));
const md = pay.messages.map((m) => m.markdown).join('\n---\n');
assert.ok(!md.includes('OLD BRANCH'), 'only the current branch'); assert.ok(!md.includes('search()'), 'tool call hidden');
assert.match(pay.messages[1].markdown, /^:::thinking\n\*\*Plan\*\*/); assert.ok(!/[-]/.test(md), 'citation marks stripped');
assert.match(pay.messages[2].markdown, /!\[image\]\(https:\/\/chatgpt\.com\/img\/file-abc\.png\)\n\nLook at this picture/);
assert.match(pay.messages[3].markdown, /```python\nprint\(1\)/);
assert.equal(pay.title, 'API Title'); assert.equal(pay.mediaSaved, 1);
console.log('api ok');
await pv.close();

// DOM fallback: API 500, article turns, user image beside the role element
await ctx.unroute('https://chatgpt.com/backend-api/conversation/' + ID);
await ctx.route('https://chatgpt.com/backend-api/conversation/' + ID, (r) => r.fulfill({ status: 500, body: '' }));
await ctx.unroute('https://chatgpt.com/c/' + ID);
await ctx.route('https://chatgpt.com/c/' + ID, (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>x</title><div id=sc style="height:600px;overflow:auto"><main>
<article data-testid="conversation-turn-1"><div class="img"><button><img width="200" height="120" src="/img/u.png" alt="upload"></button></div><div data-message-author-role="user"><div class="whitespace-pre-wrap">Hello DOM</div></div></article>
<article data-testid="conversation-turn-2"><div data-message-author-role="assistant"><div class="markdown"><p>Hi back</p></div></div></article></main></div>` }));
await p.goto('https://chatgpt.com/c/' + ID); await p.bringToFront(); await p.waitForTimeout(800);
const kids = await p.evaluate(() => document.documentElement.children.length);
[pv] = await Promise.all([ctx.waitForEvent('page'), send('preview')]); await pv.waitForSelector('#preview .msg', { timeout: 15000 });
pay = await pending();
assert.equal(pay.messages.length, 2); assert.match(pay.messages[0].markdown, /!\[upload\].*\n\nHello DOM/); assert.equal(pay.messages[1].markdown.trim(), 'Hi back');
assert.equal(await p.evaluate(() => document.documentElement.children.length), kids, 'nothing added to the AI page');
console.log('V13 E2E PASSED'); await ctx.close();
