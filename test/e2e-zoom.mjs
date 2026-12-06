import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-zoom-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1300, height: 850 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const base = 'chrome-extension://' + sw.url().split('/')[2] + '/';
const zoom = (p) => p.evaluate(() => getComputedStyle(document.documentElement).zoom);
const a = await ctx.newPage(); await a.goto(base + 'popup.html');
for (const pg of ['popup.html', 'dashboard.html']) {
  const p = pg === 'popup.html' ? a : await ctx.newPage(); if (pg !== 'popup.html') await p.goto(base + pg);
  await p.waitForSelector('[data-zoom-ctl]');
  assert.deepEqual(await p.locator('[data-zoom-ctl] button').allInnerTexts(), ['A−', 'A+'], pg + ' has A- A+');
}
assert.equal(await zoom(a), '1');
await a.click('[data-zoom-ctl] [data-z="1"]'); await a.click('[data-zoom-ctl] [data-z="1"]');
assert.equal(await zoom(a), '1.2'); assert.equal(await a.locator('.zv').textContent(), '120%');
// shared across pages and reloads
const d = ctx.pages().find((x) => x.url().includes('dashboard.html')); await d.reload(); await d.waitForSelector('[data-zoom-ctl]');
assert.equal(await zoom(d), '1.2', 'dashboard follows');
await a.click('[data-zoom-ctl] [data-z="-1"]'); await a.click('[data-zoom-ctl] [data-z="-1"]'); await a.click('[data-zoom-ctl] [data-z="-1"]'); await a.click('[data-zoom-ctl] [data-z="-1"]');
assert.equal(await zoom(a), '0.85'); assert.ok(await a.locator('[data-zoom-ctl] [data-z="-1"]').isDisabled(), 'stops at smallest');
await a.waitForTimeout(300); assert.equal(await zoom(d), '0.85', 'live sync to other open page');
// export page too
const e = await ctx.newPage(); await e.goto(base + 'export.html'); await e.waitForSelector('[data-zoom-ctl]'); assert.equal(await zoom(e), '0.85');
console.log('ZOOM E2E PASSED'); await ctx.close();
