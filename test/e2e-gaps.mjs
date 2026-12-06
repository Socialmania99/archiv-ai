// Partial drift: only some AI turns match the site's selector (tool-use / thinking / artifact layouts). Every reply must still be found, in order.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(new URL('..', import.meta.url).pathname);
const b = await chromium.launch(); const pg = await b.newPage(); await pg.goto('about:blank');
for (const f of ['content/md.js', 'content/adapters.js']) await pg.addScriptTag({ path: path.join(root, f) });
const r = await pg.evaluate(() => {
  document.body.innerHTML = `<main><div id="l">
   <div data-test-render-count="1"><div data-testid="user-message"><p>P1</p></div></div>
   <div data-test-render-count="1"><div class="font-claude-response"><p>R1</p></div></div>
   <div data-test-render-count="1"><div data-testid="user-message"><p>P2</p></div></div>
   <div data-test-render-count="1"><div class="weird-new-wrapper"><details><summary>Thinking</summary><p>hmm</p></details><p>R2 text</p><img src="https://e.com/g.png" width="400" height="300" alt="gen"></div></div>
   <div data-test-render-count="1"><div data-testid="user-message"><p>P3</p></div></div>
   <div data-test-render-count="1"><div class="font-claude-response"><p>R3</p></div></div>
   <div data-test-render-count="1"><div data-testid="user-message"><p>P4</p></div><div class="odd"><p>R4 inside same wrapper</p></div></div>
  </div><form><textarea>draft</textarea></form></main>`;
  const a = CV.ADAPTERS.find((x) => x.id === 'claude');
  return CV.findMessages(a, {}).map((m) => m.role + ':' + CV.toMarkdown(m.el).replace(/\s+/g, ' ').trim());
});
console.log(r);
assert.equal(r.length, 8);
assert.match(r[3], /R2 text/); assert.match(r[3], /!\[gen\]/); assert.match(r[7], /R4 inside/);
assert.deepEqual(r.map((x) => x.split(':')[0]), ['user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant']);
assert.ok(!r.some((x) => /draft/.test(x)));
console.log('GAPS E2E PASSED'); await b.close();
