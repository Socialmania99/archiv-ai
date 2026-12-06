// Every built-in adapter: synthesise a 2-turn chat from its own selectors and check both roles are found, in order, and exported.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(new URL('..', import.meta.url).pathname);
const b = await chromium.launch(); const pg = await b.newPage(); await pg.goto('about:blank');
for (const f of ['content/md.js', 'content/adapters.js']) await pg.addScriptTag({ path: path.join(root, f) });
const res = await pg.evaluate(() => {
  const build = (sel, text) => {
    const first = sel.split(',')[0].replace(/:not\([^)]*\)/g, '').trim(); const parts = first.split(/\s+/).filter((x) => x !== '>');
    let top = null, cur = null;
    for (const part of parts) {
      const m = /^([a-z][a-z0-9-]*)?((?:[.#\[][^.#\[]*(?:\[[^\]]*\])?)*)/i.exec(part);
      const el = document.createElement(m[1] || 'div');
      (part.match(/\.[\w-]+/g) || []).forEach((c) => el.classList.add(c.slice(1)));
      (part.match(/\[[^\]]+\]/g) || []).forEach((a) => { const mm = /\[([\w-]+)(?:[\^$*~|]?=["']?([^"'\]]*)["']?)?\]/.exec(a); if (mm) el.setAttribute(mm[1], mm[2] || ''); });
      if (cur) cur.appendChild(el); else top = el; cur = el;
    }
    cur.innerHTML = '<p>' + text + '</p>';
    return top;
  };
  const out = [];
  for (const a of CV.ADAPTERS) {
    if (!a.user || !a.assistant) { out.push([a.id, 'skip']); continue; }
    document.body.innerHTML = '<main></main>'; const mn = document.querySelector('main');
    try {
      mn.appendChild(build(a.user, 'QUESTION ONE')); mn.appendChild(build(a.assistant, 'ANSWER ONE'));
      mn.appendChild(build(a.user, 'QUESTION TWO')); mn.appendChild(build(a.assistant, 'ANSWER TWO'));
      const ms = CV.findMessages(a, {});
      const md = ms.map((m) => m.role + ':' + CV.toMarkdown(m.el).replace(/^#+ /, '').trim());
      out.push([a.id, md.join('|')]);
    } catch (e) { out.push([a.id, 'ERR ' + e.message]); }
  }
  // layout drift: the site renames the AI-side class. Both layouts must still yield every reply, with its image.
  for (const a of CV.ADAPTERS) {
    if (!a.user || !a.assistant) continue;
    for (const layout of ['flat', 'wrapped']) {
      document.body.innerHTML = '<main><div id="list"></div></main>'; const L = document.getElementById('list');
      const reply = (t) => { const d = document.createElement('div'); d.className = 'zz-' + t.replace(/\W/g, ''); d.innerHTML = '<p>' + t + '</p><img src="https://e.com/a.png" alt="pic" width="300" height="200">'; return d; };
      try {
        for (const [q, r] of [['QUESTION ONE', 'ANSWER ONE'], ['QUESTION TWO', 'ANSWER TWO'], ['QUESTION THREE', 'ANSWER THREE']]) {
          if (layout === 'flat') { L.appendChild(build(a.user, q)); L.appendChild(reply(r)); }
          else { const w = document.createElement('div'); w.appendChild(build(a.user, q)); w.appendChild(reply(r)); L.appendChild(w); }
        }
        const ms = CV.findMessages(a, { assistant: '.nothing-matches' });
        const md = ms.map((m) => m.role + ':' + CV.toMarkdown(m.el).replace(/^#+ /, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '[img]').replace(/\s+/g, ' ').trim());
        out.push([a.id + '/' + layout, md.join('|')]);
      } catch (e) { out.push([a.id + '/' + layout, 'ERR ' + e.message]); }
    }
  }
  return out;
});
let bad = 0;
for (const [id, r] of res) {
  if (r === 'skip') continue;
  if (id.includes('/')) { const ok2 = /user:QUESTION ONE\|assistant:ANSWER ONE \[img\]\|user:QUESTION TWO\|assistant:ANSWER TWO \[img\]\|user:QUESTION THREE\|assistant:ANSWER THREE \[img\]$/.test(r); if (!ok2) { bad++; console.log('FAIL drift', id, r.slice(0, 220)); } continue; }
  const ok = /user:QUESTION ONE\|assistant:ANSWER ONE\|user:QUESTION TWO\|assistant:ANSWER TWO/.test(r);
  if (!ok) { bad++; console.log('FAIL', id, r.slice(0, 160)); }
}
console.log(res.length, 'adapters,', res.filter((x) => x[1] === 'skip').length, 'selector-less (auto-detect),', bad, 'failed');
await b.close(); process.exit(bad ? 1 : 0);
