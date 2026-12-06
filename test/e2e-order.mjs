// Order + duplicates: virtualised list (moving window + always-mounted latest turns), repeated short prompts.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const EXT = path.resolve(new URL('..', import.meta.url).pathname);
const ctx = await chromium.launchPersistentContext('/tmp/cv-profile-order-' + Date.now(), { channel: 'chromium', headless: true, viewport: { width: 1200, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
const N = 90, H = 220;
const SITES = {
  gemini: ['https://gemini.google.com/app/o', (u, i) => (u ? '<user-query><div class="query-text">' + i + '</div></user-query>' : '<model-response><message-content><div class="markdown"><p>' + i + '</p></message-content></model-response>')],
  claude: ['https://claude.ai/chat/o', (u, i) => (u ? '<div data-testid="user-message"><p>' + i + '</p></div>' : '<div class="font-claude-response"><p>' + i + '</p></div>')],
  chatgpt: ['https://chatgpt.com/c/o', (u, i) => '<div data-message-author-role="' + (u ? 'user' : 'assistant') + '"><div class="markdown"><p>' + i + '</p></div></div>'],
  perplexity: ['https://www.perplexity.ai/search/o', (u, i) => (u ? '<h1 class="group/query">' + i + '</h1>' : '<div id="markdown-content-0" class="prose"><p>' + i + '</p></div>')]
};
const page = (virtual, wrap) => `<!doctype html><title>t</title><body style="margin:0;background:#111;color:#eee;font:15px system-ui">
<div id="sc" style="height:100vh;overflow:auto"><div id="in" style="position:relative;height:${N * 2 * H}px"></div></div>
<script>
const N=${N},H=${H},V=${virtual};
const q=i=>i%7===3?'continue':'Question number '+i+' about topic '+(i*31%17);
const a=i=>'Answer number '+i+' with details '+(i*13%11)+' '+'text '.repeat(10);
const WRAP=${wrap};
const mk=(i,u)=>{const e=document.createElement('div');e.style.cssText='position:absolute;left:40px;right:40px;top:'+(i*H)+'px;height:'+(H-20)+'px;overflow:hidden';
 e.innerHTML=WRAP(u,u?q(i/2):a((i-1)/2));return e;};
const inn=document.getElementById('in'),sc=document.getElementById('sc');
function render(){
  const top=sc.scrollTop,first=Math.max(0,Math.floor(top/H)-3),last=Math.min(2*N,Math.ceil((top+innerHeight)/H)+3);
  const want=[];
  if(V){for(let i=first;i<last;i++)want.push(i);for(let i=2*N-6;i<2*N;i++)if(!want.includes(i))want.push(i);}else for(let i=0;i<2*N;i++)want.push(i);
  const have=new Map([...inn.children].map(c=>[+c.dataset.i,c]));
  have.forEach((c,i)=>{if(!want.includes(i))c.remove();});
  want.forEach(i=>{if(!have.has(i)){const e=mk(i,i%2===0);e.dataset.i=i;inn.appendChild(e);}});
  [...inn.children].sort((x,y)=>x.dataset.i-y.dataset.i).forEach(c=>inn.appendChild(c));
}
sc.addEventListener('scroll',render);render();
sc.scrollTop=1e9;
</script></body>`;
let n = 0;
for (const [site, [base, wrap]] of Object.entries(SITES)) for (const virtual of [true, false]) {
  const url = base + (n++);
  await ctx.route(url, (r) => r.fulfill({ contentType: 'text/html', body: page(virtual, wrap.toString()) }));
  const p = await ctx.newPage(); await p.goto(url); await p.waitForTimeout(1200);
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return chrome.tabs.sendMessage(t.id, { type: 'export', autoload: true }); });
  const msgs = (await sw.evaluate(async () => Object.values(await chrome.storage.local.get(null)).filter((v) => v && v.messages).sort((a, b) => a.exportedAt.localeCompare(b.exportedAt)).pop())).messages;
  const texts = msgs.map((m) => m.role + ':' + m.markdown.replace(/^#+ /, '').replace(/\s+/g, ' ').trim().slice(0, 40));
  const q = (i) => (i % 7 === 3 ? 'continue' : 'Question number ' + i + ' about topic ' + (i * 31 % 17));
  const expect = []; for (let i = 0; i < N; i++) { expect.push('user:' + q(i).slice(0, 40)); expect.push('assistant:' + ('Answer number ' + i + ' with details ' + (i * 13 % 11) + ' text text').slice(0, 40)); }
  console.log(site, virtual ? 'virtual' : 'plain', msgs.length, 'of', 2 * N);
  assert.equal(msgs.length, 2 * N, 'count ' + site + ' virtual=' + virtual);
  assert.deepEqual(texts, expect, 'order ' + site + ' virtual=' + virtual);
  await p.close();
}
console.log('ORDER E2E PASSED'); await ctx.close();
