import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import { toExportPage } from './helper.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-fold-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1400, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await ctx.route('https://claude.ai/chat/9', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>Build a script - Claude</title><div data-testid="user-message"><p>Write a script</p></div><div class="font-claude-response"><p>Done, see the artifact.</p></div><div data-testid="artifact-title">hello.py</div><div data-testid="artifact-content"><pre><code>def hello():\n    print("hi from the artifact")</code></pre></div>' }));
const p = await ctx.newPage(); await p.goto('https://claude.ai/chat/9'); await p.bringToFront(); await p.waitForTimeout(500);
await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', autoload: false }); });
const ep = await toExportPage(ctx);
const base = ep.url().split('/').slice(0, 3).join('/') + '/';
// 1. folder typed on the export page is created and applied on save
await ep.fill('#folder', 'Black Clover'); await ep.click('#save'); await ep.waitForSelector('#stChip:has-text("Already saved"), .toast.show', { timeout: 8000 }).catch(() => {});
await ep.waitForTimeout(600);
const d = await ctx.newPage(); await d.goto(base + 'dashboard.html#folders');
await d.waitForSelector('#foldersAll .fcard');
assert.match(await d.locator('#foldersAll').innerText(), /1 chat[\s\S]*Black Clover/, 'folder with the saved chat');
// 2. New folder button creates an empty folder
await d.click('#newFolderBtn'); await d.fill('#newFolderName', 'Ideas'); await d.keyboard.press('Enter');
await d.waitForSelector('#foldersAll .fcard:has-text("Ideas")');
assert.match(await d.locator('#foldersAll .fcard:has-text("Ideas")').innerText(), /Empty/);
// persists after reload and shows in the library filter
await d.reload(); await d.waitForSelector('#foldersAll .fcard:has-text("Ideas")');
assert.ok((await d.locator('#folder option').allInnerTexts()).includes('Ideas'), 'library filter lists the empty folder');
// 3. move the chat into it with the folder dialog
await d.goto(base + 'dashboard.html#library'); await d.waitForSelector('[data-a="tag"]');
d.once('dialog', (x) => x.accept('')); // tags prompt
await d.locator('[data-a="tag"]').first().click();
await d.waitForSelector('dialog.fdlg[open]'); await d.selectOption('#fdSel', 'Ideas'); await d.click('dialog.fdlg button[value=ok]');
await d.waitForFunction(() => /📁 Ideas/.test(document.body.innerText));
await d.goto(base + 'dashboard.html#folders'); await d.waitForSelector('#foldersAll .fcard');
assert.match(await d.locator('#foldersAll .fcard:has-text("Ideas")').innerText(), /1 chat/, 'chat moved');
assert.equal(await d.locator('#foldersAll .fcard:has-text("Ideas") .fdel').count(), 0, 'no delete on non-empty');
assert.equal(await d.locator('#foldersAll .fcard:has-text("Black Clover") .fdel').count(), 1, 'delete on empty');
// 2b. folder picker menu + confirm when the typed name already holds chats
await ep.bringToFront(); await ep.click('#folderBtn');
assert.match(await ep.locator('#folderMenu').innerText(), /Black Clover[\s\S]*1 chat[\s\S]*New folder/, 'menu lists folder with count');
await ep.click('#folderMenu button[data-f="Black Clover"]'); assert.equal(await ep.inputValue('#folder'), 'Black Clover');
await ep.fill('#folder', 'black clover'); let msg = '';
ep.once('dialog', (dl) => { msg = dl.message(); dl.dismiss(); }); await ep.click('#save'); await ep.waitForTimeout(400);
assert.match(msg, /already exists with 1 saved chat/, 'confirm shown');
// 2c. Enter creates the folder
await ep.fill('#folder', 'Fresh Idea'); await ep.press('#folder', 'Enter'); await ep.waitForTimeout(500);
await ep.click('#folderBtn'); assert.match(await ep.locator('#folderMenu').innerText(), /Fresh Idea/, 'Enter created folder');
await ep.keyboard.press('Escape');
console.log('FOLDERS E2E PASSED'); await ctx.close();
