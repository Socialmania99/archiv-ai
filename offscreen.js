// Offscreen document: writes text to the clipboard on behalf of the service worker.
chrome.runtime.onMessage.addListener((msg, _s, send) => {
  if (msg?.type !== 'offscreen-copy') return false;
  const ta = document.createElement('textarea');
  ta.value = String(msg.text || '');
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove(); send({ ok });
  return false;
});
