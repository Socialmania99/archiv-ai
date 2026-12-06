// Right-click menu jobs: preview, export (md/json/docx/pdf), copy, notion hand-off. The menu click itself is
// native browser UI, so the test sends the same {type:'export', action} message the click handler sends.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-11-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const errs = []; sw.on?.('console', () => {});
const html = `<!doctype html><title>Menu test - Claude</title><body><main><div data-testid="user-message">Hello there</div><div class="font-claude-response"><p>Hi! Here is <b>bold</b> text.</p></div></main></body>`;
await ctx.route('https://claude.ai/chat/c1', (r) => r.fulfill({ contentType: 'text/html', body: html }));
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://claude.ai' });
const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(String(e)));
await p.goto('https://claude.ai/chat/c1'); await p.bringToFront(); await p.waitForTimeout(1200);
const send = (action) => sw.evaluate(async (a) => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', action: a, autoload: false }); }, action);
const pend = () => sw.evaluate(async () => Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k.startsWith('pending:')).length);

// copy as MD / JSON
let r = await send('copy-md'); assert.equal(r.ok, true, JSON.stringify(r));
let clip = await p.evaluate(() => navigator.clipboard.readText()); assert.match(clip, /Hello there/); assert.match(clip, /\*\*bold\*\*/); assert.match(clip, /Menu test/);
r = await send('copy-json'); assert.equal(r.ok, true);
clip = await p.evaluate(() => navigator.clipboard.readText()); assert.equal(JSON.parse(clip).messages.length, 2);
assert.equal(await pend(), 0, 'copy leaves no inbox entry');
console.log('copy ok');

// export as md / json / docx: export page opens and downloads on its own
for (const [act, ext] of [['md', /\.md$/], ['json', /\.json$/], ['docx', /\.docx$/]]) {
  const dl = ctx.pages().length; const down = ctx.waitForEvent('page');
  const [np] = await Promise.all([down, send(act)]);
  const d = await np.waitForEvent('download', { timeout: 8000 });
  assert.match(d.suggestedFilename(), ext, act);
  await np.waitForSelector('.amodal .ok .party, .amodal .abox.ok', { timeout: 5000 });   // Export Success dialog
  assert.match(np.url(), new RegExp('do=' + act));
  await np.close(); await p.bringToFront(); await p.waitForTimeout(300);
}
console.log('downloads ok');
const saved = await sw.evaluate(async () => (await chrome.storage.sync.get('settings')).settings?.format);
assert.notEqual(saved, 'docx', 'one-off format is not saved as default');

// preview: opens export page, no download, not shown in Inbox
const [pv] = await Promise.all([ctx.waitForEvent('page'), send('preview')]);
await pv.waitForSelector('#preview .msg, #preview *', { timeout: 5000 }); assert.match(pv.url(), /do=preview/);
assert.match(await pv.locator('#title').textContent(), /Menu test/);
const dash = await ctx.newPage(); await dash.goto(pv.url().split('/export.html')[0] + '/dashboard.html#inbox'); await dash.waitForTimeout(700);
assert.equal(await dash.locator('#inboxList .ib').count(), 0, 'menu jobs stay out of the Inbox');
await dash.close(); await pv.close(); await p.bringToFront(); await p.waitForTimeout(300);
// pdf: print dialog path runs (iframe created) without errors
const [pd] = await Promise.all([ctx.waitForEvent('page'), send('pdf')]);
await pd.waitForSelector('.abox.pdf', { timeout: 5000 });                 // PDF options dialog
assert.equal(await pd.locator('#pTitle').inputValue(), 'Menu test');
await pd.locator('.abox.pdf button.go').click();
await pd.waitForTimeout(1500); assert.equal(await pd.locator('iframe').count(), 1);
assert.deepEqual(errs, []);
console.log('V11 E2E PASSED'); await ctx.close();
