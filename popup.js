import { initI18n, LANGS, getLangPref, setLangPref } from './lib/i18n.js';
import { avatarHtml } from './lib/avatar.js';
import { sendToTab, isInjectable } from './lib/inject.js';

const $ = (id) => document.getElementById(id);
let tab = null;
let site = null;

const tag = (text, warn) => { const s = document.createElement('span'); s.className = 'tag' + (warn ? ' warn' : ''); s.textContent = text; return s; };

function setIdle(name, msg) {
  $('sname').textContent = name;
  $('stitle').textContent = '';
  $('count').textContent = '–';
  $('tags').replaceChildren();
  $('status').textContent = msg;
  $('avatar').textContent = '?';
}

async function scan() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !isInjectable(tab.url)) {
    setIdle('Nothing to export here', 'Open a chat on ChatGPT, Claude, Gemini, DeepSeek, Grok, Perplexity or any other AI site, then click Archiv AI again.');
    return;
  }
  let info = null;
  try { info = await sendToTab(tab.id, tab.url, { type: 'scan' }); } catch { /* handled below */ }
  if (!info || !info.supported) {
    setIdle('Cannot read this tab', 'Reload the tab and try again. Some pages (store pages, PDF viewers) block extensions.');
    return;
  }
  site = info.site;
  $('sname').textContent = info.siteName;
  $('stitle').textContent = info.title || 'Untitled chat';
  $('count').textContent = String(info.count);
  $('countLbl').textContent = info.count === 1 ? 'message found' : 'messages found';
  const icon = globalThis.CV && CV.ICONS && CV.ICONS[info.site];
  if (icon) { const im = document.createElement('img'); im.src = icon; im.alt = ''; $('avatar').replaceChildren(im); $('avatar').classList.add('logo'); }
  else $('avatar').textContent = (info.siteName || '?')[0].toUpperCase();
  $('avatar').style.background = icon ? '#fff' : 'rgba(255,255,255,.22)';
  const tags = $('tags'); tags.replaceChildren();
  if (info.auto) tags.append(tag('AUTO-DETECTED'));
  else if (info.generic) tags.append(tag('GENERIC PAGE'));
  if (info.beta) tags.append(tag('BETA', true));
  const status = $('status');
  if (info.count === 0) {
    status.textContent = 'No messages detected. Scroll the chat into view, or click Teach Archiv AI and pick one of your messages and one reply.';
    $('fix').open = false;
  } else if (info.auto) {
    status.textContent = 'Found by auto-detect. Check the preview. If it looks off, use Teach Archiv AI.';
  } else if (info.beta) {
    status.textContent = 'This site is new in Archiv AI. If messages are missing, use Teach Archiv AI.';
  } else status.textContent = '';
  $('export').disabled = false;
  $('teach').disabled = false;
  loadMeter().catch(() => { $('meter').hidden = true; });
  const { selectorOverrides } = await chrome.storage.sync.get('selectorOverrides');
  const o = (selectorOverrides || {})[site] || {};
  $('selUser').value = o.user || '';
  $('selAsst').value = o.assistant || '';
}

$('export').onclick = async () => {
  $('export').disabled = true;
  $('export').textContent = 'Reading chat…';
  let res = null;
  // one-time, optional: lets Archiv AI save pictures that sites hide from the page (any site's CDN)
  try {
    const { askedAllSites } = await chrome.storage.local.get('askedAllSites');
    if (!askedAllSites && !(await chrome.permissions.contains({ origins: ['https://*/*'] }))) {
      await chrome.storage.local.set({ askedAllSites: true });
      await chrome.permissions.request({ origins: ['https://*/*'] });
    }
  } catch { /* declined or unavailable: export still works */ }
  try { res = await sendToTab(tab.id, tab.url, { type: 'export', autoload: $('autoload').checked }); } catch { /* shown below */ }
  if (res && res.ok) { window.close(); return; }
  $('export').disabled = false;
  $('export').textContent = 'Export this chat';
  $('status').textContent = res && res.error === 'no-messages'
    ? 'No messages found. Use Teach Archiv AI, or fix selectors below.'
    : 'Could not read this tab. Reload it and try again.';
};

$('teach').onclick = async () => {
  try { await sendToTab(tab.id, tab.url, { type: 'pick' }); window.close(); }
  catch { $('status').textContent = 'Could not start Teach mode on this tab. Reload it and try again.'; }
};

$('library').onclick = () => { chrome.runtime.sendMessage({ type: 'open-dashboard' }); window.close(); };

$('saveSel').onclick = async () => {
  if (!site) return;
  const { selectorOverrides } = await chrome.storage.sync.get('selectorOverrides');
  const all = selectorOverrides || {};
  all[site] = { user: $('selUser').value.trim() || undefined, assistant: $('selAsst').value.trim() || undefined };
  await chrome.storage.sync.set({ selectorOverrides: all });
  await scan();
};
$('resetSel').onclick = async () => {
  if (!site) return;
  const { selectorOverrides } = await chrome.storage.sync.get('selectorOverrides');
  const all = selectorOverrides || {};
  delete all[site];
  await chrome.storage.sync.set({ selectorOverrides: all });
  await scan();
};

scan().catch(() => setIdle('Something went wrong', 'Reload the tab and open Archiv AI again.'));

// ---------- token + context meter ----------
const LEVEL = { green: '#10b981', amber: '#f59e0b', red: '#ef4444' };
async function loadMeter() {
  const m = await sendToTab(tab.id, tab.url, { type: 'meter' });
  const box = $('meter');
  if (!m || !m.count) { box.hidden = true; return; }
  const K = CV.compactNum;
  box.hidden = false;
  $('mTok').textContent = '~' + K(m.total);
  $('mOf').textContent = `of ${K(m.window)} tokens`;
  $('mPct').textContent = (m.pct < 1 ? '<1' : Math.round(m.pct)) + '%';
  $('mFill').style.width = Math.min(100, m.pct) + '%';
  box.style.setProperty('--mc', LEVEL[m.level]);
  $('mSrc').textContent = m.source + (m.model ? ': ' + m.model : '');
  $('mLeft').textContent = `~${K(m.left)} left`;
  const sel = $('mWin');
  if (!sel.options.length) CV.WINDOW_CHOICES.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = v ? l + ' tokens' : 'Auto window'; sel.append(o); });
  [...sel.options].forEach((o) => { if (o.dataset.custom) o.remove(); });
  if (m.userSite && !CV.WINDOW_CHOICES.some((x) => x[0] === m.userSite)) { const o = document.createElement('option'); o.value = m.userSite; o.dataset.custom = '1'; o.textContent = K(m.userSite) + ' tokens (custom)'; sel.append(o); }
  sel.value = String(m.userSite || 0);
  sel.onchange = async () => {
    const { meterLimits } = await chrome.storage.sync.get('meterLimits');
    const all = meterLimits || {};
    if (+sel.value) all[m.site] = +sel.value; else delete all[m.site];
    await chrome.storage.sync.set({ meterLimits: all });
    loadMeter();
  };
  $('mShow').onclick = async () => {
    try { await sendToTab(tab.id, tab.url, { type: 'meter-show' }); window.close(); }
    catch { $('status').textContent = 'Could not add the live meter to this tab. Reload it and try again.'; }
  };
}

(async () => {
  const sel = $('uiLang');
  sel.innerHTML = LANGS.map(([c, n]) => `<option value="${c}">${n}</option>`).join('');
  sel.value = await getLangPref();
  sel.onchange = () => setLangPref(sel.value);
  initI18n();
})();

// ---- AI sites bar + search (all registry sites that have a page to open)
(async () => {
  const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let hidden = [];
  try { hidden = (await chrome.storage.sync.get('hiddenSites')).hiddenSites || []; } catch { /* none */ }
  const all = (CV.SITES || []).filter((x) => x.url && !hidden.includes(x.id));
  const open = (url) => chrome.tabs.create({ url });
  $('sicons').innerHTML = all.filter((x) => x.auto !== false).slice(0, 5).map((x) =>
    `<a href="${esc(x.url)}" data-url="${esc(x.url)}" title="${esc(x.name)}" aria-label="${esc(x.name)}">${avatarHtml(x.id, x.name, 24)}</a>`).join('');
  const panel = $('sPanel'), q = $('sQ'), list = $('sList');
  const draw = () => {
    const t = q.value.trim().toLowerCase();
    const rows = all.filter((x) => !t || (x.name + ' ' + x.hosts.join(' ') + ' ' + (CV.CATEGORIES?.[x.cat] || '')).toLowerCase().includes(t)).slice(0, 80);
    list.innerHTML = rows.length ? rows.map((x, i) =>
      `<a href="${esc(x.url)}" data-url="${esc(x.url)}" role="option" class="${i ? '' : 'cur'}">${avatarHtml(x.id, x.name, 22)}<span class="n">${esc(x.name)}</span><small>${esc(CV.CATEGORIES?.[x.cat] || '')}</small></a>`).join('')
      : '<div class="none">No tools match</div>';
  };
  const toggle = (on) => {
    panel.hidden = !on; $('sSearch').setAttribute('aria-expanded', String(on));
    if (on) { q.value = ''; draw(); q.focus(); }
  };
  $('sSearch').onclick = () => toggle(panel.hidden);
  q.addEventListener('input', draw);
  q.addEventListener('keydown', (e) => {
    const cur = list.querySelector('a.cur'), items = [...list.querySelectorAll('a')];
    if (e.key === 'Escape') { toggle(false); $('sSearch').focus(); }
    else if (e.key === 'Enter' && cur) { open(cur.dataset.url); window.close(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); const i = Math.max(0, Math.min(items.length - 1, items.indexOf(cur) + (e.key === 'ArrowDown' ? 1 : -1)));
      items.forEach((a, k) => a.classList.toggle('cur', k === i)); items[i]?.scrollIntoView({ block: 'nearest' });
    }
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-url]'); if (!a) return;
    e.preventDefault(); open(a.dataset.url); window.close();
  });
})();
