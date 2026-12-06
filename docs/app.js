(function () {
  var repo = window.ARCHIV_AI_REPO || 'socialmania99/archiv-ai';
  var base = 'https://github.com/' + repo;
  document.querySelectorAll('[data-gh]').forEach(function (a) { a.href = base + a.getAttribute('data-gh'); a.target = '_blank'; a.rel = 'noopener'; });
  document.querySelectorAll('[data-repo]').forEach(function (s) { s.textContent = repo; });
  var yr = document.getElementById('yr'); if (yr) yr.textContent = new Date().getFullYear();


  // mobile menu
  var menu = document.getElementById('menu'), nav = document.getElementById('nav');
  if (menu) {
    menu.addEventListener('click', function () { var o = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', String(o)); });
    nav.addEventListener('click', function (e) { if (e.target.tagName === 'A') { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); } });
  }

  // screenshot tabs
  var shots = [
    ['assets/shot-dashboard-light.webp', 'Totals with hover count-ups per day, an activity chart, recent chats, quick find, folders and the new light/dark switch.'],
    ['assets/shot-inbox.webp', 'The Inbox: each export arrives as a recent copy with suggested tags and Save to vault, Preview, Export and Discard.'],
    ['assets/shot-library.webp', 'The library: search every saved chat, filter by site, folder or tag, and find text inside a chat.'],
    ['assets/shot-export.webp', 'The export page: one format menu, message selection, redaction, themes and a scrollable preview.'],
    ['assets/shot-sites.webp', 'Supported sites: 239 tools with an eye button on every card. Dimmed cards are hidden from the page button and quick menu.'],
    ['assets/shot-dashboard-dark.webp', 'The same dashboard in dark mode: navy track, blue moon knob.'],
    ['assets/shot-languages.webp', 'Settings › Language: 12 languages. Here the dashboard is in Spanish.'],
    ['assets/shot-export-settings.webp', 'Settings › Export: eight PDF themes, page size, orientation, scale, margins, page numbers and more.'],
    ['assets/shot-popup-search.webp', 'Search icon in the popup: type a name and open any AI site in a new tab.'],
    ['assets/shot-context-menu.webp', 'The right-click menu: preview, export, copy, sync to Notion or open Settings. Names follow your language.'],
    ['assets/shot-export-images.webp', 'Export preview of a chat with its image included: whole conversation, pictures and all.'],
    ['assets/shot-md-images.webp', 'Right-click > Export as MD: package images in a ZIP, keep the original URLs or embed them as Base64.'],
    ['assets/shot-export-success.webp', 'After a JSON, Word or Markdown export: the Export Success dialog.'],
    ['assets/shot-pdf-options.webp', 'Right-click > Export as PDF: cover, contents, content options, page settings and themes.'],
    ['assets/shot-reader-preview.webp', 'The reader preview: message navigator with search, A- / A+ text size, theme list and the options pop-up.']
  ];
  var tabs = document.querySelectorAll('.tab'), img = document.getElementById('shot'), cap = document.getElementById('cap');
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      var i = Number(t.dataset.i);
      tabs.forEach(function (x) { x.setAttribute('aria-selected', String(x === t)); });
      img.src = shots[i][0]; img.alt = t.textContent + ' screenshot'; cap.textContent = shots[i][1];
    });
  });

  // reveal on scroll
  var els = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .12 });
    els.forEach(function (e) { io.observe(e); });
  } else els.forEach(function (e) { e.classList.add('in'); });
})();
