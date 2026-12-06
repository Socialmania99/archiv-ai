import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import { toExportPage } from './helper.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-pop-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1400, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await ctx.route('https://claude.ai/chat/9', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>Build a script - Claude</title><div data-testid="user-message"><p>Write a script</p></div><div class="font-claude-response"><p>Done, see the artifact.</p></div><div data-testid="artifact-title">hello.py</div><div data-testid="artifact-content"><pre><code>def hello():\n    print("hi from the artifact")</code></pre></div>' }));
const p = await ctx.newPage(); await p.goto('https://claude.ai/chat/9'); await p.bringToFront(); await p.waitForTimeout(500);
await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', autoload: false }); });
const ep = await toExportPage(ctx);
await ep.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.__clip = t; }; });
assert.equal(await ep.locator('#allZip').count(), 0, 'All formats button removed');
assert.equal((await ep.locator('#openTab').innerText()).trim(), 'Preview');
// preview popup
assert.equal(await ep.locator('#reader.pv-open').count(), 0);
await ep.click('#openTab');
await ep.waitForSelector('#reader.pv-open');
const box = await ep.locator('#reader').boundingBox(); assert.ok(box.width > 1100 && box.height > 700, 'popup is big: ' + JSON.stringify(box));
for (const sel of ['#navSearch', '#thBtn', '#fsPlus', '#optBtn', '#navList', '#preview .msg', '#navAll', '#goTop']) assert.ok(await ep.locator(sel).first().isVisible(), sel + ' visible in popup');
await ep.keyboard.press('Escape'); await ep.waitForSelector('#reader:not(.pv-open)');
assert.ok(await ep.locator('#preview .msg').first().isVisible(), 'reader back in page');
// copy dropdown
await ep.click('#copy'); assert.deepEqual(await ep.locator('#cpMenu button').allInnerTexts(), ['Copy as MD', 'Copy as JSON']);
await ep.click('#cpMenu [data-c=json]');
assert.match(await ep.evaluate(() => window.__clip), /^\s*[{[]/, 'json on clipboard');
await ep.click('#copy'); await ep.click('#cpMenu [data-c=md]');
assert.match(await ep.evaluate(() => window.__clip), /^# /, 'markdown on clipboard');
// one-click code copy
assert.ok(await ep.locator('#preview pre .cpcode').count() >= 1, 'copy icon on code');
await ep.locator('#preview pre').first().hover(); await ep.locator('#preview pre .cpcode').first().click();
const code = await ep.evaluate(() => window.__clip);
assert.equal(code, await ep.locator('#preview pre code').first().innerText(), 'code copied exactly (no icon text)');
console.log('POPUP E2E PASSED'); await ctx.close();
