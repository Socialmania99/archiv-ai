// Service worker. Keeps no state in memory (MV3 workers sleep).
// Content script -> here -> stores payload -> opens export page.
import { sendToTab } from './lib/inject.js';
import { resolve } from './lib/i18n.js';
import { LOCALES } from './lib/locales.js';
import { redact } from './lib/redact.js';
import { DEFAULT_STYLE, toMarkdownDoc, toJsonDoc } from './lib/render.js';

const PREFIX = 'archiv:';
// [id, English label]; '-' is a separator. Labels are translated through lib/locales.js.
const MENU = [['preview', 'Open Preview'], ['md', 'Export as MD'], ['json', 'Export as JSON'], ['docx', 'Export as Word'], ['pdf', 'Export as PDF'], '-',
  ['notion', 'Sync to Notion'], '-', ['copy-md', 'Copy as MD'], ['copy-json', 'Copy as JSON'], '-', ['settings', 'Go to Settings']];

async function setupMenus() {
  let dict = {};
  try { const lang = resolve((await chrome.storage.sync.get('uiLang')).uiLang); dict = LOCALES[lang] || {}; } catch { /* English */ }
  chrome.contextMenus.removeAll(() => {
    MENU.forEach((m, n) => {
      const opts = m === '-' ? { id: PREFIX + 'sep' + n, type: 'separator' } : { id: PREFIX + m[0], title: dict[m[1]] || m[1] };
      chrome.contextMenus.create({ ...opts, contexts: ['page', 'action'] }, () => void chrome.runtime.lastError);
    });
  });
}
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync' && ch.uiLang) setupMenus(); });

// Pending exports now live in the dashboard Inbox until the user saves, exports or discards them.
chrome.runtime.onInstalled.addListener(() => setupMenus());
chrome.runtime.onStartup.addListener(() => { setupMenus(); dropCombined(); });

// Combined documents are one-off; they never sit in the Inbox.
async function dropCombined() {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => k.startsWith('pending:') && all[k] && (all[k].merged || all[k].ctx));
  if (keys.length) await chrome.storage.local.remove(keys);
}

async function flash(tabId, text, color) {
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text, tabId });
  setTimeout(() => chrome.action.setBadgeText({ text: '', tabId }).catch(() => {}), 3000);
}

async function exportTab(tab, action) {
  if (!tab || tab.id == null) return;
  try { await sendToTab(tab.id, tab.url, { type: 'export', action }); }
  catch { flash(tab.id, '!', '#e11d48'); }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const id = String(info.menuItemId);
  if (!id.startsWith(PREFIX)) return;
  const act = id.slice(PREFIX.length);
  if (act === 'settings') return void focusArchivAi('dashboard.html#settings');
  exportTab(tab, act === 'preview' ? 'preview' : act);
});

/** Copy chat text without a page gesture: an offscreen document can write the clipboard. */
async function copyText(text) {
  if (!(await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['CLIPBOARD'], justification: 'Copy the exported chat to the clipboard' });
  }
  const r = await chrome.runtime.sendMessage({ type: 'offscreen-copy', text });
  if (!r?.ok) throw new Error('copy failed');
}

async function copyPayload(payload, tabId) {
  try {
    const { settings = {} } = await chrome.storage.sync.get('settings');
    const opts = { secrets: settings.rSecrets, emails: settings.rEmails, phones: settings.rPhones };
    const msgs = payload.messages.map((m) => (m.role === 'section' ? m : { ...m, markdown: redact(m.markdown, opts).text }));
    const conv = { ...payload };
    const text = payload.action === 'copy-json' ? toJsonDoc(conv, msgs) : toMarkdownDoc(conv, msgs, { ...DEFAULT_STYLE, ...settings });
    await copyText(text);
    if (tabId != null) flash(tabId, '✓', '#16a34a');
    return { ok: true };
  } catch (e) { if (tabId != null) flash(tabId, '!', '#e11d48'); return { ok: false, error: String(e) }; }
}

/** One Archiv AI tab only: reuse it if open (any Archiv AI page), otherwise create it. */
async function focusArchivAi(path) {
  const url = chrome.runtime.getURL(path);
  // tab.url is hidden without the "tabs" permission, so find our own pages through getContexts.
  const ctxs = await chrome.runtime.getContexts({ contextTypes: ['TAB'] }).catch(() => []);
  const mine = ctxs.find((c) => c.tabId >= 0 && c.documentUrl && c.documentUrl.startsWith(chrome.runtime.getURL('')));
  if (!mine) return chrome.tabs.create({ url });
  const tab = await chrome.tabs.update(mine.tabId, { active: true, url });
  const hash = url.split('#')[1];
  if (mine.documentUrl.split('#')[0] === url.split('#')[0] && hash) chrome.runtime.sendMessage({ type: 'hash', hash: '#' + hash }).catch(() => {});
  if (tab) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'open-export' && msg.payload?.ctx && /^copy-/.test(msg.payload.action || '')) {
    copyPayload(msg.payload, _sender.tab?.id).then(sendResponse);
    return true;
  }
  if (msg?.type === 'open-export') {
    const id = crypto.randomUUID();
    chrome.storage.local
      .set({ ['pending:' + id]: { ...msg.payload, receivedAt: Date.now() } })
      .then(() => focusArchivAi(msg.payload.ctx ? 'export.html?id=' + id + '&do=' + encodeURIComponent(msg.payload.action || 'preview') : msg.payload.merged ? 'export.html?id=' + id : 'dashboard.html#inbox'))
      .then(() => sendResponse({ ok: true }))
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true; // async response
  }
  if (msg?.type === 'open-page' && /^[a-z]+\.html(\?[\w=%&.-]*)?(#[\w-]*)?$/.test(msg.path || '')) {
    focusArchivAi(msg.path).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg?.type === 'open-library' || msg?.type === 'open-dashboard') {
    focusArchivAi('dashboard.html' + (msg.hash || '')).then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});

chrome.commands.onCommand.addListener(async (cmd, tab) => {
  if (cmd !== 'export-full') return;
  const t = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  exportTab(t);
});
