// Response side shows the AI tool name plus the model and thinking level picked in the page.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import { toExportPage } from './helper.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-model-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1400, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
await ctx.route('https://claude.ai/chat/m1', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>Model test - Claude</title><header><button aria-haspopup="menu">Sonnet 4.5</button><button aria-haspopup="menu">Extended thinking</button></header><div data-testid="user-message"><p>Hi</p></div><div class="font-claude-response"><p>Hello there</p></div>' }));
const p = await ctx.newPage(); await p.goto('https://claude.ai/chat/m1'); await p.bringToFront(); await p.waitForTimeout(500);
await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', autoload: false }); });
const ep = await toExportPage(ctx); await ep.waitForSelector('#preview .msg');
const rows = await ep.locator('#preview .role').allInnerTexts();
console.log(rows);
assert.ok(rows.some((r) => /Claude/.test(r) && /Sonnet 4\.5/.test(r) && /Extended thinking/i.test(r)), 'assistant row has tool + model + effort');
assert.ok(!rows.some((r) => /^\s*You/.test(r) && /Sonnet/.test(r)), 'user row has no model');
console.log('MODEL E2E PASSED'); await ctx.close();
