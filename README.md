<p align="center"><img src="docs/assets/logo-transparent.png" alt="Archiv AI logo" width="120"></p>

<h1 align="center">Archiv AI: Chat Exporter &amp; Library</h1>

Export ChatGPT, Claude, Gemini and 230+ other AI chats to **PDF, Word, image, Markdown, HTML, JSON, text, Notion and Obsidian**, and keep a private, searchable library on your own computer. No account, no server, no tracking.

**Install:** [Chrome Web Store](https://chromewebstore.google.com/detail/aiblbaikihodmpldcpdgeajkpcneoleo) · **Website:** https://www.socialmania99.com/archiv-ai/ · **Privacy:** [docs/privacy.html](docs/privacy.html)

## Watch the walkthrough
<!-- INLINE PLAYER: in the GitHub editor, drag docs/ArchivAI-demo.mp4 here. GitHub inserts a https://github.com/user-attachments/assets/... line. Keep that line, and delete the thumbnail below if you want only the player. -->

[![Archiv AI walkthrough video: click to watch on YouTube](docs/assets/video-poster.jpg)](https://youtu.be/g7SU_ihZGlU)

▶ **[Watch the full tour on YouTube](https://youtu.be/g7SU_ihZGlU)** (2:41): install, one-click export, privacy tools, library, dashboard, context meter, backup, Obsidian and Notion.

⚡ **[Watch the 1-minute Short](https://www.youtube.com/shorts/w9bexuuwIJw)** · 📥 **[Demo video (MP4)](docs/ArchivAI-demo.mp4)** The [website](https://www.socialmania99.com/archiv-ai/#video) also plays it in the page.

## Features
- **One-tab Inbox.** "Export this chat" sends a *recent copy from <tool>* to a single Archiv AI tab. Preview, Save to vault, Export or Discard.
- **Duplicate-aware saving.** Same chat again: identical copies are replaced; new messages are appended to the original and marked **Updated**.
- **Topic tags.** Up to four suggested tags per chat, editable.
- **Nine formats** from one menu, message selection, redaction of keys/tokens/emails/phones, themed and branded PDF.
- **Notion** (pages or database rows) and **Obsidian** (notes with frontmatter, callouts, ZIP per folder).
- **Token and context meter.** A small live gauge on chat pages (and in the popup) shows about how many tokens a chat uses and how much of the model's context window is left. It reads the page's model name where it can, works on every site Archiv AI can read, and the window size can be set per site. Counts are estimates (about ±15%).
- **Reader preview + complete ChatGPT export (1.2.0).** Message navigator, A−/A+ text size, theme and options pop-ups, and ChatGPT read straight from its conversation data. While a chat is read, a "Working on it, almost there..." card covers the page instead of the scrolling.
- **Whole Claude chats (1.2.0).** Read straight from claude.ai: first prompt to latest reply, in order.
- **Right order, no repeats (1.2.0).** Long chats come out oldest first, newest last, with no duplicated prompts or replies, even on sites that unload off-screen turns.
- **Every reply captured (1.2.0).** If a site changes its markup, Archiv AI infers the AI replies from the page structure, so no prompt loses its response.
- **Full-conversation + image export (1.2.0).** Whole chat, in order, with images in MD (ZIP/Base64/URLs), Word, PDF, HTML, PNG. Right-click MD/JSON/Word/PDF now show an image-handling dialog, a success dialog and PDF options.
- **Right-click menu.** Open Preview, Export as MD / JSON / Word / PDF, Sync to Notion, Copy as MD / JSON, Go to Settings, straight from the page or the toolbar icon.
- **Library** with search, folders, tags, find-in-chat, backup/import, activity dashboard, light/dark, collapsible sidebar.
- **Platforms:** 239-tool directory (225 with logos), 15 hand-written adapters, auto-detect for any chat page, and Teach Archiv AI. Claude artifacts are appended (beta).

## Install
**Chrome Web Store (recommended):** [**Add Archiv AI to Chrome**](https://chromewebstore.google.com/detail/aiblbaikihodmpldcpdgeajkpcneoleo): free, updates automatically.

**Manual (developer mode), from a release:** download `archiv-ai-*.zip` from [Releases](../../releases), unzip, open `chrome://extensions`, enable *Developer mode*, *Load unpacked*, choose the folder.

**From source:** clone this repo and *Load unpacked* on the repo root. Build a store zip with `bash tools/build-store.sh` (output in `dist/`).

Works in Chrome, Edge, Brave and other Chromium browsers. Open a chat, click the Archiv AI icon, or press `Alt+Shift+E`.

## Develop
Node.js 18+ and Playwright (Chromium) for the browser tests.
```bash
node test/unit.mjs            # unit tests
node test/e2e-inbox.mjs       # end-to-end suites (each launches Chromium with the extension)
```
Layout: `manifest.json`, `background.js` (service worker), `content/` (adapters, registry, content script), `lib/` (export, Notion, Obsidian, identity, topics, db), `dashboard.*` / `export.*` / `popup.*` (UI), `sidebar.*` (shared sidebar), `store/` (Web Store kit), `docs/` (GitHub Pages site), `tools/` (build scripts).

## Honest status
Built-in site selectors were written without access to live accounts and are not verified; sites change often. Use auto-detect or **Teach Archiv AI** when a page is missed, and please open an issue. Notion integration is tested against a mock API only.

## Privacy
Everything stays on your device. Network calls: *Send to Notion* (your browser to `api.notion.com`, your token) and, only if you allow the optional "all sites" choice, picture downloads for your own export. See the [privacy policy](docs/privacy.html).

## Trademarks
Archiv AI is independent and not affiliated with any AI company. Product names and logos belong to their owners and are used only to identify each service.

## License
MIT, see [LICENSE](LICENSE).
