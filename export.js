import { parseBlocks, applyThinking } from './lib/markdown.js';
import { redact } from './lib/redact.js';
import {
  FONTS, THEMES, DEFAULT_STYLE, palette, esc, pickMessages, toMarkdownDoc, toTextDoc, toJsonDoc, toHtmlDoc,
  blocksHtml, migrateSettings, roleName, modelLabel, localTs, makeFilename, stats, EXPORT_DEFAULTS, PAGE_SIZES, FILENAME_FORMATS, letterAvatar
} from './lib/render.js';
import { toDocxBlob } from './lib/docx.js';
import { toPngBlobs } from './lib/image.js';
import { zip } from './lib/zip.js';
import { saveOrMerge, getChat } from './lib/db.js';
import { suggestTags } from './lib/topics.js';
import { chatKey, compareChats } from './lib/identity.js';
import { getAll } from './lib/db.js';
import { iconDataUri } from './lib/avatar.js';
import { initI18n } from './lib/i18n.js';
import { mountSidebar, renderSidebar } from './sidebar.js';
import { conversationToNotion, sendToNotion, createChatDatabase, chatProps } from './lib/notion.js';
import { toObsidianDoc, obsidianUri, safeNoteName } from './lib/obsidian.js';
import { getNotion, setNotion, ensureNotionAccess } from './lib/notion-store.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

const DEFAULTS = {
  format: 'pdf', keep: 'both', ...DEFAULT_STYLE,
  rSecrets: true, rEmails: false, rPhones: false,
  filename: '',
  obStyle: 'callouts', obVault: '', obFolder: 'AI Chats'
};

let conv = null;
let settings = { ...DEFAULTS };
let selected = new Set();
let lastClicked = null;

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}

async function loadSettings() {
  try {
    const { settings: s } = await chrome.storage.sync.get('settings');
    const mig = migrateSettings(s);
    if (s && mig !== s) chrome.storage.sync.set({ settings: mig }).catch(() => {});
    settings = { ...DEFAULTS, ...(mig || {}) };
    if (settings.filename === '{site} - {title} - {date}') settings.filename = '';   // old default: use the filename format from Settings
  } catch { /* defaults */ }
}
const persist = () => chrome.storage.sync.set({ settings }).catch(() => {});

async function loadConversation() {
  const libId = params.get('lib');
  if (libId) {
    const rec = await getChat(libId);
    return rec ? { ...rec, exportedAt: new Date().toISOString() } : null;
  }
  const id = params.get('id');
  if (!id) return null;
  const key = 'pending:' + id;
  const got = await chrome.storage.local.get(key);
  return got[key] || null;
}

function redactOpts() { return { secrets: settings.rSecrets, emails: settings.rEmails, phones: settings.rPhones }; }

/** messages after include filter, selection and redaction */
function currentView(embed = true) {
  const opts = redactOpts();
  const hits = {};
  const msgs = pickMessages(conv, settings.keep, selected).map((m) => {
    if (m.role === 'section') return m;
    const r = redact(globalThis.CV.scrubUi(m.markdown), opts);
    Object.entries(r.hits).forEach(([k, v]) => { hits[k] = (hits[k] || 0) + v; });
    return { ...m, markdown: embed ? embedMedia(r.text) : r.text };
  });
  // drop section headings that have no messages under them
  const clean = msgs.filter((m, k) => m.role !== 'section' || (msgs[k + 1] && msgs[k + 1].role !== 'section'));
  return { msgs: clean, hits };
}

let aiAvatar = null;
const SIZES = [['Small', 9], ['Medium', 11], ['Large', 14]];
const snippet = (md) => String(md || '').replace(/:::thinking[\s\S]*?\n:::/g, '').replace(/:::file ([^\n|]*)[^\n]*/g, '📎 $1').replace(/:::gallery|\n:::(?=\n|$)/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '🖼').replace(/```[a-z]*\n?/gi, '').replace(/[#>*_`|\[\]]+/g, '').replace(/\s+/g, ' ').trim();
const avatarFor = (m) => (m.role === 'user' ? letterAvatar('Y', '#4f46e5') : (aiAvatar || letterAvatar(((m.siteName || conv.siteName || 'AI')[0] || 'A').toUpperCase(), '#10b981')));

function renderPreview() {
  const p = palette(settings);
  const box = $('preview');
  const keepTop = box.scrollTop;
  box.style.cssText = `font-family:${FONTS[settings.font] || FONTS['Segoe UI']};font-size:${Number(settings.size) || 11}pt;color:${p.fg};background:${p.bg};` +
    `--pv-fg:${p.fg};--pv-muted:${p.muted};--pv-line:${p.line};--pv-code:${p.code};--pv-inline:${p.inline};--pv-user:${p.user};--pv-ai:${p.ai};--pv-link:${p.link}`;
  const opts = redactOpts();
  const when = (settings.showTime === false ? conv.exportedAt.slice(0, 10) : conv.exportedAt.slice(0, 16).replace('T', ' '));
  const head = `<h1 class="doc">${esc(conv.title)}</h1>` + (settings.header ? `<p class="meta">Exported from ${esc(conv.siteName)} on ${esc(when)}</p>` : '');
  const visible = conv.messages.filter((m) => m.role === 'section' || settings.keep === 'both' || m.role === settings.keep);
  let num = 0;
  box.innerHTML = head + visible.map((m) => {
    if (m.role === 'section') return `<h2 class="docsec">${esc(m.markdown)}</h2>`;
    const on = selected.has(m.i);
    const r = redact(m.markdown, opts);
    const html = blocksHtml(parseBlocks(applyThinking(embedMedia(r.text), settings.thinking !== false, true))).replace(/\[REDACTED:[a-z-]+\]/g, '<span class="redacted">$&</span>');
    return `<section class="msg ${m.role}${on ? '' : ' off'}" data-i="${m.i}" id="m${m.i}">
      <div class="role"><span class="av" style="background-image:url('${avatarFor(m)}')"></span><span class="nm">${esc(roleName(m.role, conv, m))}</span>${modelLabel(m) ? `<span class="mdl">${esc(modelLabel(m))}</span>` : ''}${m.ts && settings.showTime !== false ? `<span class="ts">${esc(localTs(m.ts))}</span>` : ''}<span class="num">#${++num}</span><input type="checkbox" ${on ? 'checked' : ''} tabindex="-1" aria-label="Include message ${num}"></div><div class="bubble">${html}</div></section>`;
  }).join('');
  box.querySelectorAll('pre').forEach((pre) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cpcode'; b.title = 'Copy code'; b.setAttribute('aria-label', 'Copy code');
    b.innerHTML = '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>'; pre.append(b);
  });
  box.scrollTop = keepTop;

  const { msgs, hits } = currentView();
  const s = stats(msgs);
  $('stats').textContent = `${s.messages} messages · ${s.words.toLocaleString()} words · ~${s.tokens.toLocaleString()} tokens`;
  const total = Object.values(hits).reduce((a, b) => a + b, 0);
  const note = $('redactNote');
  if (total) {
    note.className = 'redact-note';
    note.textContent = `Redacted ${total}: ` + Object.entries(hits).map(([k, v]) => `${k} ×${v}`).join(', ');
  } else {
    note.className = 'redact-note none';
    note.textContent = (settings.rSecrets || settings.rEmails || settings.rPhones) ? 'Nothing sensitive found.' : 'Redaction is off.';
  }
  $('download').disabled = s.messages === 0; $('openTab').disabled = s.messages === 0;
  document.querySelectorAll('.theme').forEach((b) => b.classList.toggle('on', b.dataset.theme === settings.theme));
  renderNav(); syncToolbar();
}

// ---- reader: message navigator, text size, theme and option pop-ups ----
function renderNav() {
  const list = $('navList'); if (!list) return;
  const q = $('navSearch').value.trim().toLowerCase();
  const keepTop = list.scrollTop;
  const msgs = conv.messages.filter((m) => m.role !== 'section' && (settings.keep === 'both' || m.role === settings.keep));
  const sel = msgs.filter((m) => selected.has(m.i)).length;
  $('navCount').textContent = `${sel}/${msgs.length}`;
  const hl = (t) => { const e = esc(t); if (!q) return e; const i = t.toLowerCase().indexOf(q); return i < 0 ? e : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length)); };
  list.innerHTML = msgs.map((m, k) => ({ m, k })).filter(({ m }) => !q || (m.markdown || '').toLowerCase().includes(q)).map(({ m, k }) => {
    const sn = snippet(m.markdown); const at = q ? Math.max(0, sn.toLowerCase().indexOf(q) - 20) : 0;
    return `<div class="ritem ${m.role}${selected.has(m.i) ? '' : ' off'}" role="listitem" data-i="${m.i}"><input type="checkbox" ${selected.has(m.i) ? 'checked' : ''} aria-label="Include message ${k + 1}"><div><div class="rh"><span class="rn">${k + 1}</span><span class="rr">${esc(roleName(m.role, conv, m))}</span></div><span class="rs">${hl(sn.slice(at, at + 110) || '(empty)')}</span></div></div>`;
  }).join('') || '<div class="muted small" style="padding:14px">No match.</div>';
  list.scrollTop = keepTop;
}

function syncToolbar() {
  const sz = Number(settings.size) || 11;
  const hit = SIZES.find(([, v]) => v === sz);
  $('fsLabel').textContent = hit ? hit[0] : sz + ' pt';
  $('size').value = sz;
  $('thName').textContent = (THEMES[settings.theme] || THEMES.light).label;
}

function setSize(v) { settings.size = Math.min(24, Math.max(8, v)); persist(); renderPreview(); }

function buildOptions() {
  const S = settings;
  const tg = (k, label, help) => `<div class="orow"><label for="o_${k}">${label}${help ? ` <span class="muted" title="${help}">ⓘ</span>` : ''}</label><span class="tgl"><input type="checkbox" id="o_${k}" data-k="${k}" ${S[k] !== false && S[k] ? 'checked' : ''}><i></i></span></div>`;
  const tgOn = (k, label, help) => `<div class="orow"><label for="o_${k}">${label}${help ? ` <span class="muted" title="${help}">ⓘ</span>` : ''}</label><span class="tgl"><input type="checkbox" id="o_${k}" data-k="${k}" ${S[k] !== false ? 'checked' : ''}><i></i></span></div>`;
  const D = EXPORT_DEFAULTS;
  $('optPop').innerHTML = `
    ${tgOn('showTime', 'Show Chat Time')}${tgOn('thinking', 'Show Thinking')}${tg('pageNums', 'Include page numbers', 'PDF only. Needs Chrome 131+')}
    <div class="orow"><label>Page Size</label><select data-k="page">${PAGE_SIZES.map((x) => `<option ${S.page === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <div class="orow"><label>Orientation</label><span class="seg" data-k="orientation"><button type="button" data-v="portrait" class="${S.orientation !== 'landscape' ? 'on' : ''}">Portrait</button><button type="button" data-v="landscape" class="${S.orientation === 'landscape' ? 'on' : ''}">Landscape</button></span></div>
    <div class="orow col"><h4>Margins (mm) <button type="button" class="sm" id="o_mreset" title="Reset margins" aria-label="Reset margins">↺</button></h4>
      <div class="mgrid">${[['mTop', 'Top'], ['mRight', 'Right'], ['mBottom', 'Bottom'], ['mLeft', 'Left']].map(([k, l]) => `<label>${l}<input type="number" min="0" max="60" step="1" data-k="${k}" value="${S[k] ?? D[k]}"></label>`).join('')}</div></div>
    <div class="orow"><label>Role display</label><select data-k="roleDisplay"><option value="both" ${S.roleDisplay === 'both' ? 'selected' : ''}>Avatar + name</option><option value="name" ${S.roleDisplay === 'name' ? 'selected' : ''}>Name only</option><option value="avatar" ${S.roleDisplay === 'avatar' ? 'selected' : ''}>Avatar only</option></select></div>
    <div class="orow"><label>Font</label><select data-k="font">${Object.keys(FONTS).map((f) => `<option ${S.font === f ? 'selected' : ''}>${f}</option>`).join('')}</select></div>
    ${tg('cover', 'Cover page')}${tg('toc', 'Table of contents')}${tg('pagePerPrompt', 'New page for each prompt')}${tg('citeLinks', 'Include cited source links')}${tg('srcUrl', 'Show source URL')}${tg('coverCount', 'Show message count')}
    ${tg('footerOn', 'Custom footer branding')}<div class="orow" ${S.footerOn ? '' : 'hidden'} id="o_footrow"><input type="text" data-k="footerText" value="${esc(S.footerText || '')}" placeholder="Footer text" style="width:100%"></div>
    <button type="button" class="more" id="o_more"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/></svg>More settings</button>`;
}

function bindReader() {
  const closeAll = (except) => document.querySelectorAll('.pop').forEach((x) => { if (x !== except) x.hidden = true; });
  const toggle = (btn, pop, build) => btn.addEventListener('click', (e) => { e.stopPropagation(); const open = pop.hidden; closeAll(); if (open) { if (build) build(); pop.hidden = false; } btn.setAttribute('aria-expanded', String(open)); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.pop, .tdrop > button, #navRange')) closeAll(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });

  $('fsMinus').onclick = () => setSize((Number(settings.size) || 11) - 1);
  $('fsPlus').onclick = () => setSize((Number(settings.size) || 11) + 1);
  $('fsLabel').onclick = () => { const cur = SIZES.findIndex(([, v]) => v === Number(settings.size)); setSize(SIZES[(cur + 1) % SIZES.length][1]); };
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && /^(=|\+|-)$/.test(e.key) && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); setSize((Number(settings.size) || 11) + (e.key === '-' ? -1 : 1)); } });

  $('thPop').innerHTML = Object.entries(THEMES).map(([k, t]) => `<button role="option" data-theme="${k}"><i style="background:${t.bg};border-color:${t.user}"></i>${t.label}</button>`).join('');
  toggle($('thBtn'), $('thPop'), () => $('thPop').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.theme === settings.theme)));
  $('thPop').onclick = (e) => { const b = e.target.closest('button[data-theme]'); if (!b) return; settings.theme = b.dataset.theme; persist(); closeAll(); renderPreview(); };

  toggle($('optBtn'), $('optPop'), buildOptions);
  const opt = $('optPop');
  opt.addEventListener('change', (e) => {
    const el = e.target.closest('[data-k]'); if (!el) return;
    const k = el.dataset.k;
    settings[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Math.max(0, Number(el.value) || 0) : el.value;
    if (k === 'footerOn') $('o_footrow').hidden = !el.checked;
    persist(); renderPreview();
  });
  opt.addEventListener('click', (e) => {
    const sb = e.target.closest('.seg button');
    if (sb) { const k = sb.parentNode.dataset.k; settings[k] = sb.dataset.v; sb.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === sb)); persist(); return; }
    if (e.target.closest('#o_mreset')) { ['mTop', 'mRight', 'mBottom', 'mLeft'].forEach((k) => { settings[k] = EXPORT_DEFAULTS[k]; }); persist(); buildOptions(); return; }
    if (e.target.closest('#o_more')) chrome.runtime.sendMessage({ type: 'open-dashboard', hash: '#settings' });
  });

  // navigator
  let navLast = null;
  const ids = () => conv.messages.filter((m) => m.role !== 'section').map((m) => m.i);
  $('navSearch').oninput = renderNav;
  $('navAll').onclick = () => { selected = new Set(conv.messages.map((m) => m.i)); renderPreview(); };
  $('navNone').onclick = () => { selected = new Set(conv.messages.filter((m) => m.role === 'section').map((m) => m.i)); renderPreview(); };
  $('navRange').onclick = (e) => { e.stopPropagation(); const pop = $('rangePop'); const open = pop.hidden; closeAll(); pop.hidden = !open; $('rgTo').value = ids().length; $('rgTo').max = $('rgFrom').max = ids().length; };
  $('rgGo').onclick = () => {
    const all = ids(); const a = Math.max(1, Number($('rgFrom').value) || 1), b = Math.min(all.length, Number($('rgTo').value) || all.length);
    selected = new Set(conv.messages.filter((m) => m.role === 'section').map((m) => m.i));
    all.slice(a - 1, b).forEach((i) => selected.add(i)); $('rangePop').hidden = true; renderPreview();
  };
  $('navList').addEventListener('click', (e) => {
    const it = e.target.closest('.ritem'); if (!it) return;
    const i = Number(it.dataset.i);
    if (e.target.matches('input')) {
      if (e.shiftKey && navLast != null) { const all = ids(); const [x, y] = [all.indexOf(navLast), all.indexOf(i)].sort((m, n) => m - n); const on = e.target.checked; all.slice(x, y + 1).forEach((k) => (on ? selected.add(k) : selected.delete(k))); }
      else e.target.checked ? selected.add(i) : selected.delete(i);
      navLast = i; renderPreview(); return;
    }
    const m = $('m' + i); if (!m) return;
    m.scrollIntoView({ block: 'start', behavior: 'smooth' }); m.classList.add('flash'); setTimeout(() => m.classList.remove('flash'), 1300);
  });
  // follow the reader in the list
  let tick = 0;
  $('preview').addEventListener('scroll', () => {
    if (tick) return;
    tick = requestAnimationFrame(() => {
      tick = 0;
      const box = $('preview'), top = box.getBoundingClientRect().top + 30;
      const cur = [...box.querySelectorAll('.msg')].find((m) => m.getBoundingClientRect().bottom > top);
      document.querySelectorAll('.ritem.cur').forEach((x) => x.classList.remove('cur'));
      if (!cur) return;
      const it = $('navList').querySelector(`.ritem[data-i="${cur.dataset.i}"]`);
      if (it) { it.classList.add('cur'); const l = $('navList'); if (it.offsetTop < l.scrollTop || it.offsetTop + it.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = it.offsetTop - 60; }
    });
  });
  $('goTop').onclick = () => $('preview').scrollTo({ top: 0, behavior: 'smooth' });
  $('goEnd').onclick = () => $('preview').scrollTo({ top: $('preview').scrollHeight, behavior: 'smooth' });
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const IMG_RE = /!\[([^\]]*)\]\(((?:https?:|blob:)[^)\s]+)\)/g;
const IMG_ANY = /!\[([^\]]*)\]\(((?:https?:|blob:|data:image\/)[^)\s]+)\)/g;
const blobToDataUri = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
const dataToBytes = (u) => { const b = atob(u.slice(u.indexOf(',') + 1)); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
const dataExt = (u) => { const m = /^data:image\/([a-z0-9.+-]+)/i.exec(u); const e = m ? m[1].toLowerCase() : 'png'; return e === 'jpeg' ? 'jpg' : e.startsWith('svg') ? 'svg' : e.replace(/[^a-z0-9]/g, '').slice(0, 4) || 'png'; };

/** Swap image links for the copies the chat page already saved (private / signed / blob: images). */
function embedMedia(md) {
  const media = (conv && conv.media) || null;
  if (!media) return md;
  return md.replace(IMG_RE, (full, alt, url) => (media[url] ? `![${alt}](${media[url]})` : full));
}
const countImages = (msgs) => msgs.reduce((n, m) => n + ((m.markdown || '').match(IMG_ANY) || []).length, 0);

/** Which way to handle images in a Markdown file: 'zip' | 'base64' | 'url' | null (cancelled). */
function askImageMode(n) {
  return new Promise((resolve) => {
    const pref = settings.mdImages || 'ask';
    if (pref !== 'ask') return resolve(pref);
    const d = document.createElement('div');
    d.className = 'amodal';
    d.innerHTML = `<div class="abox" role="dialog" aria-modal="true"><h3>Markdown contains images</h3>
      <p>${n} image(s) were found and may not display correctly in other apps. Choose how to handle them.</p>
      <label><input type="radio" name="im" value="zip" checked><span><b>Package images in ZIP <i>Recommended</i></b><em>Download the images with Markdown so they remain available offline.</em></span></label>
      <label><input type="radio" name="im" value="url"><span><b>Keep original image URLs</b><em>Export Markdown only; the image links may stop working later.</em></span></label>
      <label><input type="radio" name="im" value="base64"><span><b>Embed images in Markdown</b><em>Create one self-contained Markdown file using Base64. The file will be much larger.</em></span></label>
      <label class="rem"><input type="checkbox" id="imRem"> Remember my choice and do not ask again</label>
      <div class="arow"><button class="ghost" data-x="0">Cancel</button><button class="go" data-x="1">Continue export</button></div></div>`;
    document.body.appendChild(d);
    d.onclick = (e) => {
      const b = e.target.closest('button'); if (!b && e.target !== d) return;
      const ok = b && b.dataset.x === '1';
      const mode = d.querySelector('input[name=im]:checked').value;
      if (ok && d.querySelector('#imRem').checked) { settings.mdImages = mode; persist(); }
      d.remove(); resolve(ok ? mode : null);
    };
  });
}

/** Markdown download honouring "Markdown image saving": ask / zip / base64 / url. `md` still has the original links. */
async function downloadMarkdown(md, filename) {
  const imgs = [...md.matchAll(IMG_ANY)];
  if (!imgs.length) return download(new Blob([md], { type: 'text/markdown' }), filename);
  const mode = await askImageMode(imgs.length);
  if (!mode) return false;
  if (mode === 'url') return download(new Blob([md], { type: 'text/markdown' }), filename);
  const media = (conv && conv.media) || {};
  toast('Preparing images…');
  const files = []; const seen = new Map();
  let out = md;
  for (const [full, alt, url] of imgs) {
    try {
      let rep = seen.get(url);
      if (!rep) {
        let data = url.startsWith('data:') ? url : media[url];
        if (!data) { const r = await fetch(url, { credentials: 'include' }); if (!r.ok) throw new Error('x'); data = await blobToDataUri(await r.blob()); }
        if (mode === 'base64') rep = data;
        else {
          const fn = `images/image-${files.length + 1}.${dataExt(data)}`;
          files.push({ name: fn, data: dataToBytes(data) });
          rep = fn;
        }
        seen.set(url, rep);
      }
      out = out.split(full).join(`![${alt}](${rep})`);
    } catch { /* leave that link as is */ }
  }
  if (mode === 'zip' && files.length) {
    files.unshift({ name: filename, data: new TextEncoder().encode(out) });
    download(zip(files), filename.replace(/\.md$/, '') + '.zip');
    return true;
  }
  download(new Blob([out], { type: 'text/markdown' }), filename);
  return true;
}

/** Word can only show png/jpeg/gif: convert anything else (webp, avif, svg) to PNG. */
async function wordSafe(msgs) {
  const cache = new Map();
  const fix = async (u) => {
    if (/^data:image\/(png|jpe?g|gif);/i.test(u)) return u;
    if (cache.has(u)) return cache.get(u);
    let out = u;
    try {
      const img = new Image(); img.src = u; await img.decode();
      const c = document.createElement('canvas'); c.width = img.naturalWidth || 800; c.height = img.naturalHeight || 600;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0);
      out = c.toDataURL('image/png');
    } catch { /* keep: docx writer falls back to a text link */ }
    cache.set(u, out); return out;
  };
  const res = [];
  for (const m of msgs) {
    let md = m.markdown || ''; const hits = [...md.matchAll(/!\[([^\]]*)\]\((data:image\/[^)\s]+)\)/g)];
    for (const [full, alt, u] of hits) { const n = await fix(u); if (n !== u) md = md.split(full).join(`![${alt}](${n})`); }
    res.push({ ...m, markdown: md });
  }
  return res;
}

function printPdf(html) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:-9999px;top:0;width:900px;height:1200px;border:0';
  frame.srcdoc = html;
  frame.onload = () => {
    const w = frame.contentWindow;
    setTimeout(() => { w.focus(); w.print(); setTimeout(() => frame.remove(), 60000); }, 250);
  };
  document.body.appendChild(frame);
}

async function doNotion(msgs) {
  const cfg = await getNotion();
  if (!cfg) {
    toast('Connect Notion first (sidebar › Settings)');
    return;
  }
  if (!(await ensureNotionAccess())) return toast('Notion access was not allowed');
  const btn = $('download');
  btn.disabled = true;
  try {
    const { title, children } = conversationToNotion(conv, msgs, settings);
    let databaseId, props;
    if (cfg.mode === 'database') {
      databaseId = cfg.databaseId;
      if (!databaseId) { btn.textContent = 'Creating database…'; databaseId = (await createChatDatabase({ token: cfg.token, parentId: cfg.parentId })).id; await setNotion({ ...cfg, databaseId }); }
      props = chatProps(conv, tagList, msgs.filter((m) => m.role !== 'section').length);
    }
    const r = await sendToNotion({
      token: cfg.token, parentId: cfg.parentId, databaseId, props, title, children,
      onProgress: (a, b) => { btn.textContent = b > 1 ? `Sending ${a}/${b}…` : 'Sending…'; }
    });
    const link = $('notionLink'); link.href = r.url || '#'; link.hidden = !r.url;
    toast('Sent to Notion');
  } catch (e) { toast(e.message || 'Notion export failed'); }
  finally { btn.disabled = false; syncAction(); }
}

function syncAction() {
  const f = settings.format;
  $('download').textContent = f === 'notion' ? 'Send to Notion' : f === 'obsidian' ? 'Download note' : 'Download';
  $('obsOpts').hidden = f !== 'obsidian';
  $('obOpen').hidden = f !== 'obsidian';
}

const obsidianOpts = () => ({ style: settings.obStyle, tags: [], extraTags: [] });
const noteName = () => safeNoteName(makeFilename(settings.filename, conv, 'md', settings.fileFormat).replace(/\.md$/, ''));
async function openInObsidian() {
  const { msgs } = currentView();
  if (!msgs.some((m) => m.role !== 'section')) return toast('Nothing selected');
  try {
    await navigator.clipboard.writeText(toObsidianDoc(conv, msgs, obsidianOpts()));
  } catch { return toast('Could not copy the note. Use "Download note" instead.'); }
  toast('Note copied. Opening Obsidian…');
  location.href = obsidianUri({ vault: settings.obVault, folder: settings.obFolder, name: noteName() });
}

async function doDownload() {
  const { msgs: embedded } = currentView();
  const msgs = embedded;
  if (!msgs.some((m) => m.role !== 'section')) return toast('Nothing selected');
  if (settings.format === 'notion') { await doNotion(msgs); return false; }
  const style = settings;
  let ok = true;
  const name = (ext) => makeFilename(settings.filename, conv, ext, settings.fileFormat);
  const f = settings.format;
  try {
    if (f === 'md') ok = (await downloadMarkdown(toMarkdownDoc(conv, currentView(false).msgs, style), name('md'))) !== false;
    else if (f === 'txt') download(new Blob([toTextDoc(conv, msgs, style)], { type: 'text/plain' }), name('txt'));
    else if (f === 'json') download(new Blob([toJsonDoc(conv, currentView(false).msgs)], { type: 'application/json' }), name('json'));
    else if (f === 'html') download(new Blob([toHtmlDoc(conv, msgs, style)], { type: 'text/html' }), name('html'));
    else if (f === 'docx') download(toDocxBlob(conv, await wordSafe(msgs), style), name('docx'));
    else if (f === 'obsidian') download(new Blob([toObsidianDoc(conv, msgs, obsidianOpts())], { type: 'text/markdown' }), safeNoteName(name('md').replace(/\.md$/, '')) + '.md');
    else if (f === 'png') {
      toast('Rendering image…');
      const parts = await toPngBlobs(conv, msgs, style);
      if (parts.length === 1) download(parts[0], name('png'));
      else {
        const base = name('png').replace(/\.png$/, '');
        const files = await Promise.all(parts.map(async (b, k) => ({ name: `${base} (part ${k + 1}).png`, data: new Uint8Array(await b.arrayBuffer()) })));
        download(zip(files), base + ' (images).zip');
      }
    } else if (f === 'pdf') {
      toast('Choose "Save as PDF" in the print dialog');
      const avatars = settings.roleDisplay === 'name' ? null : { ai: await iconDataUri(conv.site).catch(() => null) };
      printPdf(toHtmlDoc(conv, msgs, { ...style, pdf: true, avatars }));
    }
  } catch (e) { toast('Export failed: ' + e.message); return false; }
  return ok;
}

/** Preview popup: the reader (list, search, theme, size, selection) shown full size over the page. */
let readerHome = null;
function openPreview() {
  const r = $('reader'); if (r.classList.contains('pv-open')) return;
  readerHome = document.createComment('reader'); r.replaceWith(readerHome);
  document.body.append($('pvBack'), r); $('pvBack').hidden = false; r.classList.add('pv-open'); $('pvClose').hidden = false;
  document.body.style.overflow = 'hidden';
}
function closePreview() {
  const r = $('reader'); if (!r.classList.contains('pv-open')) return;
  r.classList.remove('pv-open'); $('pvClose').hidden = true; $('pvBack').hidden = true; readerHome.replaceWith(r); document.body.style.overflow = '';
}

let tagList = [];
const pendingId = params.get('id');
function renderTags() {
  const sug = suggestTags(conv).filter((t) => !tagList.includes(t));
  $('tagbox').innerHTML = tagList.map((t) => `<span class="chip" data-t="${esc(t)}" title="Remove tag" role="button" tabindex="0">#${esc(t)}</span>`).join('')
    + sug.map((t) => `<span class="chip suggest" data-s="${esc(t)}" title="Add suggested tag" role="button" tabindex="0">+ ${esc(t)}</span>`).join('');
}
const addTag = (t) => { t = String(t).trim().toLowerCase(); if (t && !tagList.includes(t)) tagList.push(t); renderTags(); };

let folderRows = [];
async function fillFolderList() {
  try {
    const [{ allFolders }, rows] = await Promise.all([import('./lib/folders.js'), getAll()]);
    const names = await allFolders(rows);
    folderRows = names.map((n) => ({ n, c: rows.filter((r) => r.folder === n).length }));
    $('folderMenu').innerHTML = (folderRows.length ? folderRows.map((f) => `<button type="button" role="menuitem" data-f="${esc(f.n)}">\u{1F4C1} ${esc(f.n)}<small>${f.c} chat${f.c === 1 ? '' : 's'}</small></button>`).join('') : '<div class="fempty">No folders yet. Type a name to create one.</div>')
      + '<button type="button" role="menuitem" data-new="1" class="fnew">+ New folder…</button>';
  } catch { /* optional */ }
}
$('folderBtn').onclick = (e) => { e.stopPropagation(); $('folderMenu').hidden = !$('folderMenu').hidden; };
$('folderMenu').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.new) { $('folder').value = ''; $('folder').focus(); } else { $('folder').value = b.dataset.f; $('folder').dataset.picked = '1'; }
  $('folderMenu').hidden = true;
};
$('folder').addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return; e.preventDefault();
  const { addFolder, cleanFolderName } = await import('./lib/folders.js'); const want = cleanFolderName($('folder').value); if (!want) return;
  const had = folderRows.some((f) => f.n.toLowerCase() === want.toLowerCase());
  $('folder').value = await addFolder(want); $('folder').dataset.picked = '1'; $('folderMenu').hidden = true;
  await fillFolderList(); toast(had ? `Folder "${$('folder').value}" already exists, selected` : `Folder "${$('folder').value}" created`);
});
$('folder').addEventListener('input', () => { delete $('folder').dataset.picked; });
document.addEventListener('click', (e) => { if (!e.target.closest('.fpick')) $('folderMenu').hidden = true; });

async function doSave() {
  const picked = pickMessages(conv, 'both', selected).filter((m) => m.role !== 'section');
  if (!picked.length) return toast('Nothing selected');
  if (conv.merged) return toast('Combined documents are not saved to the vault');
  if ($('tagIn').value.trim()) { addTag($('tagIn').value); $('tagIn').value = ''; }
  let folderName = '';
  if ($('folder').value.trim()) {
    const { addFolder, cleanFolderName } = await import('./lib/folders.js');
    const want = cleanFolderName($('folder').value), hit = folderRows.find((f) => f.n.toLowerCase() === want.toLowerCase());
    if (hit && hit.c && !$('folder').dataset.picked && !confirm(`Folder "${hit.n}" already exists with ${hit.c} saved chat${hit.c === 1 ? '' : 's'}.\n\nOK = add this chat to the existing folder.\nCancel = pick another name.`)) { $('folder').focus(); $('folder').select(); return; }
    folderName = await addFolder(want);
  }
  const r = await saveOrMerge({
    title: conv.title, site: conv.site, siteName: conv.siteName, url: conv.url,
    exportedAt: conv.exportedAt, messages: picked
  }, { tags: tagList, folder: folderName });
  fillFolderList();
  if (pendingId) { await chrome.storage.local.remove('pending:' + pendingId).catch(() => {}); $('discard').hidden = true; }
  toast(r.status === 'updated' ? `Updated: +${r.added} new message${r.added === 1 ? '' : 's'} added to the saved chat` : r.status === 'new' ? 'Saved to your vault' : 'Replaced the saved copy');
  renderSidebar(); showStatus();
}

async function showStatus() {
  const chip = $('stChip');
  if (conv.merged) { chip.hidden = true; return; }
  const key = chatKey(conv);
  const hit = (await getAll()).find((r) => (r.key || chatKey(r)) === key);
  chip.hidden = false;
  if (!hit) { chip.textContent = 'New chat'; return; }
  const c = compareChats(hit, conv);
  chip.textContent = c.kind === 'same' ? 'Already saved' : c.kind === 'updated' ? `Updated: +${c.added.length} new` : 'Saved version differs';
}

// Export formats (used by the dropdown).
const DOCK = [
  ['pdf', 'Download PDF', '#ef4444', 'PDF'], ['docx', 'Download Word', '#2563eb', 'DOC'], ['png', 'Download image', '#10b981', '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/></svg>'],
  ['md', 'Download Markdown', '#8b5cf6', 'MD'], ['json', 'Download JSON', '#f59e0b', '{ }'], ['txt', 'Download text', '#64748b', 'TXT'],
  ['html', 'Download HTML', '#06b6d4', '&lt;/&gt;'], ['obsidian', 'Obsidian note', '#7c3aed', '<svg viewBox="0 0 24 24"><path d="M12 2 5 8l-1 8 6 6 8-3 2-9z"/><path d="m12 2 3 10-5 10"/></svg>'], ['notion', 'Send to Notion', '#3f3f46', 'N']
];
const FMT_LABEL = { pdf: 'PDF', docx: 'Word', png: 'Image', md: 'Markdown', json: 'JSON', txt: 'Text', html: 'HTML', obsidian: 'Obsidian', notion: 'Notion' };
const FMT_SUB = { pdf: 'Print dialog, branded', docx: 'Editable Word file', png: 'Picture of the chat', md: 'Plain Markdown', json: 'Structured data', txt: 'Plain text', html: 'Web page', obsidian: 'Note with tags', notion: 'Send to your workspace' };
function renderFmt() {
  const cur = DOCK.find((d) => d[0] === settings.format) || DOCK[0];
  $('fmtName').textContent = FMT_LABEL[cur[0]];
  $('fmtDot').style.background = cur[2];
  $('fmtMenu').innerHTML = DOCK.map(([f, tip, bg, ic]) => `<button role="option" data-f="${f}" class="${f === settings.format ? 'on' : ''}" aria-selected="${f === settings.format}"><span class="ico" style="background:${bg}">${ic}</span><span><b>${FMT_LABEL[f]}</b><small>${FMT_SUB[f]}</small></span></button>`).join('');
}
function setFormat(f) {
  settings.format = f;
  document.querySelectorAll('input[name=format]').forEach((r) => { r.checked = r.value === f; });
  persist(); syncAction(); renderFmt();
}
$('fmtBtn').onclick = (e) => { e.stopPropagation(); const open = $('fmtMenu').hidden; $('fmtMenu').hidden = !open; $('fmtBtn').setAttribute('aria-expanded', String(open)); };
$('fmtMenu').onclick = (e) => { const b = e.target.closest('button[data-f]'); if (!b) return; setFormat(b.dataset.f); $('fmtMenu').hidden = true; $('fmtBtn').setAttribute('aria-expanded', 'false'); };
document.addEventListener('click', () => { $('fmtMenu').hidden = true; $('fmtBtn').setAttribute('aria-expanded', 'false'); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('fmtMenu').hidden = true; $('fmtBtn').setAttribute('aria-expanded', 'false'); } });


function bind() {
  document.querySelectorAll('input[name=format]').forEach((r) => {
    r.checked = r.value === settings.format;
    r.onchange = () => setFormat(r.value);
  });
  $('keep').value = settings.keep;
  $('keep').onchange = () => { settings.keep = $('keep').value; persist(); renderPreview(); };

  ['rSecrets', 'rEmails', 'rPhones', 'header', 'brandPdf'].forEach((id) => {
    $(id).checked = !!settings[id];
    $(id).onchange = () => { settings[id] = $(id).checked; persist(); renderPreview(); };
  });

  $('themes').innerHTML = Object.entries(THEMES).map(([k, t]) =>
    `<button class="theme" data-theme="${k}" title="${t.label}"><i style="background:${t.bg};border-bottom:3px solid ${t.user}"></i><span>${t.label}</span></button>`).join('');
  $('themes').onclick = (e) => {
    const b = e.target.closest('.theme');
    if (!b) return;
    settings.theme = b.dataset.theme; persist(); renderPreview();
  };

  Object.keys(FONTS).forEach((k) => $('font').add(new Option(k, k)));
  $('font').value = settings.font;
  $('font').onchange = () => { settings.font = $('font').value; persist(); renderPreview(); };
  $('size').value = settings.size;
  $('size').onchange = () => { settings.size = Number($('size').value) || 11; persist(); renderPreview(); };
  $('color').value = settings.color;
  $('color').oninput = () => { settings.color = $('color').value; persist(); renderPreview(); };
  $('page').value = settings.page;
  $('page').onchange = () => { settings.page = $('page').value; persist(); };
  $('filename').value = settings.filename;
  $('filename').onchange = () => { settings.filename = $('filename').value.trim(); persist(); };

  const selectable = () => conv.messages.filter((m) => m.role !== 'section').map((m) => m.i);
  $('selAll').onclick = () => { selected = new Set(conv.messages.map((m) => m.i)); renderPreview(); };
  $('selNone').onclick = () => { selected = new Set(conv.messages.filter((m) => m.role === 'section').map((m) => m.i)); renderPreview(); };

  $('preview').addEventListener('click', (e) => {
    const head = e.target.closest('.role');
    if (!head) return;
    e.preventDefault();
    const i = Number(head.closest('.msg').dataset.i);
    const ids = selectable();
    if (e.shiftKey && lastClicked != null) {
      const [a, b] = [Math.min(lastClicked, i), Math.max(lastClicked, i)];
      const turnOn = !selected.has(i);
      ids.forEach((k) => { if (k >= a && k <= b) turnOn ? selected.add(k) : selected.delete(k); });
    } else {
      selected.has(i) ? selected.delete(i) : selected.add(i);
    }
    lastClicked = i;
    renderPreview();
  });

  $('obStyle').value = settings.obStyle;
  $('obStyle').onchange = () => { settings.obStyle = $('obStyle').value; persist(); };
  $('obVault').value = settings.obVault;
  $('obVault').onchange = () => { settings.obVault = $('obVault').value.trim(); persist(); };
  $('obFolder').value = settings.obFolder;
  $('obFolder').onchange = () => { settings.obFolder = $('obFolder').value.trim(); persist(); };
  $('obOpen').onclick = () => openInObsidian();
  syncAction();
  $('download').onclick = doDownload;
  $('openTab').onclick = openPreview; $('pvClose').onclick = closePreview; $('pvBack').onclick = closePreview;
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if ($('reader').classList.contains('pv-open')) closePreview(); else if (window.parent !== window) window.parent.postMessage({ archivAi: 'close-preview' }, '*'); });
  $('save').onclick = () => doSave().catch((e) => toast('Save failed: ' + e));
  $('discard').onclick = async () => { await chrome.storage.local.remove('pending:' + pendingId); chrome.runtime.sendMessage({ type: 'open-dashboard', hash: '#inbox' }); };
  $('tagIn').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag($('tagIn').value); $('tagIn').value = ''; } };
  $('tagbox').onclick = (e) => {
    const c = e.target.closest('.chip'); if (!c) return;
    if (c.dataset.s) addTag(c.dataset.s); else { tagList = tagList.filter((t) => t !== c.dataset.t); renderTags(); }
  };
  const cpMenu = $('cpMenu'), setCp = (on) => { cpMenu.hidden = !on; $('copy').setAttribute('aria-expanded', String(on)); };
  $('copy').onclick = (e) => { e.stopPropagation(); setCp(cpMenu.hidden); };
  document.addEventListener('click', (e) => { if (!e.target.closest('.cpwrap')) setCp(false); });
  cpMenu.onclick = async (e) => {
    const b = e.target.closest('button[data-c]'); if (!b) return;
    const { msgs } = currentView(); if (!msgs.some((m) => m.role !== 'section')) { setCp(false); return toast('Nothing selected'); }
    const kind = b.dataset.c;
    try {
      await navigator.clipboard.writeText(kind === 'json' ? toJsonDoc(conv, currentView(false).msgs) : toMarkdownDoc(conv, currentView(false).msgs, settings));
      toast(kind === 'json' ? 'JSON copied' : 'Markdown copied');
    } catch { toast('Could not copy'); }
    setCp(false);
  };
  $('preview').addEventListener('click', async (e) => {
    const b = e.target.closest('.cpcode'); if (!b) return; e.stopPropagation();
    try { await navigator.clipboard.writeText(b.parentElement.querySelector('code').textContent); b.classList.add('ok'); b.title = 'Copied'; setTimeout(() => { b.classList.remove('ok'); b.title = 'Copy code'; }, 1400); } catch { toast('Could not copy'); }
  });
}

const embedded = params.get('popup') === '1'; // shown inside the Dashboard preview window: no side menu
if (embedded) document.documentElement.classList.add('embedded');
(async function init() {
  if (!embedded) mountSidebar({ page: 'export', title: 'Export' });
  await loadSettings();
  conv = await loadConversation(); fillFolderList();
  if (!conv) {
    $('title').textContent = 'Nothing to export';
    $('meta').textContent = 'This export is no longer in your Inbox. Open a chat and use Archiv AI again.';
    return;
  }
  selected = new Set(conv.messages.map((m) => m.i));
  document.title = 'Archiv AI · ' + conv.title;
  if (!embedded) mountSidebar({ page: 'export', title: 'Export', current: conv.title });
  $('title').textContent = conv.title;
  const n = conv.messages.filter((m) => m.role !== 'section').length;
  { const ms = conv.messages || [], pr = ms.filter((m) => m.role === 'user').length; $('meta').textContent = `${conv.siteName} · ${n} messages${conv.merged ? ' · combined document' : !ms.length ? '' : ` (${pr} prompts, ${ms.length - pr} replies)`}${conv.mediaFound && (conv.mediaSaved || 0) < conv.mediaFound ? ` · images ${conv.mediaSaved || 0} of ${conv.mediaFound} saved` : ''}`; try {
    const CVt = globalThis.CV; const ms = conv.messages || [];
    if (CVt && CVt.estimateTokens && ms.length) {
      const plainOf = (m) => String(m.markdown || '').replace(/^:::[a-z]+.*$/gm, '').replace(/!\[[^\]]*\]\((?:data:|blob:)[^)]*\)/g, '').replace(/[*_`#>]/g, '');
      const texts = ms.map((m) => ({ role: m.role, text: plainOf(m) }));
      const chars = texts.reduce((n, m) => n + m.text.length, 0), words = texts.reduce((n, m) => n + (m.text.trim() ? m.text.trim().split(/\s+/).length : 0), 0);
      const w = CVt.resolveWindow({ siteId: conv.site, modelText: ms.map((m) => m.model || '').join(' ') + ' ' + (conv.title || ''), cat: '' });
      const st = CVt.meterStats(texts, w.window), K = CVt.compactNum;
      $('meta').textContent += ` · ~${K(st.total)} tokens · ${chars.toLocaleString()} characters · ${words.toLocaleString()} words`;
      $('meta').title = (($('meta').title || '') + ' ~'+K(st.left)+' of '+K(st.window)+' left. Estimate (about ±15%) for ' + w.source.toLowerCase() + ' window of ' + st.window.toLocaleString() + ' tokens.').trim();
    }
  } catch { /* stats are optional */ }
  if (conv.mediaFound && (conv.mediaSaved || 0) < conv.mediaFound) $('meta').title = 'Not saved: ' + ((conv.mediaFails || []).map((f) => f.host + ' (' + f.why + ')').join(', ') || 'the site did not allow it') + '. They stay as links.'; }
  if (conv.merged) { $('save').hidden = true; document.querySelector('.tagrow').hidden = true; }
  $('discard').hidden = !pendingId;
  $('crumb').textContent = pendingId ? 'Inbox › Recent copy from ' + conv.siteName : 'Library › Export';
  if (!conv.merged) { tagList = [...(conv.tags || [])]; if (!tagList.length) tagList = suggestTags(conv).slice(0, 3); renderTags(); showStatus(); }
  bind();
  bindReader();
  iconDataUri(conv.site).then((u) => { if (u) { aiAvatar = u; renderPreview(); } }).catch(() => {});
  renderFmt();
  renderPreview();
  initI18n();
  runContextAction(params.get('do'));
})();

// ---------- right-click export dialogs ----------
const LINKS = { coffee: 'https://www.buymeacoffee.com/Socialmania99', x: 'https://x.com/Socialmania99', site: 'https://www.socialmania99.com/archiv-ai/', issues: 'https://github.com/socialmania99/archiv-ai/issues' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function successDialog() {
  const d = document.createElement('div');
  d.className = 'amodal';
  d.innerHTML = `<div class="abox ok" role="dialog" aria-modal="true"><button class="x" aria-label="Close">×</button>
    <div class="party">🎉</div><h3>Export Success!</h3><p>How was your experience?</p>
    <div class="arow c"><button class="go" data-a="great">Great!</button><button class="ghost" data-a="bad">Had issues</button></div>
    <a class="coffee" href="${LINKS.coffee}" target="_blank" rel="noopener">☕ Buy me a coffee</a>
    <p class="fol">Follow me for daily insights</p>
    <div class="arow c"><a class="ico" href="${LINKS.x}" target="_blank" rel="noopener" title="Follow on X" aria-label="Follow on X">𝕏</a><a class="ico" href="${LINKS.site}" target="_blank" rel="noopener" title="Website" aria-label="Website">🌐</a></div></div>`;
  document.body.appendChild(d);
  const close = () => d.remove();
  d.onclick = (e) => {
    if (e.target === d || e.target.closest('.x')) return close();
    const b = e.target.closest('button[data-a]'); if (!b) return;
    if (b.dataset.a === 'bad') window.open(LINKS.issues, '_blank', 'noopener');
    else toast('Thanks! 💜');
    close();
  };
}

/** PDF options (right-click → Export as PDF). Resolves true to export, false if cancelled. */
function pdfOptionsDialog() {
  return new Promise((resolve) => {
    const S = settings;
    const chk = (k, label) => `<label class="ck"><input type="checkbox" data-k="${k}" ${S[k] ? 'checked' : ''}> ${label}</label>`;
    const sel = (k, opts) => `<select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(S[k]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const seg = (k, opts) => `<div class="seg" data-k="${k}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${S[k] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const d = document.createElement('div');
    d.className = 'amodal';
    d.innerHTML = `<div class="abox pdf" role="dialog" aria-modal="true"><h3>PDF export options</h3>
      <div class="sec"><div class="hd">COVER INFO <label class="tg"><input type="checkbox" data-k="cover" ${S.cover ? 'checked' : ''}><i></i></label></div>
        <div class="cvf"><label>Title<input type="text" id="pTitle" value="${esc(conv.title)}"></label>
        <label>Author<input type="text" data-k="coverAuthor" value="${esc(S.coverAuthor || '')}" placeholder="Leave blank to hide"></label>
        ${chk('toc', 'Show table of contents')}${chk('coverTime', 'Show export time')}${chk('coverLink', 'Show original chat link')}</div></div>
      <div class="sec"><div class="hd">CONTENT</div>
        ${chk('thinking', 'Include thinking content')}${chk('showTime', 'Show Chat Time')}${chk('pagePerPrompt', 'New page for each prompt')}${chk('citeLinks', 'Include cited source links')}
        <label class="rw">Role display ${sel('roleDisplay', [['both', 'Avatar + name'], ['name', 'Name only'], ['avatar', 'Avatar only']])}</label></div>
      <details class="sec"><summary>PDF settings</summary>
        <label class="rw">File name ${sel('fileFormat', FILENAME_FORMATS.map((f) => [f, f + '.pdf']))}</label>
        <label class="rw">Page ${sel('page', PAGE_SIZES.map((p) => [p, p]))}</label>
        <div class="rw">Orientation ${seg('orientation', [['portrait', 'Portrait'], ['landscape', 'Landscape']])}</div>
        <label class="rw">Scale ${sel('scale', [50, 75, 80, 90, 100, 110, 125, 150].map((n) => [n, n + '%']))}</label>
        ${chk('pageNums', 'Include page numbers')}<div class="rw">Page no. position ${seg('pageNumPos', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']])}</div>
        ${chk('coverCount', 'Show message count')}
        <div class="rw">Theme <span class="sw">${Object.entries(THEMES).map(([k, t]) => `<button type="button" data-th="${k}" title="${t.label}" class="${S.theme === k ? 'on' : ''}" style="background:${t.bg};color:${t.user}"></button>`).join('')}</span></div>
        <button type="button" class="ghost sm" id="pReset">Reset to defaults</button></details>
      <div class="arow sp"><label class="ck"><input type="checkbox" id="pNo"> Don't ask again</label><span><button class="ghost" data-x="0">Cancel</button> <button class="go" data-x="1">Export PDF</button></span></div></div>`;
    document.body.appendChild(d);
    const read = () => {
      d.querySelectorAll('input[data-k]').forEach((el) => { S[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; });
      d.querySelectorAll('select[data-k]').forEach((el) => { S[el.dataset.k] = el.dataset.k === 'scale' ? Number(el.value) : el.value; });
      d.querySelectorAll('.seg[data-k]').forEach((el) => { const on = el.querySelector('.on'); if (on) S[el.dataset.k] = on.dataset.v; });
    };
    d.onclick = (e) => {
      const t = e.target;
      const sb = t.closest('.seg button');
      if (sb) { sb.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === sb)); return; }
      const th = t.closest('button[data-th]');
      if (th) { S.theme = th.dataset.th; d.querySelectorAll('button[data-th]').forEach((b) => b.classList.toggle('on', b === th)); return; }
      if (t.closest('#pReset')) {
        Object.assign(S, EXPORT_DEFAULTS, { theme: 'light', page: 'A4' });
        d.remove(); resolve(pdfOptionsDialog()); return;
      }
      const b = t.closest('button[data-x]'); if (!b) return;
      if (b.dataset.x === '1') {
        read();
        const nt = d.querySelector('#pTitle').value.trim(); if (nt) conv.title = nt;
        if (d.querySelector('#pNo').checked) S.pdfAsk = false;
        persist(); renderPreview();
        d.remove(); resolve(true);
      } else { d.remove(); resolve(false); }
    };
  });
}

/** Jobs started from the right-click menu: ?do=preview|md|json|docx|pdf|notion */
async function runContextAction(act) {
  if (!act || act === 'preview') return;
  if (!['md', 'json', 'docx', 'pdf', 'notion'].includes(act)) return;
  settings.format = act;   // one-off: not saved as your default format
  document.querySelectorAll('input[name=format]').forEach((r) => { r.checked = r.value === act; });
  syncAction(); renderFmt();
  await sleep(400);
  if (act === 'pdf' && settings.pdfAsk !== false && !(await pdfOptionsDialog())) return;
  const ok = await doDownload();
  if (ok && (act === 'md' || act === 'json' || act === 'docx')) successDialog();
}
