// Export settings panel for the dashboard (Settings > Export). Builds the controls from a schema,
// stores into chrome.storage.sync `settings` (the same object the export page reads) and offers a live PDF preview.
import { EXPORT_DEFAULTS, migrateSettings, THEMES, PAGE_SIZES, FILENAME_FORMATS, toHtmlDoc, makeFilename } from './render.js';
import { makeSamples } from './sample.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const seg = (...p) => p.map(([v, l]) => [v, l]);

const GROUPS = [
  { id: 'general', title: 'Export settings', note: 'Shared defaults for all export formats.', rows: [
    ['sel', 'fileFormat', 'Export filename format', FILENAME_FORMATS.map((f) => [f, f])],
    ['tog', 'thinking', 'Include thinking content'],
    ['tog', 'showTime', 'Show chat time'],
    ['tog', 'srcUrl', 'Include source URL'],
    ['seg', 'fontSize', 'Font size', seg(['small', 'Small'], ['medium', 'Medium'], ['large', 'Large'])],
    ['sel', 'mdImages', 'Markdown image saving', seg(['ask', 'Ask every time'], ['zip', 'Compressed images in ZIP'], ['base64', 'Embed images as Base64'], ['url', 'Keep original URLs'])]
  ] },
  { id: 'cover', title: 'PDF cover settings', rows: [
    ['tog', 'cover', 'Show cover info'],
    ['tog', 'coverTitle', 'Show conversation title', 'cover'],
    ['txt', 'coverAuthor', 'Author', 'Leave blank to hide', 'cover'],
    ['tog', 'toc', 'Show table of contents'],
    ['seg', 'tocMode', 'Contents list', seg(['all', 'All messages'], ['user', 'My prompts only']), 'toc'],
    ['tog', 'coverTime', 'Show export time', 'cover'],
    ['tog', 'coverLink', 'Show original chat link', 'cover'],
    ['tog', 'coverCount', 'Show message count', 'cover']
  ] },
  { id: 'content', title: 'PDF content settings', rows: [
    ['tog', 'citeLinks', 'Include cited source links'],
    ['seg', 'roleDisplay', 'Role display', seg(['both', 'Avatar + name'], ['name', 'Name only'], ['avatar', 'Avatar only'])],
    ['tog', 'pagePerPrompt', 'New page for each prompt']
  ] },
  { id: 'print', title: 'PDF print settings', rows: [
    ['themes'],
    ['sel', 'page', 'Page size', PAGE_SIZES.map((p) => [p, p])],
    ['seg', 'orientation', 'Orientation', seg(['portrait', 'Portrait'], ['landscape', 'Landscape'])],
    ['sel', 'scale', 'Content scale', [50, 75, 80, 90, 100, 110, 125, 150].map((n) => [n, n + '%']), null, true],
    ['margins'],
    ['tog', 'pageNums', 'Include page numbers'],
    ['seg', 'pageNumPos', 'Page number position', seg(['left', 'Left'], ['center', 'Center'], ['right', 'Right']), 'pageNums'],
    ['tog', 'brandPdf', 'Archiv AI header (logo and source)'],
    ['tog', 'footerOn', 'Custom footer text'],
    ['txt', 'footerText', 'Your footer text', 'Your footer text', 'footerOn']
  ] }
];

export async function mountExportSettings(host) {
  let s = { ...EXPORT_DEFAULTS, theme: 'light', page: 'A4' };
  try { const { settings } = await chrome.storage.sync.get('settings'); s = { ...s, ...(migrateSettings(settings) || {}) }; } catch { /* defaults */ }
  const save = async () => {
    try { const { settings } = await chrome.storage.sync.get('settings'); await chrome.storage.sync.set({ settings: { ...(settings || {}), ...s } }); } catch { /* ignore */ }
  };

  const row = (r) => {
    const [kind, key, label, a, dep, num] = r;
    if (kind === 'tog') { const d = r[3]; return `<div class="xrow"${d ? ' data-dep="' + d + '"' : ''}><span class="xl">${esc(label)}</span><label class="xsw"><input type="checkbox" data-k="${key}"${s[key] ? ' checked' : ''}><i></i></label></div>`; }
    if (kind === 'sel') return `<div class="xrow"${dep ? ' data-dep="' + dep + '"' : ''}><span class="xl">${esc(label)}</span><select data-k="${key}"${num ? ' data-num="1"' : ''}>${a.map(([v, l]) => `<option value="${esc(v)}"${String(s[key]) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
    if (kind === 'seg') return `<div class="xrow"${dep ? ' data-dep="' + dep + '"' : ''}><span class="xl">${esc(label)}</span><div class="xseg" data-k="${key}">${a.map(([v, l]) => `<button type="button" data-v="${esc(v)}" class="${s[key] === v ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>`;
    if (kind === 'txt') return `<div class="xrow"${dep ? ' data-dep="' + dep + '"' : ''}><span class="xl">${esc(label)}</span><input type="text" data-k="${key}" value="${esc(s[key] || '')}" placeholder="${esc(a || '')}"></div>`;
    if (kind === 'themes') return `<div class="xrow xcol"><span class="xl">Theme</span><div class="xthemes">${Object.entries(THEMES).map(([id, t]) => `<button type="button" data-theme="${id}" class="xth${s.theme === id ? ' on' : ''}" style="--bg:${t.bg};--fg:${t.fg};--ac:${t.user}"><b>Aa</b><span>${esc(t.label)}</span></button>`).join('')}</div></div>`;
    if (kind === 'margins') return `<div class="xrow xcol"><span class="xl">Margins <button type="button" class="xlink" id="xmReset">Reset</button></span><div class="xmargins">${[['mTop', 'Top (mm)'], ['mRight', 'Right (mm)'], ['mBottom', 'Bottom (mm)'], ['mLeft', 'Left (mm)']].map(([k, l]) => `<label><small>${l}</small><input type="number" min="0" max="60" step="1" data-k="${k}" data-num="1" value="${s[k]}"></label>`).join('')}</div></div>`;
    return '';
  };

  host.innerHTML = GROUPS.map((g) => `<div class="card glass-in xcard" data-g="${g.id}"><h3>${esc(g.title)}</h3>${g.note ? `<p class="muted small">${esc(g.note)}</p>` : ''}${g.rows.map(row).join('')}</div>`).join('') +
    `<div class="xbar"><button class="primary" id="xPreview">Preview</button><button id="xReset">Reset to defaults</button></div>
     <div class="xmodal" id="xModal" hidden><div class="xbox"><div class="xhead"><b>Preview</b><button id="xClose" aria-label="Close">✕</button></div><iframe id="xFrame" title="Preview"></iframe></div></div>`;

  const sync = () => host.querySelectorAll('[data-dep]').forEach((el) => { el.classList.toggle('off', !s[el.dataset.dep]); });
  sync();

  host.addEventListener('change', (e) => {
    const el = e.target.closest('[data-k]'); if (!el || el.classList.contains('xseg')) return;
    s[el.dataset.k] = el.type === 'checkbox' ? el.checked : (el.dataset.num ? Number(el.value) : el.value);
    sync(); save();
  });
  host.addEventListener('input', (e) => {
    const el = e.target.closest('input[type=text][data-k]'); if (!el) return;
    s[el.dataset.k] = el.value; save();
  });
  host.addEventListener('click', (e) => {
    const b = e.target.closest('.xseg button');
    if (b) { const k = b.parentElement.dataset.k; s[k] = b.dataset.v; if (k === 'fontSize') s.size = ({ small: 10, medium: 11, large: 13 })[b.dataset.v]; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); sync(); save(); return; }
    const th = e.target.closest('.xth');
    if (th) { s.theme = th.dataset.theme; host.querySelectorAll('.xth').forEach((x) => x.classList.toggle('on', x === th)); save(); return; }
    if (e.target.id === 'xmReset') { ['mTop', 'mRight', 'mBottom', 'mLeft'].forEach((k) => { s[k] = EXPORT_DEFAULTS[k]; host.querySelector(`[data-k=${k}]`).value = s[k]; }); save(); return; }
    if (e.target.id === 'xReset') {
      Object.assign(s, EXPORT_DEFAULTS, { theme: 'light', page: 'A4' });
      mountExportSettings(host); save(); return;
    }
    if (e.target.id === 'xPreview') {
      const c = makeSamples()[0];
      const conv = { ...c, siteName: c.siteName || 'ChatGPT', exportedAt: new Date().toISOString(), url: c.url || 'https://chatgpt.com/c/preview' };
      const doc = toHtmlDoc(conv, conv.messages, { font: 'Segoe UI', size: ({ small: 10, medium: 11, large: 13 })[s.fontSize] || 11, color: '#1f2328', header: !!s.srcUrl, ...s, pdf: true });
      host.querySelector('#xFrame').srcdoc = doc;
      host.querySelector('#xModal').hidden = false; return;
    }
    if (e.target.id === 'xClose' || e.target.id === 'xModal') host.querySelector('#xModal').hidden = true;
  });
  return { makeFilename };
}
