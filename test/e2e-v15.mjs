// Float button + meter survive a slow render and a page that drops injected nodes; meter shows limit + content length + tool.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-15-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
const hosts = (p) => p.evaluate(() => [...document.documentElement.children].filter((e) => /2147483646|2147483645/.test(e.getAttribute('style') || '')).map((e) => ({ z: /2147483646/.test(e.getAttribute('style')) ? 'float' : 'meter', shown: getComputedStyle(e).display !== 'none' })));
for (const [host, url, html] of [
  ['gemini.google.com', '/app/z', '<user-query><div class="query-text">Hello there</div></user-query><model-response><message-content><div class="markdown"><p>General Kenobi, you are a bold one</p></div></message-content></model-response>'],
  ['claude.ai', '/chat/z', '<div data-testid="user-message"><p>Hello there</p></div><div class="font-claude-response"><p>General Kenobi, you are a bold one</p></div>']]) {
  await ctx.route(`https://${host}${url}`, (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>t</title><body><div id=app></div><script>setTimeout(()=>{document.getElementById('app').innerHTML=${JSON.stringify(html)}},3500)</script>` }));
  const p = await ctx.newPage(); await p.goto(`https://${host}${url}`); await p.waitForTimeout(1800);
  let h = await hosts(p);
  assert.ok(h.find((x) => x.z === 'float' && x.shown), host + ': float button visible before the chat renders');
  assert.ok(h.find((x) => x.z === 'meter' && x.shown), host + ': meter visible before the chat renders');
  await p.waitForTimeout(5000);
  // the site drops our nodes (hydration)
  await p.evaluate(() => [...document.documentElement.children].filter((e) => /21474836/.test(e.getAttribute('style') || '')).forEach((e) => e.remove()));
  assert.equal((await hosts(p)).length, 0);
  await p.waitForTimeout(3600);
  h = await hosts(p); assert.equal(h.filter((x) => x.shown).length, 2, host + ': both back after being removed');
  await p.reload(); await p.waitForTimeout(1500); h = await hosts(p); assert.equal(h.filter((x) => x.shown).length, 2, host + ': after refresh');
  await p.close();
}
// meter content
const p = await ctx.newPage(); await ctx.route('https://gemini.google.com/app/y', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>t</title><user-query><div class="query-text">Hello there friend</div></user-query><model-response><message-content><div class="markdown"><p>Hi! How can I help you today?</p></div></message-content></model-response>' }));
await p.goto('https://gemini.google.com/app/y'); await p.waitForTimeout(1500);
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
const m = await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'meter' }); });
assert.equal(m.siteName, 'Gemini'); assert.equal(m.window, 1048576); assert.ok(m.chars >= 40 && m.words >= 8, JSON.stringify(m));
console.log('V15 E2E PASSED', m.chars, 'chars', m.words, 'words'); await ctx.close();
