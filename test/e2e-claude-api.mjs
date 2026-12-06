// claude.ai: whole chat from the API (current branch, in order) even when the page shows only part of it.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-capi-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
const CONV = '11111111-2222-3333-4444-555555555555', ORG = 'org-aaaa';
const U = (n, parent, text, extra = {}) => ({ uuid: 'm' + n, parent_message_uuid: parent, sender: 'human', index: n, created_at: '2026-01-01T00:00:0' + (n % 10) + 'Z', content: [{ type: 'text', text }], text, ...extra });
const A = (n, parent, text, extra = {}) => ({ uuid: 'm' + n, parent_message_uuid: parent, sender: 'assistant', index: n, created_at: '2026-01-01T00:00:0' + (n % 10) + 'Z', content: [{ type: 'text', text }], text, ...extra });
const msgs = [
  U(1, '0', 'First prompt'), A(2, 'm1', 'First reply'),
  U(3, 'm2', 'Old branch prompt'), A(4, 'm3', 'Old branch reply'),      // abandoned branch
  U(5, 'm2', 'Second prompt', { files_v2: [{ file_kind: 'image', file_name: 'shot.png', preview_url: '/api/' + ORG + '/files/f1/preview' }], attachments: [{ file_name: 'notes.txt' }] }),
  A(6, 'm5', 'x', { content: [{ type: 'thinking', thinking: 'plan it' }, { type: 'tool_use', name: 'bash', input: { command: 'ls -la' } }, { type: 'text', text: 'Second reply' }] }),
  U(7, 'm6', 'continue'), A(8, 'm7', 'Latest reply')
];
await ctx.addCookies([{ name: 'lastActiveOrg', value: ORG, url: 'https://claude.ai' }]);
await ctx.route('https://claude.ai/chat/' + CONV, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Chat</title><body><div data-testid="user-message"><p>Latest prompt only</p></div><div class="font-claude-response"><p>Latest reply</p></div></body>' }));
let hit = '';
await ctx.route('https://claude.ai/api/**', (r) => { const u = r.request().url(); hit = u; if (u.includes('/chat_conversations/' + CONV)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ name: 'API chat', current_leaf_message_uuid: 'm8', chat_messages: msgs }) }); return r.fulfill({ status: 404, body: '{}' }); });
const p = await ctx.newPage(); await p.goto('https://claude.ai/chat/' + CONV); await p.waitForTimeout(1500);
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', autoload: true }); });
const pay = await sw.evaluate(async () => Object.values(await chrome.storage.local.get(null)).filter((v) => v && v.messages).sort((a, b) => a.exportedAt.localeCompare(b.exportedAt)).pop());
console.log(pay.messages.map((m) => m.role + ': ' + m.markdown.replace(/\n+/g, ' / ').slice(0, 110)));
assert.equal(pay.title, 'API chat');
assert.deepEqual(pay.messages.map((m) => m.role), ['user', 'assistant', 'user', 'assistant', 'user', 'assistant']);
assert.equal(pay.messages[0].markdown, 'First prompt');
assert.match(pay.messages[2].markdown, /^!\[shot\.png\]\(https:\/\/claude\.ai\/api\/org-aaaa\/files\/f1\/preview\)\n\nSecond prompt\n\n📎 notes\.txt$/);
assert.match(pay.messages[3].markdown, /^:::thinking\nplan it\n:::\n\n> 🛠 bash: ls -la\n\nSecond reply$/);
assert.ok(!pay.messages.some((m) => /Old branch/.test(m.markdown)), 'abandoned branch left out');
assert.equal(pay.messages[5].markdown, 'Latest reply');
console.log('CLAUDE API E2E PASSED'); await ctx.close();
