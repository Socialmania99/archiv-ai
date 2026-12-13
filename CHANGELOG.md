# Archiv AI changelog and notes

Save chats from 15 AI platforms to PDF, Word, PNG, Markdown, HTML, JSON or text. Secrets are redacted before export. A private, searchable vault keeps every chat. Nothing leaves your device.

**Name:** Archiv AI: "Archiv" is German for "archive". It is a private archive of the AI conversations worth keeping. Earlier names: ChatVault (used by several store listings) and Cairn (a studio already ships "Cairn Guard" for AI chats).

## Install (developer mode)
1. Unzip. Open `chrome://extensions`, turn on Developer mode.
2. **Load unpacked**, pick the `archiv-ai` folder.
3. Open a chat on a supported site and **reload that tab once**.
4. Click the Archiv AI icon, then **Export this chat**, or press Alt+Shift+E.
5. Click **Open dashboard** in the popup. Use **Settings → Add sample chats** to see the dashboard filled in.

## What's new in v1.2.0
- **Website redesign: more compact and professional.** Tighter spacing (page about 30% shorter), a uniform feature grid, a rewritten What's new section (v1.2.0 highlights first, older versions folded away), two-column FAQ, Add to Chrome button in the header, mobile header overflow fixed. The custom cursor and its effects are unchanged.
- **Live on the Chrome Web Store.** Install with one click: https://chromewebstore.google.com/detail/aiblbaikihodmpldcpdgeajkpcneoleo. Website, README and store notes now lead with the Store link; the manual (developer mode) install is kept as an alternative.
- **Store description cleanup and install feedback form.** The package summary no longer lists file formats (Chrome Web Store keyword-spam rule). After a fresh install (not updates) Archiv AI opens an optional Google feedback form in a new tab; the privacy policy mentions it.
- **New videos.** Full tour (2:41, https://youtu.be/g7SU_ihZGlU) and a 1-minute YouTube Short (https://www.youtube.com/shorts/w9bexuuwIJw) replace the old walkthrough. Website video section and README now point to them, with a Short link and a direct download of the demo (`docs/ArchivAI-demo.mp4`). New website poster image. No extension code changed for this.
- **New logo in exports.** The PDF / HTML / image cover and the PDF page header now use the current Archiv AI folder logo instead of the old box icon.
- **Simpler meter: context use + character count only.** The 5-hour / weekly token-limit tracker is gone everywhere (popup, on-page panel, background). The floating pill and panel keep the auto-detected context window per AI tool, tokens used, characters and words.
- **Model and effort on replies + Enter to create folder** — each AI reply now shows the tool name with the model and thinking level (e.g. "Claude · Sonnet 4.5 · Extended thinking") in the preview, PDF/HTML/Word/Markdown/text and Notion exports; read from ChatGPT's data when available, otherwise from the model picker on the page. Pressing Enter in the Folder box creates the folder and selects it.
- **One theme control, folder picker, cleaner dashboard** — the Theme dropdown now shows only in the Preview popup (the Style panel already has the swatches, so no double theme option); new folder picker on the export page (choose an existing folder with chat counts, or type a new one) and a confirmation when the typed name already holds saved chats.
- **Audit clean-up** — shorter reader header line (details in tooltip), A−/A+ and theme switch stay on one row, "New chat" chip no longer wraps, Preview popup has no stray empty box, removed the redundant Dashboard button on the export page, fixed stale Inbox text, popup header no longer overlaps (compact lock badge), role rows in preview no longer clip.
- **Inbox cards are simpler.** *Save to vault* and *Export…* are gone from the Inbox card; **Preview** opens the full export screen (all options, theme, text size, select, copy, download, save to vault) as a popup window over the Dashboard. Esc or × closes it and the lists refresh. The popup shows the export screen only, without the side menu. Test `e2e-inbox`.
- **Adding folders works.** The Folders page has a **+ New folder** button (empty folders are kept and can be deleted), the chat card's *Tags / folder* now opens a folder picker (existing folder, none, or a new one) instead of a text prompt, and the folder box on the export page suggests your existing folders and creates a new one when you save. Test `e2e-folders`.
- **Text size buttons A− / A+ on every page.** The popup, Dashboard and export page have a small A− / A+ pair beside the light/dark switch. It scales the whole page (six steps, 85% to 132%), is remembered, and every open Archiv AI page follows live. The preview's own text size control stays as it was. Test `e2e-zoom`.
- **ChatGPT calculator widgets export as clean, simple text.** The widget program that ChatGPT puts in the reply (`{@body const [minutes,setMinutes]=DIL.useState("23")}`, `<card>`, `<slider>`, `<input>` …) is no longer shown as code. Archiv AI reads it, works out the numbers itself and writes plain lines: `Episode duration (minutes): 23`, `Estimated clips: 276`, `Final video duration: 23 min`. Sliders and buttons are left out. If a widget is too complex to read, ChatGPT's own plain-text copy is used, and failing that the code tags are removed. Tests `dil`, `e2e-chatgpt-media`.
- **Minimal exports, like the AI Exporter layout.** Every format now holds the title, your prompts and the AI replies, and nothing else: no "Exported from … · link" line, no Archiv AI header band in PDFs (page numbers are a plain `1 / 29` at the bottom right), no cover or contents unless you switch them on. Your messages sit in a right-hand bubble with time and "You"; AI replies on the left with the model name. Odd or undecoded text such as `&#x20;` is kept as plain text, unchanged. Older saved choices are reset once to this look; every switch still works.
- **Preview popup.** The new **Preview** button opens the whole reader (message list, search, select, theme, text size, options) in a full-size popup; Esc or a click outside closes it. **Copy** is now a drop-down with **Copy as MD** and **Copy as JSON**. Code in the Inbox view has a one-click copy icon. In saved files (PDF, Word, Image, HTML) code is plain monospace text, with no box or shading. Tests `e2e-popup`, `minimal`.
- **Interactive ChatGPT widgets export as plain text.** Calculators, searchable tables, stat cards, sliders and inputs are written as a titled block of plain text and tables (sliders as `Slider: range a to b`, inputs as their hint, "Current value unavailable" noise and raw markers removed). Uses ChatGPT's own plain-markdown copy of the widget when it has one. Test `e2e-chatgpt-media`.
- **Tokens used, tokens left and character count now show in the reader header** (`~12K tokens used · 41,200 characters · 6,800 words · ~116K of 128K left`). The live meter also counts the whole ChatGPT conversation, not only the turns the page still has loaded.
- **ChatGPT interactive cards now export.** Calculators, searchable tables, stat tiles and charts (ChatGPT's `client_defined_widget` / app blocks and inline `genui` charts) are read as static cards: title, input values (`Episode duration (minutes): 23`), tile rows as a table, data tables as tables, charts as a data table. Scripts and buttons are dropped. Shown as a bordered card in the reader, HTML, PDF and PNG; plain bold title + text in Word, Markdown, Notion and text. Test `e2e-chatgpt-media`. Limit: a card whose numbers are computed by its own script exports the values it starts with.
- **ChatGPT image grids no longer export as code.** ChatGPT writes `<grid>`, `<grid-item>` and `<AsyncImage query=…/>` tags in its replies and keeps the real pictures in `opGenui.componentResults`. Archiv AI now turns each grid into a captioned gallery (pictures matched by query, then in order; falls back to the pictures on the page; items with no picture keep their caption as a list line). No raw tags remain. Test `e2e-chatgpt-media` (grid with 2 resolved + 1 unresolved item).
- **Pictures the page cannot read are now fetched by the extension itself.** If a site's picture link blocks the page (cross-site, no CORS), Archiv AI asks its background worker to download it and embeds it in the single export as a data address (PDF, HTML, Word, Markdown zip all keep it). Needs a one-time, optional "all sites" choice on the first export; decline and everything else still works. Files ChatGPT stores as `file_…` try the `files/download/<id>` endpoints with the conversation id. Test `e2e-chatgpt-media` (guard).
- **ChatGPT pictures: more ways to save them, and a visible count.** Uses the exact signed address the page itself loads (found by file id), recognises pictures sent without an image type by their bytes, tries every download address ChatGPT uses, and keeps a link instead of dropping a picture it cannot save. The reader header now says `images N of M saved`, with the reason on hover. Tests `e2e-chatgpt-media`, `e2e-chatgpt-dom`.
- **ChatGPT export now matches the reference layout for media.** Uploaded files show as file cards (name and size, above your prompt). Web image results become a captioned two-column gallery with a source pill on each picture. Names inside ChatGPT's linked entities stay in the sentence instead of vanishing. Every message can carry its time and, for ChatGPT, the model name next to the AI name (Show Chat Time controls the time). Works in the reader, HTML, PDF, PNG, Word, Markdown and Notion (cards fall back to plain 📎 lines and captioned images where a format has no card). Test `e2e-chatgpt-media`.
- **ChatGPT images and files now come through.** Generated images (delivered as separate tool messages) are attached to the reply they belong to. Image bytes are fetched from ChatGPT's own same-site content endpoint with your session, so they no longer depend on cross-site links; signed links are the fallback. Test `e2e-chatgpt-media` (uploaded image, generated image, signed-link image: 3 of 3 saved).
- **Capture check in the reader.** The header now says how many prompts and replies were found and where they were read from (conversation data or the page), so a short capture is visible at once.
- **Claude chats are read from claude.ai itself.** The whole current branch comes back in order, first prompt to latest reply, including thinking, tool calls, uploaded images and attachments, so nothing the page unloads or collapses can go missing. If the API is not reachable, the page reader is used (test `e2e-claude-api`).
- **Longer, safer page reader for every other tool.** No early time-outs on very long chats, smaller scroll steps, and a second pass back up that merges anything that mounted late.
- **No more repeated prompts, and the right order, on every AI tool.** Long chats on sites that unload off-screen turns (and keep the latest turns mounted) used to come out with the newest prompts in the middle and the same prompts repeated. Archiv AI now tracks every message by identity and its place on the page, puts new ones where they belong, and drops capture echoes. Test `e2e-order`: 90-turn chat, moving window plus always-mounted latest turns, repeated short prompts like "continue", on Gemini, Claude, ChatGPT and Perplexity layouts (old build: 1103 messages for 180; now exactly 180, in order).
- **Loader always moves.** It ignores the "reduce motion" setting (a progress indicator is essential motion) and turns by hand if the browser runs no CSS animation (test `e2e-loader`).
- **AI replies are no longer dropped on any site.** If a site renames the class of its reply blocks (or a reply uses another layout: thinking, tool use, generated image, artifact), Archiv AI now infers every reply from the page structure, so each prompt gets its response. Claude gets wider selectors, and wrapper elements that hold both a prompt and a reply no longer swallow either. Checked on all 15 adapters in two layouts, with images.
- **ChatGPT exports are complete.** Archiv AI now reads the conversation from ChatGPT itself (the current branch only, in order): every prompt and response, code blocks, uploaded and generated images, thinking summaries. It falls back to reading the page if that is not possible. Images that sit beside a message (uploads) are now picked up on every site.
- **The floating Export button and the token meter no longer disappear after a refresh.** They show as soon as the page loads (dimmed until a chat is found), come back if the site drops them, and keep updating.
- **The meter shows the token limit and the content length for every AI tool.** The chip reads e.g. `33 / 128K · 1.2K ch`; the panel adds content length (characters and words) and the auto-detected AI tool and model. Limits now cover all 239 tools by site, model name on the page, or kind of tool.
- **A "Working on it, almost there..." card covers the AI site while exporting.** One calm card over a blurred backdrop, with an Archiv AI themed loader (a pulsing gradient badge with a check, ripple rings and three orbiting dots; compositor-only animation, so it keeps moving while the page is busy) replaces the visible chat scrolling and the old progress text. It disappears when the export finishes (test `e2e-v16`).
- **New reader preview** on the export page: a message navigator on the left (search the conversation, tick messages, Range, All/None, click to jump), message cards with numbers and avatars, and a toolbar with **A− / A+ text size**, theme list and an options pop-up (chat time, thinking, page numbers, page size, orientation, margins with reset, role display, font, cover, contents, new page per prompt, cited links, source URL, message count, custom footer, More settings). Go-to-top and go-to-bottom buttons. Ctrl and + / - also change the size.
- Test coverage: layout-drift test for every adapter (`adapters-matrix`, `e2e-gaps`); every built-in adapter is checked against a synthetic chat; ChatGPT API and page paths are tested.
- **Exports now contain the whole conversation.** Archiv AI scrolls to the top of the chat, then reads it screen by screen, so lists that unload old messages (virtualised) and lazy-loaded history are captured in full and in the right order. Media-only messages are kept.
- **Images and visual files are included.** Pictures inside buttons or galleries (Gemini, ChatGPT, Claude uploads), `<picture>`/srcset and lazy images, canvas charts, large SVG figures, video posters and CSS background images are captured. Private or signed image links are downloaded by the chat page itself (with your login) while you export, so they still work later. Word gets real embedded pictures, PDF/HTML/PNG show them, JSON lists each message's images, Markdown can package them.
- **Right-click > Export as MD** asks how to handle images: Package images in ZIP (recommended), Keep original URLs, or Embed as Base64, with "Remember my choice".
- **Right-click > Export as JSON / Word / MD** finishes with an Export Success dialog (Great! / Had issues, Buy me a coffee, follow links).
- **Right-click > Export as PDF** opens a PDF export options dialog: cover info, title, author, contents, export time, chat link, thinking, chat time, new page per prompt, cited links, role display, file name, page size, orientation, scale, page numbers, themes, Reset to defaults and Don't ask again.
- Limits: images the site blocks from scripts (strict CORS) stay as their original links; each image is capped at 12 MB and one export at about 35 MB of images.

## What's new in v1.1.5
- **Right-click menu.** Right-click any chat page (or the Archiv AI toolbar icon): Open Preview, Export as MD, Export as JSON, Export as Word, Export as PDF, Sync to Notion, Copy as MD, Copy as JSON, Go to Settings. Export items open the export page and download straight away; Copy items copy the chat to your clipboard and show a green ✓ on the icon. These one-off jobs stay out of the Inbox. Menu names follow your language setting.
- New permissions for Copy: `offscreen` and `clipboardWrite` (used only by the two Copy items).

## What's new in v1.1.0
Rolls up 1.0.7 and 1.0.8: eye toggle for every tool, 12 languages, Export settings tab, popup site search.

## What's new in v1.0.8
- **Site search in the popup.** A row of quick AI-site icons with a search button. Click search, type, press Enter or click a result to open any of the 239 tools in a new tab. Arrow keys work. Tools you hid with the eye button are left out.

## What's new in v1.0.7
- **Show/hide any tool.** Every card on Supported sites has an eye button. Hidden tools lose the in-page button and token meter and drop out of the quick menu. New Visible/Hidden filter plus Show all / Hide all.
- **12 languages.** Settings › Language (also in the popup): English, 简体中文, 繁體中文, 日本語, 한국어, Español, Français, Deutsch, Português (Brasil), Русский, العربية (right-to-left), हिन्दी. Automatic follows the browser. Long help paragraphs and the in-page button/meter stay English.
- **Export settings.** Settings › Export: filename format (9 patterns), thinking content, chat time, source URL, font size, Markdown image saving (ask / ZIP / Base64 / original URLs); PDF cover, table of contents, author, export time, chat link, message count; cited links, role display (avatar + name / name / avatar), new page per prompt; 8 themes, 7 page sizes, orientation, content scale, margins, page numbers and position, header toggle, custom footer; live Preview.
- Needs Chrome 131+ for PDF headers, footers and page numbers.

## What's new in v1.0.6
- **Website link.** The popup footer, the dashboard About section and the Chrome extensions page now link to https://www.socialmania99.com. The Archiv AI site link was renamed "Archiv AI site" in the dashboard.
- No other changes. Your saved chats and settings carry over.

## What's new in v1.0.5
- **Token and context meter.** A live gauge (tokens used / context window, with a green, amber, red ring) sits above the round button on known AI sites. Click it for your tokens vs the AI's tokens, messages, room left and about how many more exchanges fit. The popup shows the same numbers for any tab, and **Live meter on page** adds the gauge to sites that are not auto-loaded (the other web tools in the directory, and self-hosted UIs). Window size: your choice per site, else the model name found on the page (GPT, Claude, Gemini, DeepSeek, Qwen, Kimi, Grok, Llama, Mistral and more), else a typical size for the site, else 128K. Tokens are estimated locally (about ±15%; each AI uses its own tokenizer) and chat apps may cap below the model's published window, so every size can be changed. Settings: Dashboard > Settings > Token meter. Nothing is sent anywhere. Desktop apps, IDE plugins and phone apps (35 of the 239 entries) have no web page, so there is nothing to read.

## What's new in v0.5
- **Notion export.** Connect your own Notion integration (token + page link) in Dashboard > Settings, then pick Notion as the format. Headings, lists, code, tables, quotes and images become native Notion blocks; long chats are sent in batches with retry on rate limits. The token stays in local storage and is never synced. Tested against a mock Notion API only.
- **Obsidian export.** Notes with YAML frontmatter (title, site, source, date, tags) and role callouts or plain headings. "Open in Obsidian" copies the note and opens an `obsidian://new` link (vault and folder configurable); "Download note" saves a .md. Library > "ZIP for Obsidian" exports every saved chat with tags and folders. Tested in Chromium; the `obsidian://` hand-off itself was not tried against a real Obsidian install.
- **Find inside a saved chat.** Library > Preview has a find bar: highlights, "3 of 12" counter, next/previous (Enter / Shift+Enter), case switch, "only matches". The library search term carries over.
- **Web Store kit** in `store/`: listing text, permission justifications, privacy policy (md + html), 6 screenshots, promo tile and marquee. Build the upload with `bash tools/build-store.sh`.
- **Renamed to Archiv AI** (from Cairn, which clashed with an existing AI-chat extension). Saved chats from the old build are copied over automatically on first run. The logo is still the old stacked-stones icon: replace `icons/*.png` with an archive-themed mark before publishing.

## What was new in v0.4
- **239 AI tools listed** (all you asked for) in Dashboard > Supported sites, with search, category and status filters. Only what a browser can read is marked as working; IDE plugins, terminals, desktop and mobile apps are listed as **No web page**, because there is nothing in a tab to export.
- **Works on any page.** Click the icon (or Alt+Shift+E, or right-click > Export this chat with Archiv AI) on any http(s) tab. Archiv AI injects itself on demand through `activeTab`, so there is no "all websites" permission. Self-hosted UIs (Open WebUI, LibreChat, SillyTavern, localhost) work the same way.
- **Light / dark switcher**: small sun/moon button in the popup, dashboard and export page. Remembered everywhere.
- **Popup redesigned** in the dashboard style. Round in-page export button on known AI sites (switch off in Settings).
- Tested: 13 unit groups, and Chromium end-to-end runs (adapters, auto-detect, Teach Archiv AI, in-page button, injection on unknown hosts and localhost, theme sync).

**Honest status:** 3 sites have selectors written from knowledge (ChatGPT, Claude, Gemini), 12 more are guesses (beta), and the remaining ~200 rely on auto-detect + Teach Archiv AI. **None were checked on live accounts.** Mock pages prove the logic, not the real markup.

## What was new in v0.3
- 15 platforms (was 7): ChatGPT, Claude, Gemini, DeepSeek, Grok, Copilot, GitHub Copilot, Google AI Mode, AI Studio, Perplexity, NotebookLM, Kimi, YuanBao, Qwen, Doubao.
- **Auto-detect**: if a site's selectors fail, Archiv AI scans for user/AI turns by attribute names.
- **Teach Archiv AI**: popup button. Click one of your messages, then one AI reply. Archiv AI derives and saves selectors for that site.
- **None of the 12 beta sites are verified on a live account.** Auto-detect and Teach Archiv AI are the safety net.

## What was new in v0.2
| Area | Change |
|---|---|
| Brand | Renamed Archiv AI, new logo, new glass-purple UI |
| Dashboard | Overview with stats, activity chart, recent chats, quick find, folders. Plus Library, Folders, Supported sites, Settings |
| Image export | PNG, rendered locally. Long chats are split into parts and zipped |
| PDF themes | Light, Dark, Sepia, Sakura. Dark and Sakura fill the full page |
| Combine chats | Tick two or more chats in the Library, **Export combined**, one document |
| Platforms | 7 sites. Copilot, Perplexity, DeepSeek are **beta** |
| Brand-safe | 100% on-device badge, no account |

Kept from v0.1: redaction, message picking, full-history loading, Word export, selector fixes, JSON backup and import.

## Supported sites
See Dashboard > Supported sites (239 tools). Built-in selectors: ChatGPT, Claude, Gemini, DeepSeek, Grok, Copilot, GitHub Copilot, Google AI Mode, AI Studio, Perplexity, NotebookLM, Kimi, YuanBao, Qwen, Doubao. Everything else: auto-detect + Teach Archiv AI.

## Known limits
- **Selectors are unverified against live sites.** They are in `content/adapters.js`. Beta sites are written from memory of each site's markup. Test each one. If messages are missing, paste new selectors in the popup under "Fix selectors".
- Images in chats export as links (Word, PDF) or alt text (PNG).
- PDF uses the browser print dialog. Choose "Save as PDF". Dark and Sakura themes need "Background graphics" left on (Archiv AI requests it).
- PNG parts: a very long chat is cut into slices of about 7000 px, so a cut can fall mid-line.
- Not built yet: Google Docs sync, Claude Artifacts export.

## Privacy
Permissions: `storage`, `unlimitedStorage`, `activeTab`, `scripting`, `contextMenus`, and 53 AI-site host patterns for the auto-loaded button. No broad host access. No analytics, no remote code, no network requests. Saved chats stay unredacted in this browser's IndexedDB so you can re-export with other settings. Delete them in Settings.

## Project layout
```
manifest.json            MV3
background.js            opens pages, shortcut
content/registry.js      the 239-tool directory (data)
content/adapters.js      per-site selectors  <- edit when a site changes
lib/inject.js            on-demand injection
lib/notion.js notion-store.js   Notion blocks + API client
lib/obsidian.js          Obsidian notes
lib/find.js              find-in-chat
store/  tools/          Web Store kit and build scripts
theme.js popup.css       light/dark switcher, popup styles
content/md.js            DOM -> Markdown
content/content.js       scan, auto-scroll, payload
popup.*                  toolbar popup
export.*                 export page (preview, formats, themes, privacy)
dashboard.*              dashboard, library, folders, sites, settings
lib/markdown.js          Markdown -> AST
lib/render.js            HTML / MD / TXT / JSON, themes
lib/docx.js  zip.js      Word + ZIP writers
lib/image.js             PNG renderer
lib/redact.js            secret and PII patterns
lib/stats.js sample.js   dashboard numbers, demo chats
lib/db.js                IndexedDB
test/unit.mjs            10 test groups
test/e2e.mjs             loads the extension in Chromium against mock chat pages
```

## Tests
```
node test/unit.mjs
node test/e2e.mjs      # needs Playwright + Chromium
node test/e2e-v04.mjs
node test/e2e-notion.mjs
node test/e2e-find.mjs
node test/e2e-obsidian.mjs
node test/e2e-migrate.mjs
```

## Before publishing
1. Test each site on a real account. Fix selectors.
2. Screenshots 1280x800 (dashboard, export page, dark PDF). Promo tile 440x280.
3. Privacy policy page: "all data stays on your device".
4. Name check: search the Chrome Web Store and trademark databases for "Archiv AI" before committing. A web search found no AI-chat-export extension with that exact name, but "archive"-style names are crowded and a search is not clearance.

## Next
Pro tier (cloud-free): unlimited PDF themes, branded headers. Branded PDF headers. Claude Artifacts export. Notion database mode.

## v0.6
- Website and README: added the 2-minute walkthrough video. On the site it loads from YouTube (privacy-enhanced mode) only after you press play; the README shows a clickable thumbnail.

- **One tab.** "Export this chat" sends the chat to the Archiv AI **Inbox** in the single Archiv AI tab (reused if open). Each entry is a "Recent copy from <tool>" with Save to vault, Export… or Discard.
- **Duplicate detection.** Same chat (site + URL, or title when the URL is a site home) is recognised. Identical: the saved copy is replaced. New messages: the saved chat keeps its messages and the new ones are added, marked **Updated**. Diverged: content replaced, tags and folder kept.
- **Topic tags.** Up to four tags suggested from keywords (coding, travel, data, …); edit them in the Inbox card or on the export page.
- **Export dock.** One-click format icons below the preview, exporting the selected messages (PDF, Word, image, Markdown, JSON, text, HTML, Obsidian, Notion).
- **New sidebar** (icon rail + collapsible tree) on the dashboard and export pages.
- **Brand icons** for 86 of 239 tools (svgl, lobe-icons, simple-icons; logos belong to their owners). The rest show a coloured letter.
- **Claude artifacts**: the open artifact panel is appended to the export. Selectors are unverified on a live account; override from Settings if needed.
- **Notion database mode**: one row per chat with Site, Tags, Date, Messages, URL.
- **Branded PDF**: logo, source, and "Page n of N" via print margin boxes (Chrome 131+; light theme).

### v0.6 latest
- Exports no longer include the site's copy-button text or toast ("Copied to clipboard", "Failed to copy…"). Older saved chats are cleaned when exported.
- New neumorphic sun/moon switch (top-right on every page and the website), shared `theme.js` + `switch.css`.
- "Buy me a coffee" button: black with a hairline white border, local (no remote image), same everywhere.
- Hover a bar in Chats saved / Words archived: real per-day count-up (keyboard focus and tap work too). Activity card line traces itself on hover.
- Website: new "What's new" section and refreshed screenshots (`node tools/make-site-shots.mjs`).

### v0.6 follow-up
- Logos: 225 of 239 tools now have a bundled logo (your pack of 140 imported via `tools/import-logos.py`). Still letter tiles: HKChat, Aider, Kito AI, Anysphere, Sweep AI, MutableAI, Liner, Amuse Wiki AI, Xembly, Play.ht, Lovo.ai, Pandorabots, Gay AI Boyfriend, Writer Corporate Chat (its file was a 1×1 pixel).
- Export dock removed; the format menu in the action bar is the only format picker. The preview scrolls inside its own box.
- Library: Backup, Import, ZIP of Markdown and ZIP for Obsidian live in one "Backup & transfer" menu.
- Settings › Notion has a beginner step-by-step guide.
