// DOM -> Markdown. No dependencies. Handles headings, lists (nested), code
// fences, tables, links, images, blockquotes and KaTeX math.
globalThis.CV = globalThis.CV || {};

// Page furniture that is not part of the chat: copy-button labels, toasts, live regions, tooltips.
const UI_ROLES = new Set(['button', 'status', 'alert', 'tooltip', 'toolbar', 'menu', 'menubar', 'dialog', 'alertdialog']);
const UI_CLASS = /(^|[\s_-])(toast|snackbar|tooltip|sr-only|visually-hidden|copy-?(btn|button|code)|notification)([\s_-]|$)/i;
function isUiChrome(n) {
  const role = n.getAttribute && n.getAttribute('role');
  if (role && UI_ROLES.has(role.toLowerCase())) return true;
  const live = n.getAttribute && n.getAttribute('aria-live');
  if (live && live !== 'off') return true;
  const tid = (n.getAttribute && n.getAttribute('data-testid')) || '';
  if (/toast|copy-turn|copy-button|snackbar/i.test(tid)) return true;
  const cls = typeof n.className === 'string' ? n.className : '';
  return !!cls && UI_CLASS.test(cls);
}

// A site's "Thinking / Reasoning / Thought for 12s" block (best effort: only where the page exposes it).
const THINK_CLASS = /(^|[\s_-])(thinking|reasoning|thoughts?|chain-?of-?thought)([\s_-]|$)/i;
const THINK_SUM = /^\s*(thought for|thinking|reasoning|thought process|show thinking|deep ?think)/i;
function isThinking(n) {
  const tid = (n.getAttribute && n.getAttribute('data-testid')) || '';
  const cls = typeof n.className === 'string' ? n.className : '';
  if ((tid && THINK_CLASS.test(tid)) || (cls && THINK_CLASS.test(cls))) return !/(dots|loader|spinner|indicator|toggle|button)/i.test(tid + ' ' + cls);
  if (n.tagName === 'DETAILS') { const s = n.querySelector('summary'); return !!(s && THINK_SUM.test(s.textContent || '')); }
  return false;
}


// ---- media helpers -------------------------------------------------------------------------
// Pick the best URL of an <img>: live currentSrc, then src, lazy-load attributes, then the widest srcset entry.
const LAZY_ATTRS = ['data-src', 'data-lazy-src', 'data-original', 'data-full-src', 'data-url', 'data-image-url'];
function bestSrcset(v) {
  let best = '', bw = -1;
  String(v || '').split(',').forEach((part) => {
    const [u, d] = part.trim().split(/\s+/);
    if (!u) return;
    const w = parseFloat(d) || 1;
    if (w >= bw) { bw = w; best = u; }
  });
  return best;
}
function imgSrc(n) {
  let src = n.currentSrc || n.getAttribute('src') || n.src || '';
  if (!src || /^data:image\/(gif|svg\+xml);base64,R0lGOD/i.test(src) || /^data:image\/gif;base64,R0lGODlhAQABA/.test(src)) src = '';
  if (!src) for (const a of LAZY_ATTRS) { const v = n.getAttribute(a); if (v) { src = v; break; } }
  if (!src) src = bestSrcset(n.getAttribute('srcset') || n.getAttribute('data-srcset'));
  if (!src) { const pic = n.closest && n.closest('picture'); const so = pic && pic.querySelector('source[srcset]'); if (so) src = bestSrcset(so.getAttribute('srcset')); }
  if (!src) return '';
  try { return new URL(src, document.baseURI).href; } catch { return src; }
}
// Tiny glyphs (emoji, favicons, avatars, icons) are page furniture, not content.
function sizable(n) {
  let w = n.naturalWidth || 0, h = n.naturalHeight || 0;
  const r = n.getBoundingClientRect ? n.getBoundingClientRect() : { width: 0, height: 0 };
  w = Math.max(w, r.width || 0); h = Math.max(h, r.height || 0);
  if (!w && !h) return true; // not laid out yet (lazy): keep
  return !(w < 40 && h < 40);
}
function altOf(n) { return (n.getAttribute('alt') || n.getAttribute('aria-label') || n.getAttribute('title') || '').replace(/[\[\]\n]+/g, ' ').trim(); }
function mdSafe(u) { return u.replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20'); }
function canvasUri(c) {
  try {
    if (!c.width || !c.height || (c.width < 60 && c.height < 60)) return '';
    const u = c.toDataURL('image/png');
    return u && u.length > 200 ? u : '';
  } catch { return ''; } // tainted canvas
}
function svgUri(s) {
  try {
    const r = s.getBoundingClientRect();
    if (r.width < 120 || r.height < 80) return '';
    const c = s.cloneNode(true);
    if (!c.getAttribute('xmlns')) c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    if (!c.getAttribute('width')) c.setAttribute('width', Math.round(r.width));
    if (!c.getAttribute('height')) c.setAttribute('height', Math.round(r.height));
    const xml = new XMLSerializer().serializeToString(c);
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(xml)));
  } catch { return ''; }
}
function bgImage(n) {
  const st = n.getAttribute && n.getAttribute('style');
  if (!st || !/url\(/i.test(st)) return '';
  try {
    const m = /url\(["']?([^"')]+)["']?\)/i.exec(getComputedStyle(n).backgroundImage || '');
    if (!m) return '';
    const r = n.getBoundingClientRect();
    if (r.width < 60 && r.height < 60) return '';
    return new URL(m[1], document.baseURI).href;
  } catch { return ''; }
}

CV.toMarkdown = function (root) {
  const seen = new Set();
  const pic = (alt, src) => {
    if (!src || seen.has(src)) return '';
    seen.add(src);
    return '![' + alt + '](' + (src.startsWith('data:') ? src : mdSafe(src)) + ')';
  };
  // Images that sit inside a <button>/role=button wrapper (Gemini, ChatGPT, Claude uploads): keep them, drop the chrome.
  function mediaIn(n) {
    const out = [];
    n.querySelectorAll('img, picture img, canvas, video[poster]').forEach((m) => {
      const t = m.tagName.toLowerCase();
      if (t === 'img') { if (sizable(m)) out.push(pic(altOf(m), imgSrc(m))); }
      else if (t === 'canvas') out.push(pic('canvas', canvasUri(m)));
      else out.push(pic('video', m.getAttribute('poster')));
    });
    return out.filter(Boolean).length ? '\n\n' + out.filter(Boolean).join('\n\n') + '\n\n' : '';
  }

  const SKIP = new Set(['script', 'style', 'button', 'svg', 'noscript', 'textarea', 'input', 'select', 'canvas', 'video', 'audio', 'iframe', 'nav']);
  const BLOCK = new Set(['div', 'section', 'article', 'main', 'header', 'footer', 'aside', 'figure', 'figcaption', 'details', 'summary', 'dl', 'dt', 'dd']);

  const kids = (n, st) => Array.from(n.childNodes).map((c) => walk(c, st)).join('');

  function fenceFor(text) {
    let len = 3;
    const runs = text.match(/`+/g) || [];
    runs.forEach((r) => { if (r.length >= len) len = r.length + 1; });
    return '`'.repeat(len);
  }

  function walk(n, st) {
    if (n.nodeType === 3) return st.pre ? n.nodeValue : n.nodeValue.replace(/\s+/g, ' ');
    if (n.nodeType !== 1) return '';
    const tag = n.tagName.toLowerCase();
    if (SKIP.has(tag)) {
      if (tag === 'button') return mediaIn(n);
      if (tag === 'canvas') { const u = pic('chart', canvasUri(n)); return u ? '\n\n' + u + '\n\n' : ''; }
      if (tag === 'svg') { if (n.closest('button,[role=button]')) return ''; const u = pic('figure', svgUri(n)); return u ? '\n\n' + u + '\n\n' : ''; }
      if (tag === 'video' || tag === 'audio') {
        const poster = tag === 'video' && n.getAttribute('poster');
        const src = n.currentSrc || n.getAttribute('src') || (n.querySelector('source') && n.querySelector('source').src) || '';
        const label = tag === 'video' ? 'Video' : 'Audio';
        const p = poster ? pic(label, new URL(poster, document.baseURI).href) : '';
        const l = src && /^https?:/i.test(src) ? '[' + label + '](' + mdSafe(src) + ')' : '';
        return p || l ? '\n\n' + [p, l].filter(Boolean).join('\n\n') + '\n\n' : '';
      }
      return '';
    }

    // KaTeX: take the TeX source from the MathML annotation, skip the visual copy
    if (n.classList && n.classList.contains('katex')) {
      const ann = n.querySelector('annotation[encoding="application/x-tex"]');
      if (ann) {
        const tex = ann.textContent.trim();
        return n.closest('.katex-display') ? '\n\n$$' + tex + '$$\n\n' : '$' + tex + '$';
      }
    }
    if (n.hidden || (n.style && n.style.display === 'none')) return '';
    if (n.classList && n.classList.contains('sr-only')) return '';
    if (isUiChrome(n)) {
      const role = (n.getAttribute && n.getAttribute('role') || '').toLowerCase();
      return role === 'button' ? mediaIn(n) : '';
    }
    if (isThinking(n)) {
      const inner = kids(n, st).replace(/\n{3,}/g, '\n\n').trim();
      return inner ? '\n\n:::thinking\n' + inner + '\n:::\n\n' : '';
    }

    switch (tag) {
      case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': {
        const t = kids(n, st).trim();
        return t ? '\n\n' + '#'.repeat(+tag[1]) + ' ' + t + '\n\n' : '';
      }
      case 'p': {
        const t = kids(n, st).trim();
        return t ? '\n\n' + t + '\n\n' : '';
      }
      case 'br': return '\n';
      case 'hr': return '\n\n---\n\n';
      case 'strong': case 'b': {
        const t = kids(n, st).trim();
        return t ? '**' + t + '**' : '';
      }
      case 'em': case 'i': {
        const t = kids(n, st).trim();
        return t ? '*' + t + '*' : '';
      }
      case 'del': case 's': return kids(n, st);
      case 'code': {
        const t = n.textContent;
        if (!t) return '';
        if (t.includes('`')) return '`` ' + t + ' ``';
        return '`' + t + '`';
      }
      case 'pre': {
        const codeEl = n.querySelector('code') || n;
        const text = codeEl.textContent.replace(/\n$/, '');
        let lang = '';
        const m = (codeEl.className || '').match(/language-([\w+#.-]+)/);
        if (m) lang = m[1];
        const f = fenceFor(text);
        return '\n\n' + f + lang + '\n' + text + '\n' + f + '\n\n';
      }
      case 'a': {
        const t = kids(n, st).trim();
        const href = n.href || n.getAttribute('href') || '';
        if (!t) return '';
        if (!/^https?:|^mailto:/i.test(href)) return t;
        return '[' + t + '](' + href + ')';
      }
      case 'img': {
        if (!sizable(n)) return '';
        const out = pic(altOf(n), imgSrc(n));
        return out ? '\n\n' + out + '\n\n' : '';
      }
      case 'ul': case 'ol': {
        const ordered = tag === 'ol';
        let idx = ordered ? parseInt(n.getAttribute('start') || '1', 10) : 0;
        const items = [];
        Array.from(n.children).forEach((li) => {
          if (li.tagName.toLowerCase() !== 'li') return;
          let c = kids(li, st).trim();
          if (!c.includes('```')) c = c.replace(/\n{2,}/g, '\n');
          const marker = ordered ? idx++ + '. ' : '- ';
          const pad = ' '.repeat(marker.length);
          items.push(marker + c.split('\n').join('\n' + pad));
        });
        return '\n\n' + items.join('\n') + '\n\n';
      }
      case 'blockquote': {
        const t = kids(n, st).trim();
        return t ? '\n\n' + t.split('\n').map((l) => '> ' + l).join('\n') + '\n\n' : '';
      }
      case 'table': {
        const rows = Array.from(n.querySelectorAll('tr')).map((tr) =>
          Array.from(tr.children)
            .filter((c) => /^(td|th)$/i.test(c.tagName))
            .map((c) => kids(c, st).trim().replace(/\n+/g, ' <br> ').replace(/\|/g, '\\|'))
        ).filter((r) => r.length);
        if (!rows.length) return '';
        const cols = Math.max(...rows.map((r) => r.length));
        const pad = (r) => { while (r.length < cols) r.push(''); return r; };
        const line = (r) => '| ' + pad(r).join(' | ') + ' |';
        const out = [line(rows[0]), '| ' + Array(cols).fill('---').join(' | ') + ' |'];
        rows.slice(1).forEach((r) => out.push(line(r)));
        return '\n\n' + out.join('\n') + '\n\n';
      }
      default: {
        const bg = bgImage(n);
        if (bg && !(n.textContent || '').trim()) { const o = pic('image', bg); if (o) return '\n\n' + o + '\n\n'; }
        return BLOCK.has(tag) ? '\n' + kids(n, st) + '\n' : kids(n, st);
      }
    }
  }

  return CV.scrubUi(collapse(walk(root, {})));
};

// Collapse blank-line runs and trim line-end spaces OUTSIDE code fences.
function collapse(md) {
  const lines = md.split('\n');
  const out = [];
  let inFence = false, fenceLen = 0, blank = 0;
  for (const raw of lines) {
    const m = raw.match(/^(`{3,})/);
    if (!inFence && m) { inFence = true; fenceLen = m[1].length; blank = 0; out.push(raw); continue; }
    if (inFence) {
      if (m && m[1].length >= fenceLen && raw.trim() === m[1]) inFence = false;
      out.push(raw);
      continue;
    }
    const line = raw.replace(/[ \t]+$/, '');
    if (line === '') { blank++; if (blank <= 1) out.push(line); } else { blank = 0; out.push(line); }
  }
  return out.join('\n').trim();
}

// Safety net for text that still carries copy-button feedback ("Copied to clipboard", "Failed to copy
// to clipboard. Try again later.", "CopiedFailed to copyCopy"). Drops lines made up only of those
// phrases; never touches text inside code fences. Also used on chats saved by older versions.
const UI_NOISE = /(copied to clipboard|failed to copy to clipboard|failed to copy|try again later|copy to clipboard|copy code|copied|copy)[\s.!]*/gi;
CV.scrubUi = function (md) {
  if (!md) return md;
  let inFence = false, fenceLen = 0;
  return md.split('\n').filter((raw) => {
    const m = raw.match(/^(`{3,})/);
    if (!inFence && m) { inFence = true; fenceLen = m[1].length; return true; }
    if (inFence) { if (m && m[1].length >= fenceLen && raw.trim() === m[1]) inFence = false; return true; }
    const t = raw.trim();
    return !(t && t.replace(UI_NOISE, '').trim() === '');
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
};
