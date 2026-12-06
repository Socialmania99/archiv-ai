// DOM -> Markdown image handling on ChatGPT/Gemini/Claude-like markup.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(new URL('..', import.meta.url).pathname);
const b = await chromium.launch(); const pg = await b.newPage();
await pg.goto('about:blank');
await pg.setContent(`<div id="t">
<p>Intro</p>
<button class="x"><img width="200" height="120" src="https://e.com/a.png" alt="in button"></button>
<div role="button"><img width="200" height="120" src="https://e.com/b.png"></div>
<picture><source srcset="https://e.com/c-1x.webp 1x, https://e.com/c-2x.webp 2x"><img width="200" height="120" alt="pic"></picture>
<img width="200" height="120" data-src="https://e.com/lazy.jpg" alt="lazy">
<img width="16" height="16" src="https://e.com/favicon.png" alt="icon">
<button aria-label="Copy"><svg width="16" height="16"></svg>Copy</button>
<canvas id="cv" width="300" height="200"></canvas>
<video poster="https://e.com/poster.jpg" src="https://e.com/v.mp4" width="300" height="200"></video>
<div style="width:300px;height:200px;background-image:url(https://e.com/bg.png)"></div>
<a href="https://e.com/page"><img width="200" height="120" src="https://e.com/linked.png"></a>
<img width="200" height="120" src="blob:https://e.com/1234" alt="blob">
</div>`);
await pg.evaluate(() => { const c = document.getElementById('cv').getContext('2d'); c.fillStyle = '#f00'; c.fillRect(0, 0, 300, 200); });
await pg.addScriptTag({ path: path.join(root, 'content/md.js') });
const md = await pg.evaluate(() => CV.toMarkdown(document.getElementById('t')));
console.log(md.replace(/data:image\/png;base64,[A-Za-z0-9+/=]+/, 'data:…'));
for (const u of ['a.png', 'b.png', 'lazy.jpg', 'poster.jpg', 'v.mp4', 'bg.png', 'linked.png']) assert.ok(md.includes('https://e.com/' + u), u);
assert.ok(/c-[12]x\.webp/.test(md), 'picture');
assert.ok(md.includes('blob:https://e.com/1234'), 'blob');
assert.ok(/!\[chart\]\(data:image\/png;base64,/.test(md), 'canvas');
assert.ok(!md.includes('favicon'), 'tiny icon skipped');
assert.ok(!/Copy/.test(md), 'copy button chrome dropped');
await b.close(); console.log('MD MEDIA OK');
