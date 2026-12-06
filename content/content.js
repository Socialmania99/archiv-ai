// Runs inside chat sites. Answers popup/command messages, scrolls to load the
// full history, converts messages to Markdown and hands them to the export page.
(function () {
  if (globalThis.__archivAiLoaded) return; // static + on-demand injection can both run
  globalThis.__archivAiLoaded = true;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function getOverrides() {
    try {
      const { selectorOverrides } = await chrome.storage.sync.get('selectorOverrides');
      return selectorOverrides || {};
    } catch { return {}; }
  }

  function scrollParent(el) {
    for (let n = el && el.parentElement; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 20) return n;
    }
    return document.scrollingElement || document.documentElement;
  }

  // While a chat is read the page scrolls by itself. Cover it with one calm "Processing" card so the user sees that, not the scrolling.
  const note = () => {};
  let busyHost = null, busyTimer = 0;
  function showBusy() {
    if (busyHost || busyTimer) return;
    busyTimer = setTimeout(() => {
      busyTimer = 0;
      const host = document.createElement('div');
      host.setAttribute('data-archiv-busy', '');
      host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;';
      const root = host.attachShadow({ mode: 'closed' });
      // Archiv AI loader. Transform/opacity-only CSS keyframes run on the compositor, so they keep moving even while
      // this page's main thread is busy reading the chat. (Constructed stylesheet: no inline-style CSP trouble.)
      const css = `
        .bd{position:fixed;inset:0;background:rgba(27,18,69,.72);display:flex;align-items:center;justify-content:center;cursor:progress;font-family:Georgia,'Times New Roman',serif}
        .card{background:#fff;color:#1b1245;border-radius:26px;padding:30px 54px 28px;min-width:310px;max-width:84vw;text-align:center;box-shadow:0 24px 70px rgba(27,18,69,.5),0 0 0 1px rgba(124,58,237,.14)}
        .ic{position:relative;width:104px;height:104px;margin:0 auto 14px}
        .ic>*{position:absolute;left:50%;top:50%;will-change:transform,opacity}
        .rp{width:60px;height:60px;margin:-30px 0 0 -30px;border-radius:50%;border:2px solid #8b5cf6;opacity:0;animation:rp 2.4s ease-out infinite}
        .rp.b{animation-delay:1.2s;border-color:#22d3ee}
        .orb{width:104px;height:104px;margin:-52px 0 0 -52px;animation:rot 1.5s linear infinite}
        .orb i{position:absolute;left:50%;top:0;width:9px;height:9px;margin-left:-4.5px;border-radius:50%}
        .orb i:nth-child(1){background:#22d3ee}
        .orb i:nth-child(2){background:#c026d3;transform:rotate(120deg);transform-origin:4.5px 52px}
        .orb i:nth-child(3){background:#f59e0b;transform:rotate(240deg);transform-origin:4.5px 52px}
        .dot{width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;background:linear-gradient(135deg,#7c3aed 0%,#c026d3 100%);box-shadow:0 8px 22px rgba(124,58,237,.45);animation:br 1.8s ease-in-out infinite}
        .ck{width:30px;height:30px;margin:-15px 0 0 -15px;animation:ck 1.8s ease-in-out infinite}
        .t{font-size:18px;font-weight:700;letter-spacing:.1px}
        @keyframes rot{to{transform:rotate(360deg)}}
        @keyframes rp{0%{transform:scale(.9);opacity:.55}100%{transform:scale(1.75);opacity:0}}
        @keyframes br{0%,100%{transform:scale(.94)}50%{transform:scale(1.08)}}
        @keyframes ck{0%{transform:scale(.2);opacity:0}22%{transform:scale(1.2);opacity:1}38%{transform:scale(1)}82%{transform:scale(1);opacity:1}100%{transform:scale(.85);opacity:0}}
        `;
      root.innerHTML = `<div class="bd" role="alertdialog" aria-live="polite" aria-label="Working on it, almost there..."><div class="card"><div class="ic"><span class="rp"></span><span class="rp b"></span><span class="orb"><i></i><i></i><i></i></span><span class="dot"></span><svg class="ck" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><div class="t">Working on it, almost there...</div></div></div>`;
      try { const sh = new CSSStyleSheet(); sh.replaceSync(css); root.adoptedStyleSheets = [sh]; }
      catch { const st = document.createElement('style'); st.textContent = css; root.prepend(st); }
      // A progress indicator is essential motion: it does not follow "reduce motion". If the browser still runs no CSS
      // animation here (animations switched off, blocked styles), turn it by hand so it is never frozen.
      setTimeout(() => {
        try {
          const run = root.getAnimations ? root.getAnimations().filter((x) => x.playState === 'running').length : 0;
          if (run || !busyHost) return;
          const orb = root.querySelector('.orb'), dot = root.querySelector('.dot'), ck = root.querySelector('.ck');
          const t0 = performance.now();
          busyHost._tick = setInterval(() => {
            const t = (performance.now() - t0) / 1000;
            orb.style.transform = `rotate(${(t * 240) % 360}deg)`;
            const s = 1 + Math.sin(t * 3.5) * 0.07; dot.style.transform = `scale(${s})`;
            ck.style.transform = `scale(${0.9 + Math.sin(t * 3.5) * 0.12})`;
          }, 33);
        } catch { /* ignore */ }
      }, 250);
      ['wheel', 'touchmove', 'keydown', 'click', 'mousedown'].forEach((ev) => root.querySelector('.bd').addEventListener(ev, (e) => { e.stopPropagation(); if (ev !== 'click') e.preventDefault(); }, { passive: false }));
      (document.documentElement || document.body).appendChild(host);
      busyHost = host;
    }, 120);
  }
  function hideBusy() {
    if (busyTimer) { clearTimeout(busyTimer); busyTimer = 0; }
    if (busyHost) { clearInterval(busyHost._tick); busyHost.remove(); busyHost = null; }
  }

  // Wait until the <img> elements inside `el` finish loading (or give up). Forces lazy images to load.
  async function settleImages(el, ms) {
    const imgs = [...el.querySelectorAll('img')].filter((i) => !i.complete || !i.naturalWidth);
    if (!imgs.length) return;
    imgs.forEach((i) => { try { i.loading = 'eager'; i.decoding = 'sync'; } catch { /* ignore */ } });
    await Promise.race([
      Promise.all(imgs.map((i) => new Promise((res) => { if (i.complete) return res(); i.addEventListener('load', res, { once: true }); i.addEventListener('error', res, { once: true }); }))),
      sleep(ms)
    ]);
  }

  const msgKey = (m) => {
    const t = (m.el.innerText || m.el.textContent || '').replace(/\s+/g, ' ').trim();
    return m.role + '|' + t.length + '|' + t.slice(0, 240) + '|' + m.el.querySelectorAll('img,canvas,video').length;
  };
  const msgHead = (m) => (m.el.innerText || m.el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const richness = (md) => md.length + (md.match(/!\[/g) || []).length * 5000;

  function toMd(m, adapter, o, viaSelectors) {
    let node = m.el;
    if (viaSelectors && m.role === 'assistant') {
      const sel = o.body || adapter.body;
      if (sel) { try { node = m.el.querySelector(sel) || m.el; } catch { /* keep el */ } }
    }
    let md = CV.toMarkdown(node);
    if (node !== m.el) {
      // narrowing to the text body can leave out generated images / uploads that sit beside it: add them back
      const have = new Set((md.match(/^!\[[^\n]*$/gm) || []));
      const extra = (CV.toMarkdown(m.el).match(/^!\[[^\n]*$/gm) || []).filter((l) => !have.has(l));
      if (extra.length) md = (md ? md + '\n\n' : '') + extra.join('\n\n');
    }
    // uploads/generated images that sit beside the message element, inside the same turn wrapper (ChatGPT)
    try {
      const turn = m.el.closest('article, [data-testid^="conversation-turn"]');
      const sel = [o.user || adapter.user, o.assistant || adapter.assistant].filter(Boolean).join(',');
      if (turn && turn !== m.el && sel && turn.querySelectorAll(sel).length <= 1) {
        const have = new Set((md.match(/^!\[[^\n]*$/gm) || []));
        const extra = (CV.toMarkdown(turn).match(/^!\[[^\n]*$/gm) || []).filter((l) => !have.has(l));
        if (extra.length) md = m.role === 'user' ? extra.join('\n\n') + (md ? '\n\n' + md : '') : (md ? md + '\n\n' : '') + extra.join('\n\n');
      }
    } catch { /* ignore */ }
    return md;
  }

  // Merge what is on screen into one ordered list. Lists that unload off-screen turns (virtualised) can show a moving
  // window PLUS turns that are always mounted (the latest exchange), so a view is not always a contiguous slice of the chat.
  // So every message is tracked by identity: the same element, or the same text at (about) the same place on the page.
  // New messages are placed by their position on the page, never just appended.
  function makeMerger(sc) {
    const acc = [], elMap = new WeakMap();
    const docScroll = sc === document.scrollingElement || sc === document.documentElement || sc === document.body;
    const absY = (el) => {
      try {
        const r = el.getBoundingClientRect();
        if (!r.height && !r.width) return NaN;
        return docScroll ? r.top + window.scrollY : r.top - sc.getBoundingClientRect().top + sc.scrollTop;
      } catch { return NaN; }
    };
    const tol = () => Math.max(160, (sc.clientHeight || window.innerHeight) * 0.35);
    function add(view) {
      if (!view.length) return;
      const items = view.map((m) => ({ ...m, y: absY(m.el) }));
      const claimed = new Set(), hit = new Array(items.length).fill(null);
      let prev = null;
      items.forEach((it, k) => {
        let e = elMap.get(it.el);
        if (e && (claimed.has(e) || e.role !== it.role || !(e.key === it.key || e.head === it.head))) e = null;   // recycled element, different message
        if (!e) {
          const cand = acc.filter((x) => x.key === it.key && x.role === it.role && !claimed.has(x));
          if (cand.length) {
            let pick = null;
            if (prev) { const nx = acc[acc.indexOf(prev) + 1]; if (nx && cand.includes(nx)) pick = nx; }
            if (!pick && Number.isFinite(it.y)) { let best = Infinity, T = tol(); for (const c of cand) { const d = Math.abs((c.y ?? Infinity) - it.y); if (d < best && d <= T) { best = d; pick = c; } } }
            if (!pick && !Number.isFinite(it.y) && cand.length === 1 && it.key.length > 40) pick = cand[0];
            e = pick;
          }
        }
        if (e) {
          claimed.add(e); hit[k] = e; prev = e; elMap.set(it.el, e);
          e.key = it.key; e.head = it.head; if (Number.isFinite(it.y)) e.y = it.y;
          if (richness(it.md) > richness(e.md)) e.md = it.md;
        }
      });
      let last = null;
      items.forEach((it, k) => {
        if (hit[k]) { last = hit[k]; return; }
        const e = { key: it.key, head: it.head, role: it.role, md: it.md, y: Number.isFinite(it.y) ? it.y : undefined };
        let at;
        if (e.y !== undefined) { at = acc.findIndex((x) => x.y !== undefined && x.y > e.y); if (at < 0) at = acc.length; }
        else at = last ? acc.indexOf(last) + 1 : acc.length;
        acc.splice(at, 0, e); elMap.set(it.el, e); last = e;
      });
    }
    // an immediate repeat of the very same message is a capture echo, never a real turn
    const done = () => acc.filter((e, i) => !(i && acc[i - 1].role === e.role && acc[i - 1].md === e.md && e.md.trim()));
    return { add, done };
  }

  // Full-history capture. 1) scroll up until nothing new loads. 2) walk back down one screen at a time and
  // convert what is visible each step, so lists that unload off-screen messages (virtualised) are still complete.
  async function crawl(adapter, overrides, o) {
    let msgs = CV.findMessages(adapter, overrides);
    if (!msgs.length) return null;
    const sc = scrollParent(msgs[0].el);
    const startTop = sc.scrollTop;
    const view = () => CV.findMessages(adapter, overrides);

    // 1. up
    let stable = 0, lastN = msgs.length, lastH = sc.scrollHeight;
    const t0 = Date.now();
    for (let i = 0; i < 600 && stable < 6 && Date.now() - t0 < 300000; i++) {
      sc.scrollTop = 0;
      try { sc.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, bubbles: true })); } catch { /* ignore */ }
      await sleep(stable ? 800 : 550);
      const n = view().length, h = sc.scrollHeight;
      stable = n === lastN && Math.abs(h - lastH) < 4 ? stable + 1 : 0;
      lastN = n; lastH = h;
      note('Archiv AI: loading earlier messages… ' + n);
    }

    // 2. down
    const mg = makeMerger(sc);
    sc.scrollTop = 0;
    await sleep(250);
    const step = Math.max(160, Math.floor((sc.clientHeight || window.innerHeight) * 0.75));
    const read = async () => {
      const cur = view();
      for (const m of cur) await settleImages(m.el, 1500);
      mg.add(view().map((m) => ({ el: m.el, key: msgKey(m), head: msgHead(m), role: m.role, md: toMd(m, adapter, o, true) })));
    };
    let still = 0, lastTop = -1;
    for (let i = 0; i < 3000 && still < 2 && Date.now() - t0 < 1500000; i++) {
      await read();
      const atEnd = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4;
      if (atEnd && sc.scrollTop === lastTop) still++; else if (atEnd) still++; else still = 0;
      lastTop = sc.scrollTop;
      sc.scrollTop += step;
      await sleep(200);
    }
    // 3. and back up once: anything that mounted late or was skipped on the way down is merged in by identity
    const quick = Date.now() - t0 < 240000;   // a very long chat is not walked twice
    for (let i = 0; quick && i < 3000 && sc.scrollTop > 0 && Date.now() - t0 < 600000; i++) {
      sc.scrollTop = Math.max(0, sc.scrollTop - step);
      await sleep(200);
      await read();
    }
    sc.scrollTop = startTop;
    return mg.done().map((m, i) => ({ i, role: m.role, markdown: m.md }));
  }

  // ---- media: copy referenced images into the payload so exports work offline / outside the chat site ----
  const MEDIA_RE = /!\[[^\]\n]*\]\(((?:https?:|blob:)[^)\s]+)\)/g;
  const MAX_ONE = 12 * 1024 * 1024, MAX_ALL = 35 * 1024 * 1024;
  const toDataUrl = (blob) => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = rej; f.readAsDataURL(blob); });

  const prefetched = new Map();   // url -> {data,size}, filled when the chat's own API already handed us the bytes
  let authMemo;
  async function chatgptAuth() {
    if (authMemo !== undefined) return authMemo;
    authMemo = null;
    try {
      const s = await (await fetch('/api/auth/session', { credentials: 'include' })).json();
      if (s && s.accessToken) authMemo = { Authorization: 'Bearer ' + s.accessToken };
    } catch { /* none */ }
    return authMemo;
  }
  // what a downloaded blob really is: some hosts send octet-stream / no type for pictures
  async function sniffImage(b) {
    if (b.type && /^image\//.test(b.type)) return b;
    if (b.type && /^(text\/|application\/(json|xml|javascript))/.test(b.type)) return null;
    const h = new Uint8Array(await b.slice(0, 16).arrayBuffer());
    const at = (s, o = 0) => [...s].every((c, i) => h[o + i] === c.charCodeAt(0));
    const t = h[0] === 0x89 && at('PNG', 1) ? 'image/png' : h[0] === 0xff && h[1] === 0xd8 ? 'image/jpeg' : at('GIF8') ? 'image/gif'
      : at('RIFF') && at('WEBP', 8) ? 'image/webp' : at('BM') ? 'image/bmp' : at('ftyp', 4) && /avi[fs]/.test(String.fromCharCode(...h.slice(8, 12))) ? 'image/avif' : '';
    return t ? new Blob([b], { type: t }) : null;
  }
  const mediaFails = [];
  const why = (url, reason) => { try { if (mediaFails.length < 8) mediaFails.push({ host: new URL(url, location.href).hostname, why: reason }); } catch { /* ignore */ } };
  // the picture as the page itself loads it (exact signed address), found by its file id
  function pageSrcFor(url) {
    try {
      const u = new URL(url, location.href);
      const id = u.searchParams.get('id') || (/(file[-_][A-Za-z0-9]+)/.exec(u.pathname + u.search) || [])[1];
      if (!id) return '';
      const el = [...document.images].find((i) => (i.currentSrc || i.src || '').includes(id) && (i.currentSrc || i.src) !== url);
      return el ? (el.currentSrc || el.src) : '';
    } catch { return ''; }
  }
  async function grab(url) {
    if (prefetched.has(url)) return prefetched.get(url);
    const cands = [url];
    const alt = pageSrcFor(url); if (alt) cands.push(alt);
    let reason = 'no access';
    for (const src of cands) {
      const tries = [{ credentials: 'include' }, { credentials: 'omit' }, { credentials: 'omit', referrerPolicy: 'no-referrer' }];
      try {
        const u = new URL(src, location.href);
        if (/(^|\.)(chatgpt\.com|openai\.com)$/.test(u.hostname) && u.hostname === location.hostname && /^\/backend-api\//.test(u.pathname)) {
          const h = await chatgptAuth();
          if (h) tries.unshift({ credentials: 'include', headers: h });
        }
      } catch { /* ignore */ }
      for (const init of tries) {
        try {
          const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 20000);
          const r = await fetch(src, { ...init, signal: ctl.signal }); clearTimeout(to);
          if (!r.ok) { reason = 'HTTP ' + r.status; continue; }
          const raw = await r.blob();
          if (raw.size > MAX_ONE) { why(url, 'too large'); return null; }
          const b = raw.size < 20 ? null : await sniffImage(raw);
          if (!b) { reason = 'not an image'; continue; }
          return { data: await toDataUrl(b), size: b.size };
        } catch { reason = 'blocked by the site (cross-site)'; }
      }
    }
    // the service worker is not stopped by the page's CORS rules (needs the one-time "all sites" choice)
    try {
      const sw = await chrome.runtime.sendMessage({ type: 'fetch-image', url: cands[cands.length - 1] });
      if (sw && sw.data) return sw;
      if (cands.length > 1) { const s2 = await chrome.runtime.sendMessage({ type: 'fetch-image', url }); if (s2 && s2.data) return s2; }
    } catch { /* worker asleep or no permission */ }
    // last resort: paint the element that is already on screen
    try {
      const el = [...document.images].find((i) => i.currentSrc === url || i.src === url || (alt && (i.currentSrc === alt || i.src === alt)));
      if (el && el.naturalWidth) {
        const c = document.createElement('canvas'); c.width = el.naturalWidth; c.height = el.naturalHeight;
        c.getContext('2d').drawImage(el, 0, 0);
        const d = c.toDataURL('image/png');
        return { data: d, size: d.length * 0.75 };
      }
    } catch { reason = 'blocked by the site (cross-site)'; }
    why(url, reason);
    return null;
  }

  async function collectMedia(msgs) {
    const urls = [...new Set(msgs.flatMap((m) => [...m.markdown.matchAll(MEDIA_RE)].map((x) => x[1])))];
    const media = {};
    let total = 0, done = 0, idx = 0;
    const worker = async () => {
      while (idx < urls.length) {
        const u = urls[idx++];
        note('Archiv AI: saving images… ' + (++done) + '/' + urls.length);
        if (total > MAX_ALL) continue;
        const g = await grab(u);
        if (g) { media[u] = g.data; total += g.size; }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    return { media, total: urls.length, saved: Object.keys(media).length, fails: mediaFails.splice(0) };
  }

  async function scan() {
    const adapter = CV.currentAdapter();
    if (!adapter) return { supported: false };
    const overrides = await getOverrides();
    let msgs = CV.findMessages(adapter, overrides);
    let auto = false;
    if (!msgs.length) { msgs = CV.heuristicMessages(); auto = msgs.length > 0; }
    return { supported: true, site: adapter.id, siteName: adapter.name, beta: !!adapter.beta, generic: !!adapter.generic, auto, title: adapter.title(), count: msgs.length };
  }

  /** Open artifact(s) as fenced blocks. Skips ones already inside a chat message. */
  function collectArtifacts(adapter, overrides) {
    const sel = (overrides[adapter.id] || {}).artifacts || adapter.artifacts;
    if (!sel) return [];
    let els = [];
    try { els = [...document.querySelectorAll(sel)]; } catch { return []; }
    const msgSel = [adapter.user, adapter.assistant].filter(Boolean).join(',');
    const seen = new Set(), out = [];
    els.forEach((el) => {
      if (msgSel && el.closest(msgSel)) return;
      if (els.some((o) => o !== el && o.contains(el))) return;       // keep the outermost match only
      const text = (el.innerText || '').trim();
      if (text.length < 20 || seen.has(text)) return;
      seen.add(text);
      let title = 'Artifact';
      try { const t = adapter.artifactTitle && document.querySelector(adapter.artifactTitle); if (t && t.textContent.trim()) title = 'Artifact: ' + t.textContent.trim().slice(0, 80); } catch { /* keep default */ }
      const code = el.querySelector('code') || (el.tagName === 'PRE' ? el : null);
      const fence = code ? '```\n' + (code.innerText || '').replace(/\n+$/, '') + '\n```' : CV.toMarkdown(el);
      out.push('**' + title + '**\n\n' + fence);
    });
    return out;
  }


  // ---- ChatGPT: read the conversation from its own backend (complete, in order, no scrolling, nothing on screen) ----
  async function chatgptApi() {
    const m = /\/c\/([0-9a-f-]{32,40})/i.exec(location.pathname);
    if (!m) return null;
    const ses = await (await fetch('/api/auth/session', { credentials: 'include' })).json();
    const tok = ses && ses.accessToken;
    if (!tok) return null;
    const H = { Authorization: 'Bearer ' + tok };
    const gp = /\/g\/(g-p-[^/]+)/.exec(location.pathname);
    if (gp) H['ChatGPT-Account-ID'] = ses.account && ses.account.id || '';
    const r = await fetch('/backend-api/conversation/' + m[1], { headers: H, credentials: 'include' });
    if (!r.ok) return null;
    const j = await r.json();
    const map = j.mapping || {};
    const chain = [];
    for (let id = j.current_node, g = 0; id && map[id] && g < 5000; id = map[id].parent, g++) chain.unshift(map[id]);
    const clean = (t) => String(t || '').replace(/[^]*/g, '').replace(/[-]/g, '');
    const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
    const sizeOf = (n) => { n = Number(n); if (!n) return ''; const U = ['B', 'KB', 'MB', 'GB']; let k = 0; while (n >= 1024 && k < 3) { n /= 1024; k++; } return (k ? n.toFixed(1) : n) + ' ' + U[k]; };
    // citation/entity/image-group markers: keep names, turn image groups into a captioned gallery, drop the rest
    // ChatGPT writes <grid><grid-item><AsyncImage query=".."/>Caption</grid-item></grid> in its text and keeps the
    // resolved pictures in metadata.opGenui.componentResults (AsyncImageGroup 3 pictures, AsyncImage 1). Turn them into a gallery.
    const findResults = (o, d = 0) => {
      if (!o || typeof o !== 'object' || d > 4) return null;
      const g = o.opGenui && o.opGenui.componentResults;
      if (g && typeof g === 'object') return g;
      for (const k of Object.keys(o)) { const r = findResults(o[k], d + 1); if (r) return r; }
      return null;
    };
    const genuiPics = (meta) => {
      const res = findResults(meta) || {};
      const list = [];
      for (const v of Object.values(res)) {
        if (!v || v.status !== 'resolved' || !v.state || !/^AsyncImage(Group)?$/.test(v.componentName || '')) continue;
        const cap = v.componentName === 'AsyncImageGroup' ? 3 : 1;
        const pics = [];
        for (const im of Array.isArray(v.state.images) ? v.state.images : []) {
          const u = [im && im.content_url, im && im.thumbnail_url, im && im.url].find((x) => typeof x === 'string' && /^https?:/i.test(x));
          if (u && pics.length < cap) pics.push({ u, title: String(im.title || ''), src: im.attribution || hostOf(im.source_url || im.page_url || u) });
        }
        if (pics.length) list.push({ q: String((v.state.query || (v.props && v.props.query) || '')).toLowerCase(), pics });
      }
      return list;
    };
    const genui = (s, meta, mid) => {
      if (!/<(AsyncImage|AsyncImageGroup|grid)\b/i.test(s)) return s;
      const pool = genuiPics(meta);
      const used = new Set();
      let dom = null;
      const domPics = () => {
        if (dom) return dom;
        const root = mid && document.querySelector('[data-message-id="' + mid + '"]');
        dom = root ? [...root.querySelectorAll('img')].map((i) => i.currentSrc || i.src).filter((u) => /^https?:/.test(u) && !/avatar|favicon|emoji|logo/i.test(u)) : [];
        return dom;
      };
      const pick = (query) => {
        const q = String(query || '').toLowerCase();
        let hit = pool.find((x, i) => !used.has(i) && q && x.q === q) || pool.find((x, i) => !used.has(i));
        if (hit) { used.add(pool.indexOf(hit)); return hit.pics[0]; }
        const d = domPics().shift(); return d ? { u: d, title: '', src: hostOf(d) } : null;
      };
      const attr = (tag, n) => { const mm = new RegExp(n + '\\s*=\\s*("([^"]*)"|\\{"([^"]*)"\\})').exec(tag); return mm ? (mm[2] || mm[3] || '') : ''; };
      const plain = (t) => t.replace(/\*\*|__/g, '').replace(/\s+/g, ' ').trim();
      // grid of items: one gallery
      s = s.replace(/<grid\b[^>]*>([\s\S]*?)<\/grid>/gi, (_, inner) => {
        const lines = [], caps = [];
        for (const it of inner.matchAll(/<grid-item\b[^>]*>([\s\S]*?)<\/grid-item>/gi)) {
          const body = it[1];
          const tag = /<AsyncImage\b[^>]*\/?>/i.exec(body);
          const cap = plain(body.replace(/<AsyncImage\b[^>]*\/?>/gi, ''));
          const q = tag ? attr(tag[0], 'query') : '';
          const pic = tag ? pick(q) : null;
          if (pic) lines.push('![' + (cap || pic.title).replace(/[\[\]\n]/g, ' ') + '](' + pic.u + ')' + (pic.src ? ' | ' + String(pic.src).replace(/[|\n]/g, ' ') : ''));
          else if (cap) caps.push('- ' + cap);
        }
        return '\n\n' + (lines.length ? ':::gallery\n' + lines.join('\n') + '\n:::\n\n' : '') + caps.join('\n') + '\n\n';
      });
      // single pictures / groups outside a grid
      s = s.replace(/<AsyncImage(Group)?\b[^>]*\/?>(?:\s*<\/AsyncImage(Group)?>)?/gi, (tag, grp) => {
        const q = attr(tag, 'query');
        const out = [];
        const n = grp ? 3 : 1;
        for (let k = 0; k < n; k++) { const pic = pick(q); if (!pic) break; out.push('![' + pic.title.replace(/[\[\]\n]/g, ' ') + '](' + pic.u + ')'); }
        return out.length ? '\n\n' + out.join('\n\n') + '\n\n' : '';
      });
      return s.replace(/<\/?grid(-item)?\b[^>]*>/gi, '');
    };

    // interactive cards (calculators, searchable tables, stat tiles): ChatGPT keeps their HTML in the reply's
    // content_references as client_defined_widget / app_block. Read it as a static card (no script runs).
    const cellText = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
    const mdRow = (a) => '| ' + a.map((c) => String(c).replace(/\|/g, '\\|')).join(' | ') + ' |';
    const widgetMd = (html, title) => {
      let doc; try { doc = new DOMParser().parseFromString(String(html), 'text/html'); } catch { return ''; }
      doc.querySelectorAll('script,style,svg,noscript,template,button,[hidden],[aria-hidden="true"]').forEach((n) => n.remove());
      const labelFor = (el) => {
        if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
        const id = el.id && doc.querySelector('label[for="' + el.id.replace(/"/g, '') + '"]');
        if (id) return cellText(id);
        const wrap = el.closest('label'); if (wrap) return cellText(wrap).replace(String(el.value || ''), '').trim();
        let p = el.previousElementSibling; while (p && !cellText(p)) p = p.previousElementSibling;
        if (p) return cellText(p);
        const par = el.parentElement && el.parentElement.previousElementSibling; return par ? cellText(par) : '';
      };
      const lines = (el) => {
        const out = [];
        const push = (t) => { t = String(t).replace(/\s+/g, ' ').trim(); if (t) out.push(t); };
        const walk = (n) => {
          if (n.nodeType === 3) { push(n.nodeValue); return; }
          if (n.nodeType !== 1) return;
          const tag = n.tagName.toLowerCase();
          if (tag === 'table') {
            const rows = [...n.querySelectorAll('tr')].map((r) => [...r.children].filter((c) => /^t[dh]$/i.test(c.tagName)).map(cellText)).filter((r) => r.some(Boolean));
            if (rows.length) {
              const w = Math.max(...rows.map((r) => r.length));
              const pad = (r) => r.concat(Array(w - r.length).fill(''));
              const hasHead = n.querySelector('thead,th');
              const head = hasHead ? pad(rows[0]) : Array(w).fill(' ');
              out.push('\n' + mdRow(head)); out.push(mdRow(Array(w).fill('---')));
              for (const r of rows.slice(hasHead ? 1 : 0)) out.push(mdRow(pad(r)));
              out.push('');
            }
            return;
          }
          if (tag === 'input' || tag === 'select' || tag === 'textarea') {
            const v = tag === 'select' ? cellText(n.querySelector('option[selected]') || n.querySelector('option') || n) : (n.getAttribute('value') ?? n.value ?? n.textContent);
            if (String(v ?? '').trim() !== '' && !/^(hidden|submit|button|checkbox|radio)$/.test(n.type || '')) push((labelFor(n) ? labelFor(n) + ': ' : '') + v);
            return;
          }
          if (/^h[1-6]$/.test(tag)) { out.push('\n**' + cellText(n) + '**'); return; }
          const kids = [...n.children];
          // a row of tiles that each hold a label and a value becomes a small table
          if (kids.length >= 2 && kids.length <= 6 && kids.every((k) => { const l = lines(k).filter(Boolean); return l.length === 2 && l.every((x) => x.length < 60); })) {
            const pairs = kids.map((k) => lines(k).filter(Boolean));
            out.push('\n' + mdRow(pairs.map((x) => x[0]))); out.push(mdRow(pairs.map(() => '---'))); out.push(mdRow(pairs.map((x) => x[1]))); out.push('');
            return;
          }
          const block = /^(div|p|section|li|ul|ol|header|footer|article|form|fieldset|label|tr|dl|dt|dd)$/.test(tag);
          if (block) out.push('');
          for (const c of n.childNodes) walk(c);
          if (block) out.push('');
        };
        walk(el);
        return out;
      };
      const ls = lines(doc.body);
      // a plain label right before its own "Label: value" line is not shown twice
      const flat = ls.filter((l, i) => { if (!l) return true; const nx = ls.slice(i + 1).find(Boolean); return !(nx && nx.startsWith(l + ': ')); });
      let t = flat.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      // a leading line equal to the title is not repeated inside the card
      if (title) t = t.replace(new RegExp('^\\*{0,2}' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\*{0,2}\n+'), '');
      return t;
    };
    const chartMd = (c) => {
      const rows = c && Array.isArray(c.data) ? c.data.filter((r) => r && typeof r === 'object') : [];
      if (!rows.length) return '';
      const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].slice(0, 8);
      const head = (c.meta && c.meta.title) || '';
      return (head ? '**' + head + '**\n\n' : '') + mdRow(keys) + '\n' + mdRow(keys.map(() => '---')) + '\n' + rows.slice(0, 60).map((r) => mdRow(keys.map((k) => r[k] ?? ''))).join('\n');
    };
    const card = (title, body) => (body ? '\n\n:::card ' + String(title || '').replace(/\n/g, ' ') + '\n' + body.replace(/\n:::/g, '\n ::') + '\n:::\n\n' : '');
    // Interactive widgets (calculators, searchable tables, stat cards, sliders) have no text in the reply itself.
    // ChatGPT keeps a plain-markdown version in metadata.model_dil_vN.source.fallbackMarkdown: use it, as plain text.
    const fbUsed = new WeakSet();
    const widgetFallback = (meta) => {
      let best = null;
      for (const k of Object.keys(meta || {})) { const mm = /^model_dil_v(\d+)$/.exec(k); if (mm && meta[k] && meta[k].source && (!best || +mm[1] > best.v)) best = { v: +mm[1], src: meta[k].source }; }
      const fb = best && best.src && best.src.fallbackMarkdown;
      return typeof fb === 'string' && fb.trim() ? fb : '';
    };
    const plainWidgets = (s) => s
      .replace(/^> \*\*Slider\*\*\n>\n> Current value unavailable\.\n>\n> \*\*Range:\*\* (-?[\d.]+) to (-?[\d.]+)(?:\n>\n> \*\*Step:\*\* (-?[\d.]+))?/gm, (_, a, b, st) => '*(Slider: range ' + a + ' to ' + b + (st ? ', step ' + st : '') + ')*')
      .replace(/^\[(?:Input|Textarea) placeholder: (.+)\] \(Current value unavailable\.\)$/gm, '*$1*')
      .replace(/^\[(?:Input|Textarea|Select)[^\]\n]*unavailable\]\n?/gm, '')
      .replace(/[ \t]*\\?\(Current (?:selection|value) unavailable\.\)/g, '')
      .replace(/^Current (?:selection|value) unavailable\.\n?/gm, '')
      .replace(/^(#{1,6} \d+)\\\./gm, '$1.')
      .replace(/\ue200url\ue202([^\ue202\ue201]*)\ue202([^\ue201]*)\ue201/g, (_, t, u) => (/^https?:/i.test(u) ? '[' + (t.trim() || u) + '](' + u + ')' : t));
    const expand = (s, meta, mid) => {
      s = String(s || '');
      const hadDil = CV.hasDil && CV.hasDil(s);
      const orig = s;
      if (hadDil) s = CV.dilToText(s);
      const dilLeft = hadDil && /\{@body|<\/?(card|row|slider|input|divider|stack|title|caption|label|for|table|button)\b/.test(s);
      const fb = widgetFallback(meta);
      if (fb && (!hadDil || dilLeft) && !fbUsed.has(meta) && (dilLeft || !((meta && meta.content_references) || []).some((r) => r && r.type === 'client_defined_widget')) && fb.replace(/\s+/g, '') !== (dilLeft ? orig : s).replace(/\s+/g, '')) { s = fb; fbUsed.add(meta); }
      else if (dilLeft) s = s.replace(/^[ \t]*\{@body[^\n]*\n?/gm, '').replace(/<\/?(card|row|slider|input|divider|stack|title|caption|label|for|table|button)\b[^>]*>/g, ' ');
      s = plainWidgets(genui(s, meta, mid));
      for (const ref of (meta && meta.content_references) || []) {
        if (!ref || !ref.matched_text || !s.includes(ref.matched_text)) continue;
        if (ref.type === 'image_group' && Array.isArray(ref.images)) {
          const lines = [];
          for (const im of ref.images.slice(0, 12)) {
            const u = im && (im.content_url || im.url || im.thumbnail_url);
            if (!u) continue;
            const cap = (im.attribution || '') || hostOf(im.url || im.source_url || im.page_url || u);
            lines.push('![' + String(im.title || '').replace(/[\[\]\n]/g, ' ').trim() + '](' + u + ')' + (cap ? ' | ' + String(cap).replace(/[|\n]/g, ' ') : ''));
          }
          s = s.split(ref.matched_text).join(lines.length ? '\n\n:::gallery\n' + lines.join('\n') + '\n:::\n\n' : '');
        } else if (ref.type === 'client_defined_widget' && ref.data && typeof ref.data === 'object') {
          let body = '';
          if (ref.category === 'app_block' || typeof ref.data.content === 'string' && /</.test(ref.data.content) && (ref.data.language || 'html') === 'html') body = widgetMd(ref.data.content || '', ref.data.title || '');
          else if (ref.data.widget_type === 'charts_widget_v2') body = chartMd(ref.data.content);
          if (body) s = s.split(ref.matched_text).join(card(ref.data.title || (ref.data.content && ref.data.content.meta && ref.data.content.meta.title) || '', body));
        } else if (ref.name && /entity|product|place/i.test(ref.type || '')) s = s.split(ref.matched_text).join(String(ref.name));
      }
      s = s.replace(/\ue200genui\ue202([^\ue201]*)\ue201/g, (_, j) => { try { const o = JSON.parse(j); const c = o && o.charts_widget_v2 && o.charts_widget_v2.content; const b = chartMd(c); return b ? card((c.meta && c.meta.title) || '', b) : ''; } catch { return ''; } });
      s = s.replace(/\ue200genui\ue202[^\ue201]*\ue201/g, '');
      s = s.replace(/\ue200entity\ue202\[\s*"(?:[^"\\]|\\.)*"\s*,\s*("(?:[^"\\]|\\.)*")[^\]]*\]\ue201/g, (_, b) => { try { return JSON.parse(b); } catch { return ''; } });
      return clean(s).replace(/\n{3,}/g, '\n\n');
    };
    const fileUrl = async (ptr) => {
      const fid = /(?:file-service|sediment):\/\/(.+)$/.exec(ptr || '');
      if (!fid) return '';
      // 0) the address the page itself uses for this picture (signed, known to work)
      const onPage = [...document.images].find((im) => (im.currentSrc || im.src || '').includes(fid[1]));
      if (onPage && /^https?:/.test(onPage.currentSrc || onPage.src)) return onPage.currentSrc || onPage.src;
      // 1) the chat's own content endpoint (same origin, so no cross-site block): keep the bytes right away
      try {
        const key = location.origin + '/backend-api/estuary/content?id=' + encodeURIComponent(fid[1]);
        if (prefetched.has(key)) return key;
        const rb = await fetch('/backend-api/estuary/content?id=' + encodeURIComponent(fid[1]), { headers: H, credentials: 'include' });
        if (rb.ok) {
          const b = await rb.blob();
          const sb = b.size > 20 && b.size <= MAX_ONE ? await sniffImage(b) : null;
          if (sb) { prefetched.set(key, { data: await toDataUrl(sb), size: sb.size }); return key; }
        }
      } catch { /* try the signed link */ }
      // 2) a signed download link (several address shapes are in use)
      const abs = (u) => (u && u.startsWith('/') ? location.origin + u : u);
      for (const ep of [
        '/backend-api/files/download/' + fid[1] + '?conversation_id=' + m[1] + '&inline=false',
        '/backend-api/files/' + fid[1] + '/download',
        '/backend-api/conversation/' + m[1] + '/attachment/' + fid[1] + '/download'
      ]) {
        try {
          const rr = await fetch(ep, { headers: H, credentials: 'include' });
          if (!rr.ok) continue;
          const d = await rr.json();
          if (d && d.download_url) return abs(d.download_url);
        } catch { /* next */ }
      }
      // nothing worked: keep the address so the reader reports the picture as not saved instead of silently dropping it
      return location.origin + '/backend-api/estuary/content?id=' + encodeURIComponent(fid[1]);
      return '';
    };
    const out = [];
    let think = '';
    const toolImgs = [];
    for (const node of chain) {
      const msg = node.message; if (!msg) continue;
      const role = msg.author && msg.author.role;
      const c = msg.content || {};
      const meta = msg.metadata || {};
      if (meta.is_visually_hidden_from_conversation) continue;
      if (c.content_type === 'thoughts') { think += (c.thoughts || []).map((x) => (x.summary ? '**' + x.summary + '**\n\n' : '') + (x.content || '')).join('\n\n') + '\n\n'; continue; }
      if (c.content_type === 'reasoning_recap') continue;
      if (role === 'tool' && Array.isArray(c.parts)) {
        // generated images arrive as tool messages: hold them for the assistant reply that follows
        for (const pt of c.parts) if (pt && pt.content_type === 'image_asset_pointer') { const u = await fileUrl(pt.asset_pointer); if (u) toolImgs.push('![' + (pt.metadata && pt.metadata.dalle ? 'Generated image' : 'image') + '](' + u + ')'); }
        continue;
      }
      if (role !== 'user' && role !== 'assistant') continue;
      if (role === 'assistant' && msg.recipient && msg.recipient !== 'all') continue;
      let text = '';
      if (c.content_type === 'code') text = '```' + (c.language && c.language !== 'unknown' ? c.language : '') + '\n' + (c.text || '') + '\n```';
      else if (Array.isArray(c.parts)) {
        const parts = [];
        for (const pt of c.parts) {
          if (typeof pt === 'string') parts.push(expand(pt, meta, msg.id));
          else if (pt && pt.content_type === 'image_asset_pointer') { const u = await fileUrl(pt.asset_pointer); parts.push(u ? '![' + (pt.metadata && pt.metadata.dalle ? 'Generated image' : 'image') + '](' + u + ')' : ''); }
        }
        text = parts.filter(Boolean).join('\n\n');
        if (c.content_type === 'user_editable_context') continue;
      } else if (typeof c.text === 'string') text = expand(c.text, meta, msg.id);
      if (role === 'user') {
        const cards = (meta.attachments || []).filter((a) => a && a.name && !/^image\//i.test(a.mime_type || a.mimeType || '')).map((a) => ':::file ' + String(a.name).replace(/[|\n]/g, ' ') + (a.size ? ' | ' + sizeOf(a.size) : ''));
        if (cards.length) text = cards.join('\n') + (text ? '\n\n' + text : '');
      }
      if (role === 'assistant' && toolImgs.length) { text = (text ? text + '\n\n' : '') + toolImgs.splice(0).join('\n\n'); }
      text = text.trim();
      if (!text) continue;
      if (role === 'assistant' && think.trim()) { text = ':::thinking\n' + think.trim() + '\n:::\n\n' + text; }
      if (role === 'assistant') think = '';
      out.push({ i: out.length, role, markdown: text, ...(msg.create_time ? { ts: new Date(msg.create_time * 1000).toISOString() } : {}), ...(role === 'assistant' && (meta.model_slug || meta.default_model_slug) ? { model: meta.model_slug || meta.default_model_slug } : {}), ...(role === 'assistant' && (meta.thinking_effort || meta.reasoning_effort || /-thinking\b/.test(meta.model_slug || '')) ? { effort: String(meta.thinking_effort || meta.reasoning_effort || 'thinking').replace(/[_-]+/g, ' ').slice(0, 24) } : {}) });
    }
    if (toolImgs.length) out.push({ i: out.length, role: 'assistant', markdown: toolImgs.splice(0).join('\n\n') });
    return out.length ? { messages: out, title: j.title } : null;
  }

  // claude.ai: the page can unload or collapse turns, the API always has the whole current branch, in order.
  async function claudeApi() {
    const m = /\/chat\/([0-9a-f-]{32,40})/i.exec(location.pathname);
    if (!m) return null;
    const get = async (u) => { const r = await fetch(u, { credentials: 'include', headers: { Accept: 'application/json' } }); return r.ok ? r.json() : null; };
    const cookieOrg = (/(?:^|;\s*)lastActiveOrg=([^;]+)/.exec(document.cookie) || [])[1];
    let org = cookieOrg && decodeURIComponent(cookieOrg);
    if (!org) {
      const orgs = await get('/api/organizations');
      const list = Array.isArray(orgs) ? orgs : [];
      const pick = list.find((x) => (x.capabilities || []).includes('chat')) || list[0];
      org = pick && pick.uuid;
    }
    if (!org) return null;
    const base = '/api/organizations/' + org + '/chat_conversations/' + m[1];
    let j = await get(base + '?tree=True&rendering_mode=messages&render_all_tools=true');
    if (!j || !Array.isArray(j.chat_messages)) j = await get(base);
    if (!j || !Array.isArray(j.chat_messages) || !j.chat_messages.length) return null;
    const all = j.chat_messages;
    const byId = new Map(all.map((x) => [x.uuid, x]));
    let chain = [];
    if (j.current_leaf_message_uuid && byId.has(j.current_leaf_message_uuid)) {
      for (let id = j.current_leaf_message_uuid, g = 0; id && byId.has(id) && g < 20000; id = byId.get(id).parent_message_uuid, g++) chain.unshift(byId.get(id));
    }
    // the chain must reach back to the first message; otherwise fall back to everything in order
    if (!chain.length || chain.length < all.length * 0.5) chain = all.slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0) || String(a.created_at).localeCompare(String(b.created_at)));
    const abs = (u) => (/^https?:/.test(u) ? u : location.origin + (u.startsWith('/') ? '' : '/') + u);
    const fileMd = (f) => {
      const u = f.preview_url || f.thumbnail_url || f.file_url || (f.preview_asset && f.preview_asset.url) || '';
      const nm = f.file_name || 'image';
      return u && (f.file_kind === 'image' || /^image\//.test(f.mime_type || '') || /\.(png|jpe?g|gif|webp)$/i.test(nm)) ? '![' + nm + '](' + abs(u) + ')' : '';
    };
    const short = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
    const out = [];
    for (const msg of chain) {
      const role = msg.sender === 'human' ? 'user' : msg.sender === 'assistant' ? 'assistant' : '';
      if (!role) continue;
      const parts = [];
      let think = '';
      const blocks = Array.isArray(msg.content) ? msg.content : [];
      for (const b of blocks) {
        if (!b) continue;
        if (b.type === 'text' && b.text) parts.push(b.text);
        else if (b.type === 'thinking' && b.thinking) think += (think ? '\n\n' : '') + b.thinking;
        else if (b.type === 'tool_use') {
          const i = b.input || {};
          const what = i.description || i.command || i.file_path || i.path || i.query || i.url || '';
          parts.push('> 🛠 ' + (b.name || 'tool') + (what ? ': ' + short(what, 200) : ''));
        }
      }
      let text = parts.join('\n\n').trim();
      if (!text && typeof msg.text === 'string') text = msg.text.trim();
      const imgs = [...(msg.files_v2 || []), ...(msg.files || [])].map(fileMd).filter(Boolean);
      const seen = new Set(); const uniq = imgs.filter((x) => (seen.has(x) ? false : seen.add(x)));
      const docs = (msg.attachments || []).map((a) => a && a.file_name ? '📎 ' + a.file_name : '').filter(Boolean);
      if (role === 'user') text = [...uniq, text, ...docs].filter(Boolean).join('\n\n');
      else text = [text, ...uniq].filter(Boolean).join('\n\n');
      if (role === 'assistant' && think.trim()) text = ':::thinking\n' + think.trim() + '\n:::\n\n' + text;
      text = text.trim();
      if (!text) continue;
      out.push({ i: out.length, role, markdown: text });
    }
    return out.length ? { messages: out, title: j.name } : null;
  }

  async function buildPayload(autoload, withMedia) {
    const adapter = CV.currentAdapter();
    if (!adapter) throw new Error('unsupported');
    const overrides = await getOverrides();
    const o = overrides[adapter.id] || {};
    let msgs = null, apiTitle = '', how = 'page';
    showBusy();
    try {
      if (adapter.id === 'chatgpt') {
        try { const a = await chatgptApi(); if (a) { msgs = a.messages; apiTitle = a.title || ''; how = 'conversation data'; } } catch { /* fall back to the page */ }
      }
      if (!msgs && adapter.id === 'claude') {
        try { const a = await claudeApi(); if (a) { msgs = a.messages; apiTitle = a.title || ''; how = 'conversation data'; } } catch { /* fall back to the page */ }
      }
      if (msgs) { /* from the API */ }
      else if (autoload) msgs = await crawl(adapter, overrides, o);
      else {
        const found = CV.findMessages(adapter, overrides);
        for (const m of found) await settleImages(m.el, 1200);
        msgs = found.length ? CV.findMessages(adapter, overrides).map((m, i) => ({ i, role: m.role, markdown: toMd(m, adapter, o, true) })) : null;
      }
      if (!msgs) {
        const found = CV.heuristicMessages();
        for (const m of found) await settleImages(m.el, 1200);
        msgs = found.map((m, i) => ({ i, role: m.role, markdown: toMd(m, adapter, o, false) }));
      }
      msgs = msgs.filter((m) => m.markdown).map((m, i) => ({ ...m, i }));
      { const dm = detectModel(); if (dm.model || dm.effort) msgs = msgs.map((m) => (m.role === 'assistant' ? { ...(dm.model && !m.model ? { model: dm.model } : {}), ...(dm.effort && !m.effort && m.effort !== '' && !m.model ? { effort: dm.effort } : {}), ...m } : m)); }
      const arts = collectArtifacts(adapter, overrides);
      arts.forEach((a) => msgs.push({ i: msgs.length, role: 'assistant', markdown: a }));
      const payload = {
        site: adapter.id,
        siteName: adapter.name,
        title: apiTitle || adapter.title() || 'Untitled chat',
        url: location.href,
        exportedAt: new Date().toISOString(),
        source: how,
        messages: msgs
      };
      if (withMedia !== false) {
        const mm = await collectMedia(msgs);
        payload.media = mm.media; payload.mediaFound = mm.total; payload.mediaSaved = mm.saved; payload.mediaFails = mm.fails;
      }
      return payload;
    } finally { hideBusy(); }
  }

  async function doExport(autoload, action) {
    const payload = await buildPayload(autoload, !(action && /^copy-/.test(action)));
    if (!payload.messages.length) return { ok: false, error: 'no-messages' };
    if (action) {
      // right-click menu: a one-off job, kept out of the Inbox
      payload.ctx = true; payload.action = action;
      if (/^copy-/.test(action)) payload.messages = payload.messages.map((m) => ({ ...m, markdown: CV.scrubUi(m.markdown) }));
    }
    return chrome.runtime.sendMessage({ type: 'open-export', payload });
  }

  // ---------- "Teach Archiv AI": click one of your messages and one AI reply ----------
  let picking = false;
  function startPick() {
    if (picking) return;
    picking = true;
    const adapter = CV.currentAdapter();
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;left:0;top:0;width:100%;pointer-events:none';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      .bar{position:fixed;top:14px;left:50%;transform:translateX(-50%);background:#1c1b2e;color:#fff;font:14px system-ui,sans-serif;padding:12px 16px;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.35);display:flex;gap:12px;align-items:center;pointer-events:auto}
      .bar b{color:#c4b5fd} button{font:inherit;border:0;border-radius:10px;padding:6px 12px;cursor:pointer;background:#6d4aff;color:#fff} button.x{background:#3a3858}
      .box{position:fixed;border:2px solid #8b5cf6;background:rgba(139,92,246,.14);border-radius:6px;pointer-events:none;display:none}
    </style><div class="box"></div><div class="bar"><span id="t"></span><button class="x" id="cancel">Cancel</button></div>`;
    document.documentElement.appendChild(host);
    const box = root.querySelector('.box'), label = root.getElementById ? root.getElementById('t') : root.querySelector('#t');
    let step = 'user', userEl = null;
    const say = (h) => { label.innerHTML = h; };
    say('Click <b>one of YOUR messages</b> in this chat');
    const target = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY); return el && !host.contains(el) ? el : null; };
    const move = (e) => {
      const el = target(e); if (!el) return;
      const r = el.getBoundingClientRect();
      Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    };
    const finish = () => {
      document.removeEventListener('mousemove', move, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', key, true);
      picking = false;
    };
    const key = (e) => { if (e.key === 'Escape') { finish(); host.remove(); } };
    const click = async (e) => {
      if (root.querySelector('.bar').contains(e.composedPath()[0])) return;
      const el = target(e); if (!el) return;
      e.preventDefault(); e.stopPropagation();
      if (step === 'user') {
        userEl = el; step = 'ai';
        say('Now click <b>one AI reply</b>');
        return;
      }
      const userSel = CV.deriveSelector(userEl, el);
      const aiSel = CV.deriveSelector(el, userEl);
      finish();
      if (!userSel || !aiSel) { say('Could not find a pattern. Try clicking the text itself, not the page background.'); setTimeout(() => host.remove(), 4500); return; }
      const { selectorOverrides } = await chrome.storage.sync.get('selectorOverrides');
      const all = selectorOverrides || {};
      all[adapter.id] = { user: userSel, assistant: aiSel };
      await chrome.storage.sync.set({ selectorOverrides: all });
      const n = CV.findMessages(adapter, all).length;
      label.innerHTML = `Saved. Found <b>${n}</b> messages.`;
      const go = document.createElement('button'); go.textContent = 'Export now';
      go.onclick = () => { host.remove(); doExport(true); };
      root.querySelector('.bar').insertBefore(go, root.querySelector('#cancel'));
    };
    root.querySelector('#cancel').onclick = () => { finish(); host.remove(); };
    document.addEventListener('mousemove', move, true);
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', key, true);
  }


  // ---------- token + context meter (works on every page the content script runs on) ----------
  function pageModelText() {
    const out = [document.title];
    try {
      const els = document.querySelectorAll('button,[role="combobox"],[aria-haspopup],[data-testid*="model" i],[class*="model" i],header h1,header h2,header span');
      let n = 0;
      for (const el of els) {
        if (++n > 500) break;
        const t = (el.innerText || el.textContent || '').trim();
        if (t.length >= 2 && t.length <= 48) out.push(t);
      }
    } catch { /* ignore */ }
    return out.join(' | ');
  }

  // The model and thinking level picked in the page (used when the site's own data does not name them)
  function detectModel() {
    try {
      const t = pageModelText();
      const mm = /\b(GPT[- ]?\d(?:\.\d)?(?:o)?(?:[- ](?:mini|nano|pro|turbo|codex))?|o[134](?:[- ](?:mini|pro))?|Claude[- ](?:Opus|Sonnet|Haiku)(?:[- ]\d(?:[.-]\d)?)?|(?:Opus|Sonnet|Haiku)[- ]\d(?:[.-]\d)?|Gemini[- ]\d(?:\.\d)?(?:[- ](?:Pro|Flash|Ultra|Flash[- ]Lite))?|Grok[- ]?\d(?:\.\d)?|DeepSeek[- ](?:V\d(?:\.\d)?|R\d)|Llama[- ]?\d(?:\.\d)?|Mistral[- ]\w+|Qwen ?\d?(?:\.\d)?(?:[- ]\w+)?|Sonar(?:[- ]\w+)?|Kimi[- ]?K?\d(?:\.\d)?)\b/i.exec(t);
      const ef = /\b(extended thinking|extended|think(?:ing)? longer|deep think(?:ing)?|thinking|reasoning|instant|fast)\b/i.exec(t);
      return { model: mm ? mm[1].replace(/\s+/g, ' ') : '', effort: ef ? ef[1].replace(/^./, (c) => c.toUpperCase()) : '' };
    } catch { return { model: '', effort: '' }; }
  }

  // ChatGPT and Claude unload far-off turns from the page: count the whole conversation from their own data (cached)
  let fullMemo = { key: '', at: 0, msgs: null };
  async function fullTexts(adapter) {
    const key = location.pathname;
    if (fullMemo.key === key && Date.now() - fullMemo.at < 60000) return fullMemo.msgs;
    fullMemo = { key, at: Date.now(), msgs: null };
    try {
      if (adapter.id === 'chatgpt') {
        const m = /\/c\/([0-9a-f-]{36})/i.exec(location.pathname); if (!m) return null;
        const H = await chatgptAuth(); if (!H) return null;
        const r = await fetch('/backend-api/conversation/' + m[1], { headers: H, credentials: 'include' }); if (!r.ok) return null;
        const j = await r.json(); const map = j.mapping || {}; const chain = [];
        for (let id = j.current_node, g = 0; id && map[id] && g < 5000; id = map[id].parent, g++) chain.unshift(map[id]);
        const msgs = [];
        for (const n of chain) {
          const ms = n.message; const role = ms && ms.author && ms.author.role; const c = (ms && ms.content) || {};
          if (role !== 'user' && role !== 'assistant') continue;
          const t = c.content_type === 'code' ? c.text || '' : Array.isArray(c.parts) ? c.parts.filter((x) => typeof x === 'string').join('\n') : typeof c.text === 'string' ? c.text : '';
          const fb = ms.metadata && Object.keys(ms.metadata).filter((k) => /^model_dil_v/.test(k)).map((k) => (ms.metadata[k].source || {}).fallbackMarkdown || '').join('\n');
          const text = String(t + (fb ? '\n' + fb : '')).replace(/[\ue200-\ue202]/g, '');
          if (text.trim()) msgs.push({ role, text });
        }
        fullMemo.msgs = msgs.length ? msgs : null;
      }
    } catch { /* page data is used instead */ }
    return fullMemo.msgs;
  }

  async function readMeter() {
    const adapter = CV.currentAdapter();
    if (!adapter) return null;
    const overrides = await getOverrides();
    let found = CV.findMessages(adapter, overrides);
    if (!found.length) found = CV.heuristicMessages();
    let msgs = found.map((m) => ({ role: m.role, text: m.el.innerText || m.el.textContent || '' }));
    const full = await fullTexts(adapter);
    if (full && full.reduce((n, m) => n + m.text.length, 0) > msgs.reduce((n, m) => n + m.text.length, 0)) msgs = full;
    const cfg = await chrome.storage.sync.get(['meterLimits', 'meterDefault']);
    const userSite = (cfg.meterLimits || {})[adapter.id] || 0;
    const reg = (CV.REGISTRY || []).find((e) => e.id === adapter.id);
    const w = CV.resolveWindow({ siteId: adapter.id, modelText: pageModelText(), userSite, userDefault: cfg.meterDefault || 0, cat: reg && reg.cat });
    const chars = msgs.reduce((n, m) => n + m.text.length, 0);
    const words = msgs.reduce((n, m) => n + (m.text.trim() ? m.text.trim().split(/\s+/).length : 0), 0);
    return { site: adapter.id, siteName: adapter.name, ...CV.meterStats(msgs, w.window), chars, words, source: w.source, model: w.label, userSite };
  }

  let meterUI = null;
  function mountMeter() {
    if (meterUI) return meterUI;
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;right:18px;bottom:148px;z-index:2147483645;display:none';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      *{box-sizing:border-box} .chip{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:8px;background:#1c1b2e;color:#fff;font:600 12px system-ui,sans-serif;padding:5px 12px 5px 5px;border-radius:99px;box-shadow:0 8px 24px rgba(20,10,60,.35),0 0 0 1px rgba(255,255,255,.12)}
      .chip:focus-visible{outline:2px solid #a78bfa;outline-offset:2px}
      .ring{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c,#34d399) calc(var(--p,0)*1%),rgba(255,255,255,.18) 0)}
      .ring::after{content:"";width:18px;height:18px;border-radius:50%;background:#1c1b2e}
      .pn{position:absolute;right:0;bottom:44px;width:268px;background:#1c1b2e;color:#fff;border-radius:16px;padding:14px;font:12px/1.45 system-ui,sans-serif;box-shadow:0 16px 48px rgba(20,10,60,.5),0 0 0 1px rgba(255,255,255,.12);display:none}
      .pn.open{display:block} h4{margin:0 0 2px;font-size:11px;letter-spacing:.06em;color:#c4b5fd;text-transform:uppercase}
      .big{font-size:22px;font-weight:800;letter-spacing:-.02em} .big small{font-size:12px;font-weight:600;opacity:.7}
      .bar{height:8px;border-radius:9px;background:rgba(255,255,255,.14);overflow:hidden;margin:8px 0} .bar i{display:block;height:100%;width:0;border-radius:9px;background:var(--c,#34d399);transition:width .4s}
      .r{display:flex;justify-content:space-between;padding:3px 0;opacity:.9} .r b{font-weight:700}
      select{font:inherit;width:100%;margin-top:6px;background:#2a2850;color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:9px;padding:5px 8px}
      .src{opacity:.65;font-size:11px;margin-top:4px} .note{opacity:.55;font-size:10.5px;margin-top:8px}
      .acts{display:flex;gap:6px;margin-top:10px} .acts button{all:unset;cursor:pointer;flex:1;text-align:center;padding:6px;border-radius:9px;background:#2a2850;font-weight:600;font-size:11px} .acts button:hover{background:#3a3768}
      .mut{opacity:.6;font-size:11px}
      input{font:inherit;font-size:11px;width:64px;background:#2a2850;color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:8px;padding:2px 6px}
      .warn{margin-top:8px;padding:6px 8px;border-radius:9px;background:rgba(248,113,113,.18);color:#fecaca;display:none} .warn.on{display:block}
    </style><div class="pn" id="pn"><h4>Context used</h4><div class="big"><span id="big"></span> <small id="of"></small></div><div class="bar"><i id="fill"></i></div>
      <div class="r"><span>Your messages</span><b id="you"></b></div><div class="r"><span>AI replies</span><b id="ai"></b></div><div class="r"><span>Messages</span><b id="cnt"></b></div><div class="r"><span>Content length</span><b id="len"></b></div><div class="r"><span>AI tool</span><b id="tool"></b></div><div class="r"><span>Room left</span><b id="left"></b></div>
      <div class="warn" id="warn">Getting full. Start a new chat soon, or summarize this one first.</div>
      <label class="src" id="src" style="display:block"></label><select id="win" aria-label="Context window size"></select>
      <div class="note">Estimate (about ±15%). The AI's own count can differ, and chat apps may cap below the model limit. Pick a size if this one looks wrong.</div>
      <div class="acts"><button id="off">Hide on this site</button><button id="close">Close</button></div></div>
      <button class="chip" id="chip" aria-label="Token and context meter" aria-expanded="false"><span class="ring" id="ring"></span><span id="lbl">…</span></button>`;
    const $ = (id) => root.getElementById ? root.getElementById(id) : root.querySelector('#' + id);
    const sel = $('win');
    CV.WINDOW_CHOICES.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = v ? l + ' tokens' : 'Auto (detect)'; sel.append(o); });
    document.documentElement.appendChild(host);
    const ui = meterUI = { host, root, $, last: null, forced: false };
    const toggle = (open) => { $('pn').classList.toggle('open', open); $('chip').setAttribute('aria-expanded', String(open)); };
    $('chip').onclick = () => toggle(!$('pn').classList.contains('open'));
    $('close').onclick = () => toggle(false);
    sel.onchange = async () => {
      const { meterLimits } = await chrome.storage.sync.get('meterLimits');
      const all = meterLimits || {};
      if (+sel.value) all[ui.last.site] = +sel.value; else delete all[ui.last.site];
      await chrome.storage.sync.set({ meterLimits: all });
      updateMeter();
    };
    $('off').onclick = async () => {
      const { meterOff } = await chrome.storage.sync.get('meterOff');
      const all = meterOff || {}; all[ui.last.site] = true;
      await chrome.storage.sync.set({ meterOff: all });
      host.style.display = 'none'; ui.hidden = true;
    };
    return ui;
  }

  async function updateMeter() {
    const ui = meterUI; if (!ui) return;
    let d = null;
    try { d = await readMeter(); } catch { return; }
    if (!d) { ui.host.style.display = 'none'; return; }
    ui.last = d; ui.host.style.display = ui.hidden ? 'none' : 'block';
    const c = { green: '#34d399', amber: '#fbbf24', red: '#f87171' }[d.level];
    ui.host.style.setProperty('--c', c);
    const r = ui.root, $ = ui.$, K = CV.compactNum;
    $('ring').style.cssText = `--p:${Math.min(100, d.pct)};--c:${c}`;
    $('fill').style.cssText = `width:${Math.min(100, d.pct)}%;--c:${c}`;
    $('lbl').textContent = `${K(d.total)} / ${K(d.window)} · ${K(d.chars)} ch`;
    $('chip').title = `${d.siteName}: ~${d.total.toLocaleString()} of ${d.window.toLocaleString()} tokens · ${d.chars.toLocaleString()} characters · ${d.words.toLocaleString()} words`;
    $('len').textContent = `${d.chars.toLocaleString()} chars · ${d.words.toLocaleString()} words`;
    $('tool').textContent = d.siteName + (d.model && d.model.toLowerCase() !== d.siteName.toLowerCase() ? ' · ' + d.model : '') + ' (auto-detected)';
    $('big').textContent = '~' + K(d.total); $('of').textContent = `of ${K(d.window)} tokens · ${d.pct < 1 ? '<1' : Math.round(d.pct)}%`;
    $('you').textContent = '~' + K(d.you); $('ai').textContent = '~' + K(d.ai); $('cnt').textContent = d.count;
    $('left').textContent = `~${K(d.left)} (about ${d.turnsLeft} more ${d.turnsLeft === 1 ? 'exchange' : 'exchanges'})`;
    $('warn').classList.toggle('on', d.level !== 'green');
    $('src').textContent = d.source + (d.model ? ': ' + d.model : '') + ` · ${K(d.window)}`;
    const wsel = $('win');
    [...wsel.options].forEach((o) => { if (o.dataset.custom) o.remove(); });
    if (d.userSite && !CV.WINDOW_CHOICES.some((x) => x[0] === d.userSite)) { const o = document.createElement('option'); o.value = d.userSite; o.dataset.custom = '1'; o.textContent = K(d.userSite) + ' tokens (custom)'; wsel.append(o); }
    wsel.value = String(d.userSite || 0);
  }

  let meterTimer = null, meterWatching = false;
  function watchMeter() {
    if (meterWatching) return; meterWatching = true;
    const kick = () => { if (!meterTimer) meterTimer = setTimeout(() => { meterTimer = null; if (!document.hidden && meterUI && !meterUI.hidden) updateMeter(); }, 2000); };
    new MutationObserver(kick).observe(document.body, { childList: true, subtree: true, characterData: true });
    document.addEventListener('visibilitychange', kick);
  }
  /** Show the meter on this page now (any site). */
  async function showMeter() {
    const ui = mountMeter(); ui.hidden = false; watchMeter();
    const { meterOff } = await chrome.storage.sync.get('meterOff');
    const a = CV.currentAdapter();
    if (meterOff && a && meterOff[a.id]) { delete meterOff[a.id]; await chrome.storage.sync.set({ meterOff }); }
    await updateMeter();
    return { ok: !!ui.last };
  }
  async function initMeter() {
    try {
      if (!CV.isKnownSite()) return;                       // other pages: on demand from the popup
      const cfg = await chrome.storage.sync.get(['meter', 'meterOff', 'hiddenSites']);
      const a = CV.currentAdapter();
      if ((cfg.hiddenSites || []).includes(a.id)) return;
      if (cfg.meter === false || (cfg.meterOff || {})[a.id]) return;
      mountMeter(); watchMeter(); updateMeter();
      // pages re-render after a refresh and can drop injected nodes: put the chip back and keep it fresh
      setInterval(() => { try { if (meterUI && !meterUI.hidden) { if (!meterUI.host.isConnected) document.documentElement.appendChild(meterUI.host); if (!document.hidden) updateMeter(); } } catch { /* ignore */ } }, 3000);
      chrome.storage.onChanged.addListener((ch) => { if (ch.meter && meterUI) { meterUI.hidden = ch.meter.newValue === false; meterUI.host.style.display = meterUI.hidden ? 'none' : (meterUI.last ? 'block' : 'none'); } });
    } catch { /* extension context gone */ }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'pick') { startPick(); sendResponse({ ok: true }); return false; }
    if (msg.type === 'scan') { scan().then(sendResponse); return true; }
    if (msg.type === 'meter') { readMeter().then(sendResponse).catch(() => sendResponse(null)); return true; }
    if (msg.type === 'meter-show') { showMeter().then(sendResponse).catch(() => sendResponse({ ok: false })); return true; }
    if (msg.type === 'export') {
      doExport(msg.autoload !== false, msg.action).then(sendResponse).catch((e) => sendResponse({ ok: false, error: String(e) }));
      return true;
    }
    return false;
  });

  // ---------- small in-page Export button (known sites only, can be switched off) ----------
  async function initFloat() {
    try {
      if (!CV.isKnownSite()) return;
      const { floatBtn, hiddenSites } = await chrome.storage.sync.get(['floatBtn', 'hiddenSites']);
      if (floatBtn === false) return;
      const ca = CV.currentAdapter();
      if (ca && (hiddenSites || []).includes(ca.id)) return;
      const host = document.createElement('div');
      host.style.cssText = 'all:initial;position:fixed;right:18px;bottom:96px;z-index:2147483646;display:none';
      const root = host.attachShadow({ mode: 'closed' });
      root.innerHTML = `<style>
        button{all:unset;cursor:pointer;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:#fff;color:#6d4aff;box-shadow:0 8px 24px rgba(109,74,255,.45),0 0 0 1px rgba(109,74,255,.18);font:700 11px system-ui,sans-serif;transition:transform .12s}
        button:hover{transform:scale(1.08)} button:focus-visible{outline:2px solid #fff;outline-offset:2px}
        img{width:28px;height:28px;object-fit:contain;display:block}
      </style><button title="Export this chat with Archiv AI" aria-label="Export this chat with Archiv AI"><img alt="" src="data:image/png;base64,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"></button>`;
      root.querySelector('button').onclick = async () => {
        const b = root.querySelector('button'); b.style.opacity = '.6';
        try { await doExport(true); } finally { b.style.opacity = ''; }
      };
      document.documentElement.appendChild(host);
      let timer = null;
      const refresh = async () => {
        timer = null;
        try { const info = await scan(); host.style.display = 'block'; host.style.opacity = info.count > 0 ? '1' : '.55'; host.title = info.count > 0 ? '' : 'Open a chat to export it'; } catch { host.style.display = 'block'; }
      };
      // stays on screen after a refresh: re-attach if the page dropped it, and re-check now and then
      setInterval(() => { if (!host.isConnected) document.documentElement.appendChild(host); refresh(); }, 3000);
      window.addEventListener('pageshow', () => { if (!host.isConnected) document.documentElement.appendChild(host); refresh(); });
      new MutationObserver(() => { if (!timer) timer = setTimeout(refresh, 1500); }).observe(document.body, { childList: true, subtree: true });
      refresh();
    } catch { /* extension context gone (reloaded): do nothing */ }
  }
  initFloat();
  initMeter();
})();
