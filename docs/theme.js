// Light / dark switcher shared by every Archiv AI page. Classic script, loaded in <head>
// so the theme is applied before first paint.
(function () {
  const KEY = 'archivAiUi';
  const OLD_KEY = 'archivUi'; // key used before the rename to Archiv AI
  const root = document.documentElement;
  const sys = () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const resolved = () => root.dataset.ui || sys();
  let pref = 'auto';
  try { pref = localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY) || 'auto'; } catch { /* storage blocked */ }
  function apply(p) {
    pref = p === 'light' || p === 'dark' ? p : 'auto';
    root.dataset.ui = pref === 'auto' ? sys() : pref;
    root.style.colorScheme = root.dataset.ui;
    root.dataset.theme = root.dataset.ui; // lets stylesheets that key off data-theme (the website) follow too
    document.querySelectorAll('[data-theme-toggle] input').forEach((i) => {
      i.checked = root.dataset.ui === 'dark';
      i.title = i.checked ? 'Switch to light mode' : 'Switch to dark mode';
    });
  }
  function save(p) {
    try { localStorage.setItem(KEY, p); } catch { /* ignore */ }
    try { chrome.storage.local.set({ [KEY]: p }); } catch { /* not an extension page */ }
  }
  apply(pref);
  try {
    chrome.storage.local.get(KEY).then((r) => { if (r[KEY] && r[KEY] !== pref) { apply(r[KEY]); try { localStorage.setItem(KEY, r[KEY]); } catch { /* ignore */ } } }).catch(() => {});
    chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c[KEY] && c[KEY].newValue !== pref) apply(c[KEY].newValue); });
  } catch { /* ignore */ }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (pref === 'auto') apply('auto'); });

  // Neumorphic switch (switch.css): inset track with sun and moon, a coloured knob that slides between them.
  const SUN_P = '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>';
  const MOON_P = '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/><path d="M17.5 3.5v3M16 5h3M20.5 8.5v2.4M19.3 9.7h2.4" stroke-width="1.4"/>';
  const svg = (c, p) => '<svg class="' + c + '" viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
  const switchHtml = () => '<label class="tsw"><input type="checkbox" role="switch" aria-label="Dark mode">'
    + svg('ic sun', SUN_P) + svg('ic moon', MOON_P)
    + '<span class="knob">' + svg('k-sun', SUN_P) + svg('k-moon', MOON_P) + '</span></label>';
  function mount() {
    document.querySelectorAll('[data-theme-toggle]').forEach((h) => {
      if (h.dataset.mounted) return;
      h.dataset.mounted = '1';
      h.classList.add('tsw-host');
      h.innerHTML = switchHtml();
      const input = h.querySelector('input');
      input.onchange = () => { const next = input.checked ? 'dark' : 'light'; apply(next); save(next); };
    });
    apply(pref);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  // ---- Text size for the whole page: A− / A+ beside the theme switch on every Archiv AI page (popup, dashboard, export).
  const ZKEY = 'archivAiZoom', STEPS = [0.85, 0.92, 1, 1.1, 1.2, 1.32];
  let zi = 2;
  try { const v = parseInt(localStorage.getItem(ZKEY), 10); if (v >= 0 && v < STEPS.length) zi = v; } catch { /* storage blocked */ }
  function zoomApply(i) {
    zi = Math.max(0, Math.min(STEPS.length - 1, i));
    root.style.zoom = STEPS[zi] === 1 ? '' : String(STEPS[zi]);
    document.querySelectorAll('[data-zoom-ctl]').forEach((c) => {
      c.querySelector('[data-z="-1"]').disabled = zi === 0; c.querySelector('[data-z="1"]').disabled = zi === STEPS.length - 1;
      c.querySelector('.zv').textContent = Math.round(STEPS[zi] * 100) + '%';
    });
  }
  function zoomSave(i) {
    try { localStorage.setItem(ZKEY, String(i)); } catch { /* ignore */ }
    try { chrome.storage.local.set({ [ZKEY]: i }); } catch { /* not an extension page */ }
  }
  zoomApply(zi);
  try {
    chrome.storage.local.get(ZKEY).then((r) => { if (Number.isInteger(r[ZKEY]) && r[ZKEY] !== zi) { zoomApply(r[ZKEY]); try { localStorage.setItem(ZKEY, String(r[ZKEY])); } catch { /* ignore */ } } }).catch(() => {});
    chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c[ZKEY] && c[ZKEY].newValue !== zi) zoomApply(c[ZKEY].newValue); });
  } catch { /* ignore */ }
  function mountZoom() {
    if (!document.getElementById('zoom-ctl-css')) {
      const st = document.createElement('style'); st.id = 'zoom-ctl-css';
      st.textContent = '.zc{display:inline-flex;align-items:center;gap:2px;margin-right:8px;padding:2px;border-radius:10px;border:1px solid rgba(127,127,127,.35);background:rgba(127,127,127,.1)}'
        + '.zc button{all:unset;cursor:pointer;min-width:26px;height:24px;display:grid;place-items:center;border-radius:8px;font:700 13px/1 system-ui,sans-serif;color:inherit}'
        + '.zc button:hover:not(:disabled){background:rgba(127,127,127,.25)}.zc button:focus-visible{outline:2px solid #8b6cff}.zc button:disabled{opacity:.35;cursor:default}'
        + '.zc .zv{font:600 11px/1 system-ui,sans-serif;min-width:34px;text-align:center;opacity:.75}@media (max-width:460px){.zc .zv{display:none}.zc{margin-right:4px}}';
      document.head.appendChild(st);
    }
    document.querySelectorAll('[data-theme-toggle]').forEach((h) => {
      if (h.previousElementSibling && h.previousElementSibling.hasAttribute('data-zoom-ctl')) return;
      const c = document.createElement('span'); c.className = 'zc'; c.setAttribute('data-zoom-ctl', ''); c.setAttribute('role', 'group'); c.setAttribute('aria-label', 'Text size');
      c.innerHTML = '<button type="button" data-z="-1" title="Smaller text (A−)" aria-label="Smaller text">A−</button><span class="zv" aria-live="polite"></span><button type="button" data-z="1" title="Larger text (A+)" aria-label="Larger text">A+</button>';
      c.onclick = (e) => { const b = e.target.closest('button[data-z]'); if (!b || b.disabled) return; const n = zi + (+b.dataset.z); zoomApply(n); zoomSave(zi); };
      h.parentNode.insertBefore(c, h);
    });
    zoomApply(zi);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountZoom); else mountZoom();
  window.ArchivAiTheme = { apply, mount };
})();
