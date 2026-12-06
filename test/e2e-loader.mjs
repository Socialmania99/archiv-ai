// Loader must move even with "reduce motion" on, and while the page main thread is busy.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
for (const reduced of [false, true]) {
  const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-ld-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, reducedMotion: reduced ? 'reduce' : 'no-preference', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  let turns = ''; for (let i = 1; i <= 40; i++) turns += `<user-query><div class="query-text">Question ${i} ${'lorem '.repeat(20)}</div></user-query><model-response><message-content><div class="markdown"><p>Answer ${i} ${'ipsum '.repeat(60)}</p></div></message-content></model-response>`;
  await ctx.route('https://gemini.google.com/app/ld', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>t</title><body style="margin:0">${turns}</body>` }));
  const p = await ctx.newPage(); await p.goto('https://gemini.google.com/app/ld'); await p.waitForTimeout(1500);
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const job = sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', autoload: true }); });
  for (let i = 0; i < 60 && !(await p.evaluate(() => !!document.querySelector('[data-archiv-busy]'))); i++) await p.waitForTimeout(100);
  await p.waitForTimeout(500);
  const clip = { x: 500, y: 300, width: 200, height: 130 };
  const shots = []; for (let k = 0; k < 4; k++) { shots.push((await p.screenshot({ clip })).toString('base64')); await p.waitForTimeout(230); }
  const distinct = new Set(shots).size;
  console.log('reduced=' + reduced, 'distinct frames', distinct);
  assert.ok(distinct >= 3, 'loader animates (reduced=' + reduced + ')');
  await job; await ctx.close();
}
console.log('LOADER E2E PASSED');
