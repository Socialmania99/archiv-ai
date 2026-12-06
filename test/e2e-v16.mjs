// While exporting: one "Working on it, almost there..." card covers the page; gone when done; nothing left behind.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-16-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let turns = ''; for (let i = 1; i <= 30; i++) turns += `<user-query><div class="query-text">Question ${i} ${'lorem '.repeat(20)}</div></user-query><model-response><message-content><div class="markdown"><p>Answer ${i} ${'ipsum '.repeat(40)}</p></div></message-content></model-response>`;
await ctx.route('https://gemini.google.com/app/busy', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>t</title><body style="margin:0">${turns}</body>` }));
const p = await ctx.newPage(); await p.goto('https://gemini.google.com/app/busy'); await p.waitForTimeout(1500);
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
const job = sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', autoload: true }); });
let seen = null;
for (let i = 0; i < 60 && !seen; i++) { await p.waitForTimeout(100); seen = await p.evaluate(() => { const h = document.querySelector('[data-archiv-busy]'); if (!h) return null; const r = h.getBoundingClientRect(); return { w: r.width, h: r.height, z: getComputedStyle(h).zIndex }; }); }
assert.ok(seen, 'processing card shown while exporting');
assert.ok(seen.w >= 1100 && seen.h >= 700, 'covers the viewport ' + JSON.stringify(seen));
const mid = await p.screenshot({ path: '/tmp/busy.png' });
for (let k = 0; k < 8; k++) { await p.waitForTimeout(260); await p.screenshot({ path: `/tmp/busy_${k}.png`, clip: { x: 500, y: 300, width: 200, height: 190 } }); }
const res = await job; assert.ok(res && res.ok !== false, JSON.stringify(res));
await p.waitForTimeout(300);
assert.equal(await p.evaluate(() => document.querySelectorAll('[data-archiv-busy]').length), 0, 'card removed after export');
console.log('V16 E2E PASSED'); await ctx.close();
