// Export audit: full conversation (virtualised list, newest-first start) + images (inside buttons, private URLs)
// into MD (ask dialog -> ZIP), DOCX (real pictures) and preview/PDF data.
import { createRequire } from 'node:module';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-12-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');

function png(w, h, rgb) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = rgb[0]; raw[o + 1] = rgb[1]; raw[o + 2] = rgb[2]; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const PNG = png(160, 100, [200, 60, 90]);

const N = 40, H = 160;
const page = `<!doctype html><title>Audit chat - Gemini</title>
<body style="margin:0"><div id="sc" style="height:500px;overflow:auto;position:relative"><div id="in" style="height:${N * H}px;position:relative"></div></div>
<script>
const N=${N},H=${H},sc=document.getElementById('sc'),inn=document.getElementById('in');
function draw(){const a=Math.max(0,Math.floor(sc.scrollTop/H)-1),b=Math.min(N,Math.ceil((sc.scrollTop+sc.clientHeight)/H)+1);
 inn.innerHTML='';for(let i=a;i<b;i++){const t=document.createElement('div');t.style.cssText='position:absolute;left:0;right:0;height:'+H+'px;top:'+(i*H)+'px';
 t.innerHTML='<user-query><div class="query-text">Question '+i+'</div></user-query><model-response><message-content><div class="markdown"><p>Answer '+i+' text</p></div></message-content>'+(i%4===0?'<button class="img-btn"><img width="160" height="100" src="/img/'+i+'.png" alt="chart '+i+'"></button>':'')+'</model-response>';inn.appendChild(t);}}
sc.addEventListener('scroll',draw);sc.scrollTop=1e6;draw();
</script>`;
await ctx.route('https://gemini.google.com/app/audit', (r) => r.fulfill({ contentType: 'text/html', body: page }));
await ctx.route('https://gemini.google.com/img/*', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
await p.goto('https://gemini.google.com/app/audit'); await p.bringToFront(); await p.waitForTimeout(1200);
const send = (action, autoload = true) => sw.evaluate(async ([a, al]) => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', action: a, autoload: al }); }, [action, autoload]);

// 1. payload: every message, every image, saved in-page
const [pv] = await Promise.all([ctx.waitForEvent('page'), send('preview')]);
await pv.waitForSelector('#preview .msg', { timeout: 20000 });
const pay = await sw.evaluate(async () => Object.values(await chrome.storage.local.get(null)).find((v) => v && v.messages));
assert.equal(pay.messages.length, N * 2, 'all ' + N * 2 + ' messages, got ' + pay.messages.length);
const order = pay.messages.map((m) => (/Question (\d+)|Answer (\d+)/.exec(m.markdown) || [])[1] ?? (/Answer (\d+)/.exec(m.markdown) || [])[1]).map(Number);
assert.deepEqual(order, Array.from({ length: N * 2 }, (_, i) => Math.floor(i / 2)), 'in order, no dupes');
const nImg = N / 4;
assert.equal(pay.messages.filter((m) => /!\[chart \d+\]/.test(m.markdown)).length, nImg, 'images inside buttons kept');
assert.equal(pay.mediaSaved, nImg, 'images fetched in page');
assert.equal(await pv.locator('#preview img[src^="data:image/png"]').count(), nImg, 'preview shows the images');
console.log('payload ok', pay.messages.length, 'messages', pay.mediaSaved, 'images');
await pv.close(); await p.bringToFront();

// 2. md: dialog -> zip with images
const [md] = await Promise.all([ctx.waitForEvent('page'), send('md')]);
await md.waitForSelector('.abox input[name=im]', { timeout: 20000 });
assert.match(await md.locator('.abox').textContent(), new RegExp(nImg + ' image'));
assert.ok(await md.locator('input[value=zip]').isChecked(), 'ZIP is the default');
await md.locator('#imRem').check();
const [dl] = await Promise.all([md.waitForEvent('download', { timeout: 20000 }), md.locator('.abox button.go').click()]);
assert.match(dl.suggestedFilename(), /\.zip$/);
const zp = await dl.path(); const list = execFileSync('unzip', ['-l', zp]).toString();
assert.equal((list.match(/images\/image-\d+\.png/g) || []).length, nImg, list);
const body = execFileSync('unzip', ['-p', zp, '*.md']).toString();
assert.match(body, /!\[chart 0\]\(images\/image-1\.png\)/); assert.match(body, /Question 39/); assert.match(body, /Question 0\b/);
await md.waitForSelector('.abox.ok', { timeout: 5000 });
assert.equal(await sw.evaluate(async () => (await chrome.storage.sync.get('settings')).settings?.mdImages), 'zip', 'remembered');
await md.close(); await p.bringToFront();
console.log('md zip ok');

// 3. docx: real pictures
const [dx] = await Promise.all([ctx.waitForEvent('page'), send('docx')]);
const dd = await dx.waitForEvent('download', { timeout: 30000 });
const dlist = execFileSync('unzip', ['-l', await dd.path()]).toString();
assert.equal((dlist.match(/word\/media\/image\d+\.png/g) || []).length, nImg, dlist);
const dxml = execFileSync('unzip', ['-p', await dd.path(), 'word/document.xml']).toString();
assert.equal((dxml.match(/<w:drawing>/g) || []).length, nImg);
await dx.close(); await p.bringToFront();
console.log('docx ok');

// 4. json keeps image list; right-click copy md keeps urls
const [js] = await Promise.all([ctx.waitForEvent('page'), send('json')]);
const jd = await js.waitForEvent('download', { timeout: 20000 });
const j = JSON.parse(await (await import('node:fs/promises')).readFile(await jd.path(), 'utf8'));
assert.equal(j.messages.length, N * 2); assert.equal(j.messages.filter((m) => m.images).length, nImg);
await js.close();
assert.deepEqual(errs, []);
console.log('V12 E2E PASSED'); await ctx.close();
