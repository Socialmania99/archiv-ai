// Conversation -> Markdown / TXT / JSON / HTML. Pure functions, no DOM needed.
import { parseBlocks, blocksToText, applyThinking } from './markdown.js';

export const FONTS = {
  'Segoe UI': "'Segoe UI', system-ui, -apple-system, Roboto, sans-serif",
  Calibri: "Calibri, 'Segoe UI', sans-serif",
  Arial: 'Arial, Helvetica, sans-serif',
  Georgia: "Georgia, 'Times New Roman', serif",
  'Times New Roman': "'Times New Roman', Times, serif",
  Verdana: 'Verdana, Geneva, sans-serif'
};

export const THEMES = {
  light:    { label: 'Light',       bg: '#ffffff', fg: '#1f2328', muted: '#6b7280', line: '#e5e7eb', code: '#f6f8fa', inline: '#f3f4f6', user: '#4f46e5', ai: '#10b981', link: '#2563eb' },
  dark:     { label: 'Dark',        bg: '#0f1117', fg: '#e6e8ee', muted: '#9aa3b2', line: '#2a2f3a', code: '#171b24', inline: '#1d2230', user: '#818cf8', ai: '#34d399', link: '#8ab4ff' },
  note:     { label: 'Note',        bg: '#fffbe6', fg: '#3a3524', muted: '#8c8460', line: '#efe3a8', code: '#fff3bf', inline: '#fdf0b0', user: '#d97706', ai: '#65a30d', link: '#b45309' },
  sepia:    { label: 'Old Paper',   bg: '#f5ecd9', fg: '#433422', muted: '#8a7650', line: '#dccdb0', code: '#ece0c4', inline: '#e8dcc0', user: '#9a5b13', ai: '#4d7c0f', link: '#8a4b08' },
  sakura:   { label: 'Sakura',      bg: '#fff5f8', fg: '#3b2230', muted: '#a0708a', line: '#f3cfdb', code: '#ffe9f0', inline: '#ffe2ec', user: '#d6457a', ai: '#9d4edd', link: '#c2185b' },
  bluemist: { label: 'Blue Mist',   bg: '#eef6fc', fg: '#1d3347', muted: '#5f7f98', line: '#c9dff0', code: '#e1eef8', inline: '#d9e9f6', user: '#2f80c0', ai: '#0d9488', link: '#1d6fb0' },
  green:    { label: 'Fresh Green', bg: '#eef8f0', fg: '#1d3a28', muted: '#5f8a6e', line: '#c9e6d2', code: '#e0f1e5', inline: '#d6ecdd', user: '#2e8b57', ai: '#0f766e', link: '#1f7a45' },
  lavender: { label: 'Lavender',    bg: '#f3eefc', fg: '#2e2447', muted: '#8473a8', line: '#dcd0f2', code: '#e9e0f8', inline: '#e3d8f6', user: '#7c4dcc', ai: '#c026d3', link: '#6b3fc0' }
};

export const PAGE_SIZES = ['A2', 'A3', 'A4', 'A5', 'A6', 'Letter', 'Legal'];
export const FILENAME_FORMATS = ['Title', 'Title_Time', 'Time_Title', 'Platform_Title', 'Title_Platform', 'Platform_Title_Time', 'Title_Time_Platform', 'Time_Platform_Title', 'Platform_Time'];
export const FONT_SIZES = { small: 10, medium: 11, large: 13 };

/** Everything the Export settings page controls. Stored in chrome.storage.sync under `settings`. */
export const EXPORT_DEFAULTS = {
  // general
  fileFormat: 'Platform_Title_Time', thinking: true, showTime: true, srcUrl: true, fontSize: 'medium', mdImages: 'ask',
  // PDF cover
  cover: false, coverTitle: true, coverAuthor: '', toc: false, tocMode: 'all', coverTime: true, coverLink: false, coverCount: true,
  // PDF content
  citeLinks: true, roleDisplay: 'both', pagePerPrompt: false,
  // PDF print
  orientation: 'portrait', scale: 100, mTop: 18, mRight: 18, mBottom: 18, mLeft: 18, pageNums: true, pageNumPos: 'right',
  brandPdf: false, minimalV: 1, footerOn: false, footerText: ''
};

/** v1.2.0 look: only the title, prompts and replies. Older saved choices are reset once; the toggles still work afterwards. */
export function migrateSettings(s) {
  if (!s || s.minimalV === 1) return s;
  return { ...s, header: false, brandPdf: false, cover: false, toc: false, pageNumPos: 'right', minimalV: 1 };
}

export const DEFAULT_STYLE = { font: 'Segoe UI', size: 11, color: '#1f2328', page: 'A4', header: false, theme: 'light', ...EXPORT_DEFAULTS };

/** Resolve palette. Custom text colour only applies to the light theme. */
export function palette(style = DEFAULT_STYLE) {
  const t = { ...(THEMES[style.theme] || THEMES.light) };
  if ((style.theme || 'light') === 'light' && /^#[0-9a-f]{6}$/i.test(style.color || '')) t.fg = style.color;
  return t;
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const safeUrl = (u) => (/^(https?:|mailto:)/i.test(u) ? u : '');
const safeImg = (u) => (/^https?:/i.test(u) || /^data:image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml);base64,/i.test(u) ? u : '');

/** Local 'YYYY-MM-DD HH:MM:SS' for a message time. */
export function localTs(iso) { const d = new Date(iso); if (isNaN(d)) return ''; const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; }
export const modelLabel = (m) => (m && m.role !== 'user' ? [m.model, m.effort].filter(Boolean).join(' \u00b7 ') : '');
export function roleName(role, conv, m) { return role === 'section' ? '' : role === 'user' ? 'You' : ((m && m.siteName) || conv.siteName || 'AI'); }

/** keep = 'both' | 'assistant' | 'user' ; selected = Set of message indexes or null (all) */
export function pickMessages(conv, keep = 'both', selected = null) {
  return conv.messages.filter((m) => (m.role === 'section' || keep === 'both' || m.role === keep) && (!selected || selected.has(m.i)));
}

/** "2025-03-04" or, with time, "2025-03-04 14:05" in the viewer's local time. */
export function stamp(iso, withTime = false) {
  const d = new Date(iso);
  if (isNaN(d)) return String(iso || '').slice(0, 10);
  const p = (n) => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return withTime ? `${day} ${p(d.getHours())}:${p(d.getMinutes())}` : day;
}
const showUrl = (style) => style.srcUrl !== false;

export function toMarkdownDoc(conv, msgs, style = DEFAULT_STYLE) {
  const lines = ['# ' + conv.title, ''];
  if (style.header) lines.push(`> Exported from ${conv.siteName} on ${stamp(conv.exportedAt, style.showTime !== false)}${conv.url && showUrl(style) ? ' · ' + conv.url : ''}`, '');
  for (const m of msgs) {
    if (m.role === 'section') lines.push('# ' + m.markdown, '');
    else lines.push('## ' + roleName(m.role, conv, m) + (modelLabel(m) ? ' (' + modelLabel(m) + ')' : ''), '', applyThinking(m.markdown, style.thinking !== false), '');
  }
  return lines.join('\n').trim() + '\n';
}

export function toTextDoc(conv, msgs, style = DEFAULT_STYLE) {
  const lines = [conv.title, '='.repeat(Math.min(conv.title.length, 60))];
  if (style.header) lines.push(`Exported from ${conv.siteName} on ${stamp(conv.exportedAt, style.showTime !== false)}`);
  lines.push('');
  for (const m of msgs) {
    if (m.role === 'section') lines.push('', m.markdown.toUpperCase(), '-'.repeat(Math.min(m.markdown.length, 60)), '');
    else lines.push(roleName(m.role, conv, m).toUpperCase() + (modelLabel(m) ? ' (' + modelLabel(m) + ')' : '') + ':', blocksToText(parseBlocks(applyThinking(m.markdown, style.thinking !== false))), '');
  }
  return lines.join('\n').trim() + '\n';
}

export function toJsonDoc(conv, msgs) {
  return JSON.stringify({
    title: conv.title, site: conv.site, url: conv.url, exportedAt: conv.exportedAt,
    messages: msgs.map((m) => {
      const images = [...String(m.markdown || '').matchAll(/!\[([^\]]*)\]\((https?:[^)\s]+)\)/g)].map((x) => ({ alt: x[1], url: x[2] }));
      return images.length ? { role: m.role, markdown: m.markdown, images } : { role: m.role, markdown: m.markdown };
    })
  }, null, 2);
}

// ---------- HTML ----------
let STRIP_LINKS = false;
export function inlineHtml(inl) {
  return inl.map((r) => {
    if (r.t === 'br') return '<br>';
    if (r.t === 'img') { const s = safeImg(r.src); return s ? `<img src="${esc(s)}" alt="${esc(r.alt)}">` : `[${esc(r.alt || 'image')}]`; }
    let h = esc(r.s);
    if (r.code) h = `<code>${h}</code>`;
    if (r.b) h = `<strong>${h}</strong>`;
    if (r.i) h = `<em>${h}</em>`;
    if (r.href && !STRIP_LINKS) { const u = safeUrl(r.href); if (u) h = `<a href="${esc(u)}" rel="noopener noreferrer">${h}</a>`; }
    return h;
  }).join('');
}

export function blocksHtml(blocks) {
  return blocks.map((b) => {
    switch (b.t) {
      case 'h': return `<h${Math.min(b.level + 2, 6)}>${inlineHtml(b.inl)}</h${Math.min(b.level + 2, 6)}>`;
      case 'p': return `<p>${inlineHtml(b.inl)}</p>`;
      case 'hr': return '<hr>';
      case 'code': return `<pre><code>${esc(b.text)}</code></pre>`;
      case 'quote': return `<blockquote>${blocksHtml(b.blocks)}</blockquote>`;
      case 'gallery': return `<div class="gallery">${b.items.map((it) => { const u = safeImg(it.src); return `<figure>${u ? `<img src="${esc(u)}" alt="${esc(it.alt)}">` : ''}${it.cap ? `<span class="srcpill">${esc(it.cap)}</span>` : ''}${it.alt ? `<figcaption>${esc(it.alt)}</figcaption>` : ''}</figure>`; }).join('')}</div>`;
      case 'card': return `<div class="wcard">${b.title ? `<div class="wtitle">${esc(b.title)}</div>` : ''}${blocksHtml(b.blocks)}</div>`;
      case 'file': return `<div class="filecard"><span class="fi">📄</span><span><b>${esc(b.name)}</b>${b.size ? `<small>${esc(b.size)}</small>` : ''}</span></div>`;
      case 'ul': case 'ol': return `<${b.t}>${b.items.map((it) => `<li>${blocksHtml(it.blocks)}</li>`).join('')}</${b.t}>`;
      case 'table':
        return `<table><thead><tr>${b.head.map((c) => `<th>${inlineHtml(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${inlineHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      default: return '';
    }
  }).join('\n');
}

const svgUri = (s) => 'data:image/svg+xml,' + encodeURIComponent(s);
/** Round letter avatar as a data URI (works in every export, no network). */
export function letterAvatar(letter, color) {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill="${color}"/><text x="20" y="27" font-family="Arial,sans-serif" font-size="20" font-weight="700" text-anchor="middle" fill="#fff">${esc(letter)}</text></svg>`);
}
function avatarFor(m, conv, style) {
  const av = style.avatars || {};
  if (m.role === 'user') return av.user || letterAvatar('Y', '#4f46e5');
  const c = (globalThis.CV && CV.colorFor && CV.colorFor(conv.site)) || '#10b981';
  return av.ai || letterAvatar(((m.siteName || conv.siteName || 'AI')[0] || 'A').toUpperCase(), c);
}
function roleHtml(m, conv, style) {
  const name = roleName(m.role, conv, m), mode = style.roleDisplay || 'both';
  const av = `<span class="av" style="background-image:url('${avatarFor(m, conv, style)}')"></span>`;
  const mdl = modelLabel(m) ? ` <span class="md">${esc(modelLabel(m))}</span>` : '', ts = m.ts && style.showTime !== false ? `<span class="ts">${esc(localTs(m.ts))}</span>` : '';
  if (mode === 'both') return `<div class="role">${av}${esc(name)}${mdl}${ts}</div>`;
  return mode === 'avatar' ? `<div class="role" title="${esc(name)}">${av}</div>` : `<div class="role">${esc(name)}${mdl}${ts}</div>`;
}

export function conversationBodyHtml(conv, msgs, style = DEFAULT_STYLE) {
  STRIP_LINKS = style.citeLinks === false;
  try {
    const metaUrl = safeUrl(conv.url || '') && showUrl(style) ? ` · <a href="${esc(conv.url)}">${esc(conv.url)}</a>` : '';
    const head = `<h1>${esc(conv.title)}</h1>` + (style.header
      ? `<p class="meta">Exported from ${esc(conv.siteName)} on ${esc(stamp(conv.exportedAt, style.showTime !== false))}${STRIP_LINKS ? '' : metaUrl}</p>`
      : '');
    const body = msgs.map((m) => m.role === 'section' ? `<h2 class="docsec">${esc(m.markdown)}</h2>`
      : `<section class="msg ${m.role}" id="m${m.i}">${roleHtml(m, conv, style)}<div class="bubble">${blocksHtml(parseBlocks(applyThinking(m.markdown, style.thinking !== false, true)))}</div></section>`).join('\n');
    return head + body;
  } finally { STRIP_LINKS = false; }
}

const mm = (v, d) => { const n = Number(v); return Math.min(60, Math.max(0, Number.isFinite(n) ? n : d)); };
export const pageSizeCss = (style) => `${PAGE_SIZES.includes(style.page) ? style.page : 'A4'} ${style.orientation === 'landscape' ? 'landscape' : 'portrait'}`;
const pageMargin = (style) => `${mm(style.mTop, 18)}mm ${mm(style.mRight, 18)}mm ${mm(style.mBottom, 18)}mm ${mm(style.mLeft, 18)}mm`;

export function styleCss(style = DEFAULT_STYLE) {
  const stack = FONTS[style.font] || FONTS['Segoe UI'];
  const p = palette(style);
  const zoom = Math.min(1.5, Math.max(0.5, (Number(style.scale) || 100) / 100));
  return `
@page { size: ${pageSizeCss(style)}; margin: ${pageMargin(style)}; background: ${p.bg}; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html { background: ${p.bg}; }
body { font-family: ${stack}; font-size: ${Number(style.size) || 11}pt; color: ${p.fg}; background: ${p.bg}; line-height: 1.55; margin: 0 auto; max-width: 820px; padding: 24px; }
h1 { font-size: 1.7em; margin: 0 0 .2em; } .meta { color: ${p.muted}; font-size: .85em; margin: 0 0 1.4em; }
h2.docsec { font-size: 1.35em; margin: 1.6em 0 .6em; padding-bottom: .25em; border-bottom: 2px solid ${p.user}; }
h3,h4,h5,h6 { margin: 1em 0 .4em; line-height: 1.25; }
.msg { margin: 0 0 1.5em; break-inside: auto; }
.msg.user { margin-left: 18%; } .msg.user .bubble { background: ${p.inline || '#f6f7f9'}; border-radius: 14px; padding: .2em 1em; }
.msg.user .filecard { display: flex; width: fit-content; margin-left: auto; }
.msg.user .role { flex-direction: row-reverse; } .msg.user .role .ts { margin: 0 .3em 0 0; }
.role { display: flex; align-items: center; gap: .5em; font-weight: 600; font-size: .85em; color: ${p.fg}; margin: 0 0 .4em; }
.role .av { display: inline-block; flex: none; width: 1.9em; height: 1.9em; border-radius: 50%; background-size: cover; background-position: center; background-color: #fff; }
p { margin: .5em 0; } ul, ol { margin: .4em 0; padding-left: 1.5em; }
code { font-family: Consolas, 'SFMono-Regular', Menlo, monospace; font-size: .92em; }
pre { margin: .6em 0; padding: 0; white-space: pre-wrap; word-break: break-word; font-family: Consolas, 'SFMono-Regular', Menlo, monospace; font-size: .92em; }
pre code { background: none; padding: 0; }
.wcard { border: 1px solid ${p.line || '#d1d5db'}; border-radius: 14px; padding: 14px 16px; margin: .9em 0; background: ${p.inline || '#f9fafb'}; break-inside: avoid; }
.wcard .wtitle { font-weight: 700; margin-bottom: .4em; }
.wcard table { margin: .4em 0; }
.gallery { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin: .8em 0; break-inside: avoid; }
.gallery figure { margin: 0; position: relative; }
.gallery img { width: 100%; display: block; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 12px; background: ${p.inline || '#f3f4f6'}; }
.gallery .srcpill { position: absolute; left: 8px; top: calc(75% - 30px); font-size: .68em; padding: 2px 9px; border-radius: 99px; background: rgba(15,23,42,.62); color: #fff; max-width: 80%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.gallery figcaption { font-weight: 700; font-size: .92em; padding: .35em .1em 0; }
.filecard { display: inline-flex; align-items: center; gap: 10px; border: 1px solid ${p.line}; border-radius: 12px; padding: .5em .9em; margin: .3em 0; }
.filecard .fi { font-size: 1.4em; } .filecard b { display: block; font-size: .92em; } .filecard small { color: ${p.muted}; }
.role .ts { margin-left: auto; font-weight: 400; font-size: .85em; color: ${p.muted}; padding: .05em .5em; }
.role .md { font-weight: 400; text-transform: none; letter-spacing: 0; opacity: .85; }
blockquote { margin: .6em 0; padding: .1em 1em; border-left: 3px solid ${p.muted}; color: ${p.muted}; }
table { border-collapse: collapse; margin: .6em 0; width: 100%; break-inside: avoid; } th, td { border: 1px solid ${p.line}; padding: .35em .6em; text-align: left; vertical-align: top; } th { background: ${p.inline}; }
img { max-width: 100%; height: auto; border-radius: 6px; } a { color: ${p.link}; } hr { border: 0; border-top: 1px solid ${p.line}; margin: 1em 0; }
@media print { img { max-height: 240mm; object-fit: contain; break-inside: avoid; } body { padding: 0; max-width: none; zoom: ${zoom}; } a { text-decoration: none; } }`;
}

const LOGO_SVG = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><rect width='24' height='24' rx='6' fill='#6d4aff'/><path d='M6 8h12v3H6zM7 11h10v6a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z' fill='white'/></svg>";
const LOGO = encodeURIComponent(LOGO_SVG);
const cssStr = (t, n) => String(t).replace(/[\\"\n\r{}<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/** One-line label for the contents list: first line of the message, markdown stripped. */
function oneLine(md, n = 90) {
  const l = applyThinking(md, false).split('\n').map((s) => s.replace(/^[#>\-*\d.)\s`]+/, '').replace(/[*_`]/g, '').trim()).find(Boolean) || '';
  return l.length > n ? l.slice(0, n - 1) + '…' : l;
}

function coverHtml(conv, msgs, style) {
  const n = msgs.filter((m) => m.role !== 'section').length;
  const rows = [];
  if (style.coverTime !== false) rows.push(['Exported', stamp(conv.exportedAt, true)]);
  if (style.coverCount !== false) rows.push(['Messages', String(n)]);
  if (style.coverLink && safeUrl(conv.url || '')) rows.push(['Original chat', `<a href="${esc(conv.url)}">${esc(conv.url)}</a>`]);
  const author = String(style.coverAuthor || '').trim();
  return `<div class="cover"><img class="cv-logo" alt="" src="data:image/svg+xml,${LOGO}">` +
    (style.coverTitle !== false ? `<h1 class="cv-title">${esc(conv.title)}</h1>` : '') +
    `<div class="cv-site">${esc(conv.siteName)}</div>` +
    (author ? `<div class="cv-author">${esc(author)}</div>` : '') +
    (rows.length ? `<table class="cv-meta">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>` : '') + `</div>`;
}

function tocHtml(conv, msgs, style) {
  const items = msgs.filter((m) => m.role !== 'section' && (style.tocMode !== 'prompts' || m.role === 'user'));
  if (!items.length) return '';
  return `<div class="toc"><h2>Contents</h2><ol>${items.map((m) => `<li><a href="#m${m.i}"><b>${esc(roleName(m.role, conv, m))}</b> ${esc(oneLine(m.markdown))}</a></li>`).join('')}</ol></div>`;
}

/** PDF-only rules: header/footer margin boxes (Chrome 131+), cover, contents, one prompt per page. */
export function printCss(conv, style) {
  const p = palette(style);
  const font = `9pt 'Segoe UI', system-ui, sans-serif`;
  const rules = [];
  if (style.brandPdf !== false) {
    rules.push(`@top-left { content: url("data:image/svg+xml,${LOGO}"); vertical-align: middle; width: 16px; }`,
      `@top-center { content: "Archiv AI"; font: 700 ${font}; color: #6d4aff; }`,
      `@top-right { content: "${cssStr(conv.siteName, 40)} · ${cssStr(conv.title, 50)}"; font: ${font}; color: ${p.muted}; }`);
  }
  const numOn = style.pageNums !== false;
  const numBox = { left: '@bottom-left', right: '@bottom-right' }[style.pageNumPos] || '@bottom-center';
  if (numOn) rules.push(`${numBox} { content: counter(page) " / " counter(pages); font: ${font}; color: ${p.muted}; }`);
  const foot = cssStr(style.footerText || '', 120);
  if (style.footerOn && foot) {
    const box = !numOn ? '@bottom-center' : numBox === '@bottom-left' ? '@bottom-right' : '@bottom-left';
    rules.push(`${box} { content: "${foot}"; font: ${font}; color: ${p.muted}; }`);
  }
  return `
@page { ${rules.join('\n  ')} }
.pp .msg.user:not(:first-of-type) { break-before: page; }
.cover { break-after: page; text-align: center; padding-top: 22vh; }
.cover .cv-logo { width: 72px; height: 72px; }
.cover .cv-title { font-size: 2.3em; margin: .5em 0 .15em; line-height: 1.15; }
.cover .cv-site { color: ${p.muted}; font-size: 1.1em; }
.cover .cv-author { margin-top: 1.4em; font-weight: 700; }
.cover .cv-meta { width: auto; margin: 2em auto 0; border-collapse: collapse; text-align: left; }
.cover .cv-meta th { background: none; color: ${p.muted}; font-weight: 600; border: 0; padding: .2em 1.2em .2em 0; }
.cover .cv-meta td { border: 0; padding: .2em 0; }
.toc { break-after: page; } .toc h2 { margin: 0 0 .6em; } .toc ol { padding-left: 1.4em; } .toc li { margin: .3em 0; } .toc a { color: ${p.fg}; text-decoration: none; } .toc b { color: ${p.user}; margin-right: .4em; }`;
}

export function toHtmlDoc(conv, msgs, style = DEFAULT_STYLE) {
  const pdf = !!style.pdf || !!style.brand;
  const s = style.brand && !style.pdf ? { ...style, pdf: true, brandPdf: true } : style;
  const pre = s.pdf ? (s.cover ? coverHtml(conv, msgs, s) : '') + (s.toc ? tocHtml(conv, msgs, s) : '') : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(conv.title)}</title><style>${styleCss(s)}${pdf ? printCss(conv, s) : ''}</style></head>
<body${s.pdf && s.pagePerPrompt ? ' class="pp"' : ''}>${pre}${conversationBodyHtml(conv, msgs, s)}</body></html>`;
}

export function safeFilename(s, max = 80) {
  return String(s).replace(/[\\/:*?"<>|\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) || 'chat';
}

export function makeFilename(template, conv, ext, preset = 'Platform_Title_Time') {
  const time = stamp(conv.exportedAt, true).replace(/-/g, '').replace(' ', '-').replace(':', '');
  let name;
  if (template && template.trim()) {
    name = template.replace('{site}', conv.siteName).replace('{title}', conv.title).replace('{date}', stamp(conv.exportedAt)).replace('{time}', time);
  } else {
    const parts = { Platform: conv.siteName, Title: conv.title, Time: time };
    const fmt = FILENAME_FORMATS.includes(preset) ? preset : 'Platform_Title_Time';
    name = fmt.split('_').map((k) => parts[k]).join('_');
  }
  return safeFilename(name) + '.' + ext;
}

export function stats(msgsAll) {
  const msgs = msgsAll.filter((m) => m.role !== 'section');
  const text = msgs.map((m) => m.markdown).join(' ');
  const words = (text.match(/\S+/g) || []).length;
  return { messages: msgs.length, words, tokens: Math.ceil(text.length / 4) };
}
